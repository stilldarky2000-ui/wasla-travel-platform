/** Firebase identity and Firestore transport for the Worker; no browser SDK or Node APIs. */
export interface FirebaseEnv {
  FIREBASE_PROJECT_ID: string;
  FIRESTORE_DATABASE_ID: string;
  FIREBASE_CLIENT_EMAIL?: string;
  FIREBASE_PRIVATE_KEY?: string;
}

export interface FirebaseUser {
  uid: string;
  email: string;
  emailVerified: true;
  idToken: string;
}

export type FirebaseRole = 'owner' | 'operations' | 'supplier' | 'none';
export interface FirebaseOptions {
  /** Public configuration, matching the existing verified bootstrap owner. */
  bootstrapOwnerEmail: string;
  fetch?: typeof globalThis.fetch;
  /** Milliseconds since the Unix epoch. */
  now?: () => number;
}

type RecordValue = Record<string, unknown>;
type GoogleJwk = JsonWebKey & { kid?: string };
const KEY_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const DATASTORE_SCOPE = 'https://www.googleapis.com/auth/datastore';
const RSA = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' } as const;
const textEncoder = new TextEncoder();
const utf8 = new TextDecoder('utf-8', { fatal: true });

/** Messages deliberately exclude tokens, private keys and provider response bodies. */
export class FirebaseServiceError extends Error {
  constructor(message: string, public readonly status = 503) {
    super(message);
    this.name = 'FirebaseServiceError';
  }
}

function record(value: unknown): value is RecordValue {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function decodeBase64Url(value: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]+$/.test(value) || value.length % 4 === 1) throw new Error('Invalid encoding');
  const raw = atob(value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4));
  return Uint8Array.from(raw, character => character.charCodeAt(0));
}

function encodeBase64Url(value: Uint8Array): string {
  let raw = '';
  for (const byte of value) raw += String.fromCharCode(byte);
  return btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function encodeJson(value: RecordValue): string {
  return encodeBase64Url(textEncoder.encode(JSON.stringify(value)));
}

function decodeJson(value: string): RecordValue {
  const parsed: unknown = JSON.parse(utf8.decode(decodeBase64Url(value)));
  if (!record(parsed)) throw new Error('Invalid JWT');
  return parsed;
}

function integer(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value);
}

function cacheDuration(response: Response): number {
  const cacheControl = response.headers.get('cache-control') || '';
  if (/\b(?:no-store|no-cache)\b/i.test(cacheControl)) return 0;
  const match = /(?:^|,)\s*max-age\s*=\s*"?(\d+)/i.exec(cacheControl);
  const seconds = match ? Math.min(Number(match[1]), 86400) : 300;
  const age = Number(response.headers.get('age') || 0);
  return Math.max(0, seconds - (Number.isFinite(age) && age > 0 ? age : 0)) * 1000;
}

/** Decode Firestore REST fields into primitives, arrays and plain objects. Timestamps remain ISO strings. */
export function decodeFirestoreFields(fields: unknown): RecordValue {
  if (!record(fields)) return {};
  const decode = (wire: unknown): unknown => {
    if (!record(wire)) throw new FirebaseServiceError('Invalid Firestore response');
    if ('nullValue' in wire) return null;
    if (typeof wire.stringValue === 'string') return wire.stringValue;
    if (typeof wire.booleanValue === 'boolean') return wire.booleanValue;
    if (typeof wire.integerValue === 'string') return Number(wire.integerValue);
    if (typeof wire.doubleValue === 'number' || typeof wire.doubleValue === 'string') return Number(wire.doubleValue);
    if (typeof wire.timestampValue === 'string') return wire.timestampValue;
    if (typeof wire.referenceValue === 'string') return wire.referenceValue;
    if (typeof wire.bytesValue === 'string') return wire.bytesValue;
    if (record(wire.geoPointValue)) return { ...wire.geoPointValue };
    if (record(wire.mapValue)) return decodeFirestoreFields(wire.mapValue.fields);
    if (record(wire.arrayValue)) {
      const values = wire.arrayValue.values ?? [];
      if (!Array.isArray(values)) throw new FirebaseServiceError('Invalid Firestore response');
      return values.map(decode);
    }
    throw new FirebaseServiceError('Invalid Firestore response');
  };
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, decode(value)]));
}

