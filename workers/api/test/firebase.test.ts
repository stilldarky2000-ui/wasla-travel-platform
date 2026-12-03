import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign, verify } from 'node:crypto';
import { createFirebaseServices, decodeFirestoreFields, FirebaseServiceError, type FirebaseUser } from '../src/firebase.ts';

const keys = generateKeyPairSync('rsa', { modulusLength: 2048 });
const attacker = generateKeyPairSync('rsa', { modulusLength: 2048 });
const publicJwk = { ...keys.publicKey.export({ format: 'jwk' }), kid: 'google-key', alg: 'RS256', use: 'sig' };
const fixed = Date.UTC(2026, 11, 3, 12);
const sec = Math.floor(fixed / 1000);
const project = 'demo-worker-identity';
const owner = 'owner@example.invalid';
const baseEnv = { FIREBASE_PROJECT_ID: project, FIRESTORE_DATABASE_ID: 'named-test-database' };
const serviceEnv = {
  ...baseEnv, FIREBASE_CLIENT_EMAIL: 'test@demo-worker-identity.iam.gserviceaccount.com',
  FIREBASE_PRIVATE_KEY: keys.privateKey.export({ format: 'pem', type: 'pkcs8' }).toString(),
};
const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
const claims = (patch: Record<string, unknown> = {}) => ({
  aud: project, iss: `https://securetoken.google.com/${project}`, sub: 'test-user',
  exp: sec + 3600, iat: sec - 10, auth_time: sec - 100, email: 'User@Example.invalid', email_verified: true, ...patch,
});
function token(patch: Record<string, unknown> = {}, header: Record<string, unknown> = {}, signingKey = keys.privateKey) {
  const unsigned = `${encode({ alg: 'RS256', kid: 'google-key', typ: 'JWT', ...header })}.${encode(claims(patch))}`;
  return `${unsigned}.${sign('RSA-SHA256', Buffer.from(unsigned), signingKey).toString('base64url')}`;
}
function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
}
function setup(handler?: (url: string, init: RequestInit) => Response | Promise<Response>) {
  let time = fixed;
  const calls: { url: string; init: RequestInit }[] = [];
  const mockFetch = (async (input, init = {}) => {
    const url = String(input);
    calls.push({ url, init });
    return handler ? handler(url, init) : json({ keys: [publicJwk] }, 200, { 'cache-control': 'public, max-age=120' });
  }) as typeof fetch;
  const api = createFirebaseServices(serviceEnv, { bootstrapOwnerEmail: owner, fetch: mockFetch, now: () => time });
  return { api, calls, advance: (ms: number) => { time += ms; } };
}
const user = (email = 'user@example.invalid'): FirebaseUser => ({ uid: 'test-user', email, emailVerified: true, idToken: 'caller-id-token' });
const wireRole = (role: string, status = 'Active') => ({ fields: { role: { stringValue: role }, status: { stringValue: status } } });

test('verifies a real RSA signature and Firebase claims, normalizing the verified email', async () => {
  const { api, calls } = setup();
  const encoded = token();
  assert.deepEqual(await api.verifyIdToken(encoded), { uid: 'test-user', email: 'user@example.invalid', emailVerified: true, idToken: encoded });
  assert.equal(calls.length, 1);
  assert.equal(new URL(calls[0].url).origin, 'https://www.googleapis.com');
});

test('rejects unsigned, wrong-algorithm, missing kid and critical-header tokens before network access', async () => {
  const { api, calls } = setup();
  for (const header of [{ alg: 'none' }, { alg: 'HS256' }, { kid: '' }, { kid: null }, { crit: ['unsupported'] }]) {
    assert.equal(await api.verifyIdToken(token({}, header)), null);
  }
  for (const value of ['', 'a.b.', 'a.b.c.d', 'e30.e30.signature', 'x'.repeat(16385)]) assert.equal(await api.verifyIdToken(value), null);
  assert.equal(calls.length, 0);
});

test('rejects tampered claims, wrong signatures and unrecognized signing keys', async () => {
  const { api } = setup();
  const parts = token().split('.');
  parts[1] = encode(claims({ sub: 'another-user' }));
  assert.equal(await api.verifyIdToken(parts.join('.')), null);
  assert.equal(await api.verifyIdToken(token({}, {}, attacker.privateKey)), null);
  assert.equal(await api.verifyIdToken(token({}, { kid: 'unknown' })), null);
});

test('checks all identity/time claims and requires verified email independently of signature validity', async () => {
  const { api, calls } = setup();
  const invalid = [
    { aud: 'another-project' }, { aud: [project] }, { aud: null }, { iss: 'https://attacker.invalid' },
    { sub: '' }, { sub: 'a'.repeat(129) }, { sub: 'bad\nuid' }, { sub: 12 },
    { exp: sec }, { exp: 'later' }, { exp: null }, { exp: sec - 1 }, { exp: sec + 0.5 },
    { iat: sec + 1 }, { iat: -1 }, { iat: null }, { iat: 'now' }, { iat: sec + 3601 },
    { email_verified: false }, { email_verified: 'true' }, { email_verified: null },
    { email: '' }, { email: 'not-an-address' }, { email: null },
    { auth_time: sec + 1 }, { auth_time: 'now' }, { auth_time: -1 }, { auth_time: sec }, { nbf: sec + 1 },
  ];
  for (const patch of invalid) assert.equal(await api.verifyIdToken(token(patch)), null, JSON.stringify(patch));
  assert.equal(calls.length, 0, 'invalid claims must not cause key fetches');
  assert.ok(await api.verifyIdToken(token({ auth_time: undefined })));
});

test('honors JWK cache-control and refreshes expired keys', async () => {
  const { api, calls, advance } = setup();
  assert.ok(await api.verifyIdToken(token()));
  assert.ok(await api.verifyIdToken(token()));
  assert.equal(calls.length, 1);
  advance(120001);
  assert.ok(await api.verifyIdToken(token()));
  assert.equal(calls.length, 2);
});

test('deduplicates concurrent key requests and throttles unknown-kid refreshes', async () => {
  const { api, calls, advance } = setup();
  const encoded = token();
  assert.ok((await Promise.all(Array.from({ length: 8 }, () => api.verifyIdToken(encoded)))).every(Boolean));
  assert.equal(calls.length, 1);
  for (let index = 0; index < 3; index++) assert.equal(await api.verifyIdToken(token({}, { kid: 'unknown' })), null);
  assert.equal(calls.length, 1);
  advance(60001);
  assert.equal(await api.verifyIdToken(token({}, { kid: 'unknown' })), null);
  assert.equal(calls.length, 2);
});

test('fails closed on key download failure and does not reuse expired stale keys', async () => {
  let failing = false;
  const { api, advance } = setup(() => failing ? json({ error: 'provider detail' }, 500)
    : json({ keys: [publicJwk] }, 200, { 'cache-control': 'max-age=1' }));
  assert.ok(await api.verifyIdToken(token()));
  failing = true;
  advance(1001);
  assert.equal(await api.verifyIdToken(token()), null);
});

test('role resolution sends the caller token and allows a bootstrap owner only after accepted Firestore lookup', async () => {
  const { api, calls } = setup(() => json({ error: 'missing' }, 404));
  assert.equal(await api.resolveRole(user(owner)), 'owner');
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /\/databases\/named-test-database\/documents\/admins\/test-user$/);
  assert.equal(new Headers(calls[0].init.headers).get('authorization'), 'Bearer caller-id-token');
  assert.equal(calls.some(call => call.url.includes('oauth2')), false);
});

test('admin documents grant owner; active staff roles resolve through the caller Rules', async () => {
  assert.equal(await setup(() => json({ fields: {} })).api.resolveRole(user()), 'owner');
  for (const role of ['owner', 'operations', 'supplier']) {
    const { api, calls } = setup(url => url.includes('/admins/') ? json({}, 404) : json(wireRole(role)));
    assert.equal(await api.resolveRole(user()), role);
    assert.equal(calls.length, 2);
  }
  for (const role of ['owner', 'operations', 'supplier']) {
    const { api } = setup(url => url.includes('/admins/') ? json({}, 404) : json(wireRole(role, 'Paused')));
    assert.equal(await api.resolveRole(user()), 'none');
  }
});