/** Reuse this service within a Worker isolate to retain JWK/OAuth caches. Staff roles are never cached. */
export function createFirebaseServices(env: FirebaseEnv, options: FirebaseOptions) {
  const request = options.fetch || globalThis.fetch.bind(globalThis);
  const now = options.now || Date.now;
  const project = env.FIREBASE_PROJECT_ID;
  const database = env.FIRESTORE_DATABASE_ID;
  if (!project || !database || !options.bootstrapOwnerEmail) throw new FirebaseServiceError('Firebase configuration unavailable', 500);
  const bootstrapOwnerEmail = options.bootstrapOwnerEmail.toLowerCase();
  const documentBase = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(project)}/databases/${encodeURIComponent(database)}/documents`;
  let publicKeys = new Map<string, CryptoKey>();
  let keysExpireAt = 0;
  let keysFetchedAt = -Infinity;
  let keysPending: Promise<void> | undefined;
  let oauthToken = '';
  let oauthExpiresAt = 0;
  let oauthPending: Promise<string> | undefined;

  async function refreshKeys(): Promise<void> {
    if (keysPending) return keysPending;
    keysPending = (async () => {
      try {
        const response = await request(KEY_URL, { redirect: 'error', signal: AbortSignal.timeout(10000) });
        if (!response.ok) throw new Error('Unavailable');
        const data: unknown = await response.json();
        if (!record(data) || !Array.isArray(data.keys) || data.keys.length > 100) throw new Error('Invalid keys');
        const next = new Map<string, CryptoKey>();
        for (const candidate of data.keys) {
          if (!record(candidate)) continue;
          const jwk = candidate as GoogleJwk;
          if (jwk.kty !== 'RSA' || typeof jwk.kid !== 'string' || !jwk.kid || jwk.kid.length > 256
            || (jwk.alg !== undefined && jwk.alg !== 'RS256') || (jwk.use !== undefined && jwk.use !== 'sig')
            || (jwk.key_ops !== undefined && !jwk.key_ops.includes('verify'))) continue;
          if (next.has(jwk.kid)) throw new Error('Duplicate key');
          next.set(jwk.kid, await crypto.subtle.importKey('jwk', jwk, RSA, false, ['verify']));
        }
        if (!next.size) throw new Error('No verification keys');
        publicKeys = next;
        keysFetchedAt = now();
        keysExpireAt = now() + cacheDuration(response);
      } catch {
        throw new FirebaseServiceError('Identity verification unavailable');
      }
    })();
    try { await keysPending; } finally { keysPending = undefined; }
  }

  /** Verifies only Google-signed Firebase ID tokens with a verified email. No emulator/unsigned bypass. */
  async function verifyIdToken(idToken: string): Promise<FirebaseUser | null> {
    try {
      if (typeof idToken !== 'string' || idToken.length > 16384) return null;
      const parts = idToken.split('.');
      if (parts.length !== 3 || parts.some(part => !part)) return null;
      const header = decodeJson(parts[0]);
      const claims = decodeJson(parts[1]);
      if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid || header.kid.length > 256
        || header.crit !== undefined) return null;
      const seconds = Math.floor(now() / 1000);
      if (claims.aud !== project || claims.iss !== `https://securetoken.google.com/${project}`
        || typeof claims.sub !== 'string' || !claims.sub || claims.sub.length > 128 || /[\x00-\x1f\x7f]/.test(claims.sub)
        || !integer(claims.exp) || claims.exp <= seconds || !integer(claims.iat) || claims.iat > seconds
        || claims.iat < 0 || claims.exp <= claims.iat || claims.email_verified !== true
        || typeof claims.email !== 'string' || claims.email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(claims.email)
        || (claims.auth_time !== undefined && (!integer(claims.auth_time) || claims.auth_time < 0 || claims.auth_time > claims.iat))
        || (claims.nbf !== undefined && (!integer(claims.nbf) || claims.nbf > seconds))) return null;
      if (!publicKeys.size || now() >= keysExpireAt) await refreshKeys();
      else if (!publicKeys.has(header.kid) && now() - keysFetchedAt >= 60000) await refreshKeys();
      const key = publicKeys.get(header.kid);
      if (!key) return null;
      const valid = await crypto.subtle.verify(RSA, key, decodeBase64Url(parts[2]), textEncoder.encode(`${parts[0]}.${parts[1]}`));
      return valid ? { uid: claims.sub, email: claims.email.toLowerCase(), emailVerified: true, idToken } : null;
    } catch { return null; }
  }

  /** Live Firestore checks use the caller's ID token and Rules, never service-account privileges. */
  async function resolveRole(user: FirebaseUser): Promise<FirebaseRole> {
    if (!user?.emailVerified || !user.idToken || !user.uid) return 'none';
    const headers = { Authorization: `Bearer ${user.idToken}`, Accept: 'application/json' };
    const read = (collection: string) => request(`${documentBase}/${collection}/${encodeURIComponent(user.uid)}`, {
      headers, redirect: 'error', signal: AbortSignal.timeout(10000),
    });
    try {
      const admin = await read('admins');
      if (admin.ok) return 'owner';
      if (admin.status !== 404) return 'none';
      // A 404 still establishes that Firestore accepted this caller's token under Rules.
      if (user.email.toLowerCase() === bootstrapOwnerEmail) return 'owner';
      const staff = await read('staff_roles');
      if (!staff.ok) return 'none';
      const data: unknown = await staff.json();
      const fields = decodeFirestoreFields(record(data) ? data.fields : undefined);
      return fields.status === 'Active' && ['owner', 'operations', 'supplier'].includes(String(fields.role))
        ? fields.role as FirebaseRole : 'none';
    } catch { return 'none'; }
  }

  /** OAuth token is datastore-scoped; configure the service account with only the required project/database IAM. */
  async function getAccessToken(): Promise<string> {
    if (oauthToken && now() < oauthExpiresAt) return oauthToken;
    if (oauthPending) return oauthPending;
    oauthPending = (async () => {
      let stage = 'client_email';
      let providerStatus: number | undefined;
      let providerCode: string | undefined;
      try {
        const email = env.FIREBASE_CLIENT_EMAIL || '';
        const pem = (env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim();
        if (!/^[^\s@]+@[^\s@]+\.gserviceaccount\.com$/.test(email)) throw new Error('Missing credentials');
        stage = 'private_key_format';
        if (pem.length > 20000 || !/^-----BEGIN PRIVATE KEY-----\s+[A-Za-z0-9+/=\s]+\s+-----END PRIVATE KEY-----$/.test(pem)) throw new Error('Missing credentials');
        stage = 'private_key_import';
        const body = pem.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, '');
        const binary = Uint8Array.from(atob(body), character => character.charCodeAt(0));
        const key = await crypto.subtle.importKey('pkcs8', binary, RSA, false, ['sign']);
        stage = 'jwt_sign';
        const seconds = Math.floor(now() / 1000);
        const unsigned = `${encodeJson({ alg: 'RS256', typ: 'JWT' })}.${encodeJson({
          iss: email, scope: DATASTORE_SCOPE, aud: TOKEN_URL, iat: seconds, exp: seconds + 3600,
        })}`;
        const signature = new Uint8Array(await crypto.subtle.sign(RSA, key, textEncoder.encode(unsigned)));
        stage = 'oauth_exchange';
        const response = await request(TOKEN_URL, {
          method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, redirect: 'error',
          body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${encodeBase64Url(signature)}` }).toString(),
          signal: AbortSignal.timeout(10000),
        });
        providerStatus = response.status;
        if (!response.ok) {
          const error: unknown = await response.json().catch(() => null);
          if (record(error) && ['invalid_grant', 'invalid_client', 'invalid_request', 'unauthorized_client'].includes(String(error.error))) providerCode = String(error.error);
          throw new Error('Token exchange failed');
        }
        stage = 'oauth_response';
        const data: unknown = await response.json();
        if (!record(data) || typeof data.access_token !== 'string' || !data.access_token || data.access_token.length > 16384
          || typeof data.token_type !== 'string' || data.token_type.toLowerCase() !== 'bearer'
          || !integer(data.expires_in) || data.expires_in <= 0 || data.expires_in > 86400) throw new Error('Invalid token response');
        oauthToken = data.access_token;
        oauthExpiresAt = now() + Math.max(0, data.expires_in - 60) * 1000;
        return oauthToken;
      } catch {
        console.error(JSON.stringify({ event: 'wasla_firebase_identity_failure', stage, providerStatus, providerCode }));
        throw new FirebaseServiceError('Firestore service identity unavailable');
      }
    })();
    try { return await oauthPending; } finally { oauthPending = undefined; }
  }

  /** Returns the raw REST response (including non-2xx); only the pinned project/database URL is reachable. */
  async function firestoreRequest(suffix: string, init: RequestInit = {}): Promise<Response> {
    if ((!suffix.startsWith('/') && suffix !== ':commit' && suffix !== ':runQuery') || /[\\#\r\n]/.test(suffix)) {
      throw new FirebaseServiceError('Invalid Firestore path', 400);
    }
    const url = new URL(documentBase + suffix);
    if (url.origin !== 'https://firestore.googleapis.com'
      || !(url.pathname.startsWith(new URL(documentBase).pathname + '/') || url.pathname === new URL(documentBase).pathname + ':commit'
        || url.pathname === new URL(documentBase).pathname + ':runQuery')) throw new FirebaseServiceError('Invalid Firestore path', 400);
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${await getAccessToken()}`);
    headers.set('Accept', 'application/json');
    try {
      return await request(url.toString(), { ...init, headers, redirect: 'error', signal: init.signal || AbortSignal.timeout(10000) });
    } catch { throw new FirebaseServiceError('Firestore service unavailable'); }
  }

  /** Decoded fields plus the authoritative document `id`; absent document => null, other failures => safe error. */
  async function getDocument(path: string): Promise<RecordValue | null> {
    const suffix = path.startsWith('/') ? path : '/' + path;
    const response = await firestoreRequest(suffix);
    if (response.status === 404) return null;
    if (!response.ok) {
      console.error(JSON.stringify({ event: 'wasla_firestore_read_failure', status: response.status }));
      throw new FirebaseServiceError('Firestore document unavailable');
    }
    try {
      const data: unknown = await response.json();
      if (!record(data) || (data.fields !== undefined && !record(data.fields))) throw new Error('Invalid document');
      const name = typeof data.name === 'string' ? data.name : suffix;
      return { ...decodeFirestoreFields(data.fields), id: name.split('/').pop() || '' };
    } catch { throw new FirebaseServiceError('Invalid Firestore response'); }
  }

  return { verifyIdToken, resolveRole, getAccessToken, firestoreRequest, getDocument };
}