test('permission denial, rejected token and backend failures never become bootstrap-owner access', async () => {
  for (const status of [400, 401, 403, 429, 500, 503]) {
    assert.equal(await setup(() => json({}, status)).api.resolveRole(user(owner)), 'none');
  }
  assert.equal(await setup(() => { throw new Error('network'); }).api.resolveRole(user(owner)), 'none');
});

test('roles are checked on every call so role removal takes effect immediately', async () => {
  let enabled = true;
  const { api, calls } = setup(url => url.includes('/admins/') ? json({}, 404) : json(wireRole('operations', enabled ? 'Active' : 'Paused')));
  assert.equal(await api.resolveRole(user()), 'operations');
  enabled = false;
  assert.equal(await api.resolveRole(user()), 'none');
  assert.equal(calls.length, 4);
});

test('service-account exchange uses a locally verified RS256 JWT, datastore scope and the fixed Google endpoint', async () => {
  const { api, calls } = setup((url, init) => {
    assert.equal(url, 'https://oauth2.googleapis.com/token');
    const params = new URLSearchParams(String(init.body));
    assert.equal(params.get('grant_type'), 'urn:ietf:params:oauth:grant-type:jwt-bearer');
    const parts = params.get('assertion')!.split('.');
    assert.equal(verify('RSA-SHA256', Buffer.from(parts[0] + '.' + parts[1]), keys.publicKey, Buffer.from(parts[2], 'base64url')), true);
    assert.deepEqual(JSON.parse(Buffer.from(parts[0], 'base64url').toString()), { alg: 'RS256', typ: 'JWT' });
    assert.deepEqual(JSON.parse(Buffer.from(parts[1], 'base64url').toString()), {
      iss: serviceEnv.FIREBASE_CLIENT_EMAIL, scope: 'https://www.googleapis.com/auth/datastore',
      aud: 'https://oauth2.googleapis.com/token', iat: sec, exp: sec + 3600,
    });
    return json({ access_token: 'mock-oauth-token', token_type: 'Bearer', expires_in: 3600 });
  });
  assert.equal(await api.getAccessToken(), 'mock-oauth-token');
  assert.equal(calls.length, 1);
});

test('OAuth exchanges are deduplicated and cached with a refresh margin', async () => {
  const { api, calls, advance } = setup(() => json({ access_token: 'mock-token', token_type: 'Bearer', expires_in: 3600 }));
  assert.deepEqual(await Promise.all(Array.from({ length: 8 }, () => api.getAccessToken())), Array(8).fill('mock-token'));
  assert.equal(calls.length, 1);
  advance(3539000);
  assert.equal(await api.getAccessToken(), 'mock-token');
  assert.equal(calls.length, 1);
  advance(2000);
  assert.equal(await api.getAccessToken(), 'mock-token');
  assert.equal(calls.length, 2);
});

test('escaped-newline PEM secrets work without requiring a service-account JSON blob', async () => {
  const api = createFirebaseServices({ ...serviceEnv, FIREBASE_PRIVATE_KEY: serviceEnv.FIREBASE_PRIVATE_KEY.replace(/\n/g, '\\n') }, {
    bootstrapOwnerEmail: owner, now: () => fixed,
    fetch: (async () => json({ access_token: 'mock-token', token_type: 'Bearer', expires_in: 3600 })) as typeof fetch,
  });
  assert.equal(await api.getAccessToken(), 'mock-token');
});

test('credential/provider errors expose no key, assertion or provider response', async () => {
  const api = createFirebaseServices(baseEnv, { bootstrapOwnerEmail: owner, fetch: (() => { throw new Error('must not fetch'); }) as typeof fetch });
  await assert.rejects(api.getAccessToken(), error => error instanceof FirebaseServiceError && error.message === 'Firestore service identity unavailable');
  for (const body of [{}, { access_token: 'secret-response', token_type: 'MAC', expires_in: 3600 }, { access_token: 'secret-response', token_type: 'Bearer', expires_in: -1 }]) {
    await assert.rejects(setup(() => json(body)).api.getAccessToken(), error => error instanceof FirebaseServiceError && !error.message.includes('secret-response'));
  }
  await assert.rejects(setup(() => json({ error: 'secret-provider-detail' }, 401)).api.getAccessToken(), /Firestore service identity unavailable/);
});

test('Firestore transport pins its project/database, injects server OAuth and preserves response status', async () => {
  const { api, calls } = setup(url => url.includes('oauth2.googleapis.com')
    ? json({ access_token: 'server-token', token_type: 'Bearer', expires_in: 3600 }) : json({ ok: true }, 409));
  assert.equal((await api.firestoreRequest(':commit', { method: 'POST', headers: { Authorization: 'Bearer malicious-override', 'Content-Type': 'application/json' }, body: '{}' })).status, 409);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].url, `https://firestore.googleapis.com/v1/projects/${project}/databases/named-test-database/documents:commit`);
  assert.equal(new Headers(calls[1].init.headers).get('Authorization'), 'Bearer server-token');
  assert.equal(calls[1].init.method, 'POST');
  assert.equal(calls[1].init.body, '{}');
  for (const suffix of ['https://attacker.invalid', '/../../other-project', '/%2e%2e/%2e%2e/other-project', '/bookings/id#fragment', '/bookings\\id']) {
    await assert.rejects(api.firestoreRequest(suffix), /Invalid Firestore path/);
  }
  assert.equal(calls.length, 2);
});

test('getDocument returns decoded plain data plus the real document ID; 404 is null', async () => {
  let exists = true;
  const { api } = setup(url => url.includes('oauth2.googleapis.com')
    ? json({ access_token: 'server-token', token_type: 'Bearer', expires_in: 3600 })
    : exists ? json({ name: 'projects/demo/databases/test/documents/bookings/WT-REAL', fields: {
      id: { stringValue: 'untrusted-field-id' }, guestName: { stringValue: 'Guest' }, total: { doubleValue: 12.5 },
      adults: { integerValue: '2' }, paid: { booleanValue: false }, missing: { nullValue: null },
      createdAt: { timestampValue: '2026-12-03T12:00:00Z' },
      tags: { arrayValue: { values: [{ stringValue: 'sea' }, { mapValue: { fields: { value: { integerValue: '1' } } } }] } },
    } }) : json({}, 404));
  assert.deepEqual(await api.getDocument('bookings/WT-REAL'), {
    id: 'WT-REAL', guestName: 'Guest', total: 12.5, adults: 2, paid: false, missing: null,
    createdAt: '2026-12-03T12:00:00Z', tags: ['sea', { value: 1 }],
  });
  exists = false;
  assert.equal(await api.getDocument('/bookings/WT-REAL'), null);
});

test('Firestore transport failures and invalid documents are reported without response bodies', async () => {
  for (const mode of ['network', 'http', 'invalid']) {
    const { api } = setup(url => {
      if (url.includes('oauth2.googleapis.com')) return json({ access_token: 'mock', token_type: 'Bearer', expires_in: 3600 });
      if (mode === 'network') throw new Error('sensitive-network-detail');
      return mode === 'http' ? json({ error: 'sensitive-provider-detail' }, 500) : json({ fields: { token: 'sensitive-data' } });
    });
    await assert.rejects(api.getDocument('bookings/WT-REAL'), error => error instanceof FirebaseServiceError && !error.message.includes('sensitive'));
  }
});

test('an existing empty Firestore document is distinct from a missing document', async () => {
  const { api } = setup(url => url.includes('oauth2.googleapis.com')
    ? json({ access_token: 'mock-token', token_type: 'Bearer', expires_in: 3600 })
    : json({ name: 'projects/demo/databases/test/documents/bookings/WT-EMPTY' }));
  assert.deepEqual(await api.getDocument('bookings/WT-EMPTY'), { id: 'WT-EMPTY' });
});

test('decodes empty Firestore containers without prototypes or unsupported values', () => {
  assert.deepEqual(decodeFirestoreFields({ map: { mapValue: {} }, list: { arrayValue: {} } }), { map: {}, list: [] });
  assert.throws(() => decodeFirestoreFields({ bad: { unknown: true } }), /Invalid Firestore response/);
});
