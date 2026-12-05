import { createFirebaseServices } from './firebase';
import { runImageRetention } from './imageRetention';
import { LIFECYCLE_KINDS, runScheduledEmails, sendLifecycleEmail } from './lifecycleEmails';
import type { LifecycleKind } from './emailTemplate';
import { guestVoucher, privateRateKey, validBookingId, validVoucherToken, voucherToken } from './security';
import { BookingError, createBookingService } from './bookings';
import { dispatchBookingEmails } from './notifications';

export interface RateLimitBinding {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface Env {
  ENVIRONMENT?: 'staging' | 'production';
  APP_URL: string;
  FIREBASE_PROJECT_ID: string;
  FIRESTORE_DATABASE_ID: string;
  BOOTSTRAPPED_OWNER_EMAIL?: string;
  FIREBASE_CLIENT_EMAIL?: string;
  FIREBASE_PRIVATE_KEY?: string;
  VOUCHER_LINK_SECRET: string;
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  GOOGLE_MAPS_PLATFORM_KEY?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  OWNER_ALERT_EMAIL?: string;
  REVIEW_URL?: string;
  API_RATE_LIMITER: RateLimitBinding;
  BOOKING_RATE_LIMITER: RateLimitBinding;
}

type FirebaseServices = Pick<ReturnType<typeof createFirebaseServices>, 'verifyIdToken' | 'resolveRole' | 'getDocument' | 'firestoreRequest'>;
export interface Dependencies {
  firebase?: (env: Env) => FirebaseServices;
  fetch?: typeof fetch;
}

export class HttpError extends Error {
  constructor(public readonly status: number, public readonly code: string) { super(code); }
}

export function json(data: Record<string, unknown>, status: number, requestId: string, extra: HeadersInit = {}): Response {
  return new Response(JSON.stringify({ ...data, requestId }), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Request-ID': requestId, ...extra },
  });
}

/** Limit actual streamed bytes, not just the untrusted Content-Length header. */
export async function readJson(request: Request, maxBytes: number): Promise<Record<string, unknown>> {
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') throw new HttpError(415, 'JSON_REQUIRED');
  if (Number(request.headers.get('Content-Length') || 0) > maxBytes) throw new HttpError(413, 'REQUEST_TOO_LARGE');
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, 'INVALID_REQUEST');
  let size = 0;
  const chunks: Uint8Array[] = [];
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) { await reader.cancel(); throw new HttpError(413, 'REQUEST_TOO_LARGE'); }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    const result: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (!result || typeof result !== 'object' || Array.isArray(result)) throw new Error();
    return result as Record<string, unknown>;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, 'INVALID_REQUEST');
  } finally { reader.releaseLock(); }
}

export function requireSameOrigin(request: Request, env: Env, required = false): void {
  let allowed: URL;
  try { allowed = new URL(env.APP_URL); } catch { throw new HttpError(503, 'SERVICE_UNAVAILABLE'); }
  if (allowed.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(allowed.hostname)) throw new HttpError(503, 'SERVICE_UNAVAILABLE');
  const origin = request.headers.get('Origin');
  if ((required && !origin) || (origin && origin !== allowed.origin)) throw new HttpError(403, 'ORIGIN_NOT_ALLOWED');
}

export function createApi(dependencies: Dependencies = {}) {
  const serviceCache = new WeakMap<Env, FirebaseServices>();
  return {
    async scheduled(_event: unknown, env: Env): Promise<void> {
      let firebase = serviceCache.get(env);
      if (!firebase) {
        firebase = (dependencies.firebase || (value => createFirebaseServices(value, { bootstrapOwnerEmail: value.BOOTSTRAPPED_OWNER_EMAIL || '', fetch: dependencies.fetch })))(env);
        serviceCache.set(env, firebase);
      }
      try { console.log(JSON.stringify({ event: 'wasla_scheduled_emails', ...(await runScheduledEmails(env, firebase, { fetch: dependencies.fetch })) })); }
      catch { console.error(JSON.stringify({ event: 'wasla_scheduled_emails_failed' })); }
      try { console.log(JSON.stringify({ event: 'wasla_image_retention', ...(await runImageRetention(firebase)) })); }
      catch { console.error(JSON.stringify({ event: 'wasla_image_retention_failed' })); }
    },
    async fetch(request: Request, env: Env): Promise<Response> {
      const requestId = crypto.randomUUID();
      try {
        const url = new URL(request.url);
        if (!url.pathname.startsWith('/api/')) throw new HttpError(404, 'NOT_FOUND');
        const binding = url.pathname === '/api/bookings' ? env.BOOKING_RATE_LIMITER : env.API_RATE_LIMITER;
        if (!binding || typeof binding.limit !== 'function') throw new HttpError(503, 'SERVICE_UNAVAILABLE');
        const key = await privateRateKey(request.headers.get('CF-Connecting-IP') || 'unknown');
        if (!(await binding.limit({ key })).success) return json({ ok: false, error: 'Please try again later.', code: 'RATE_LIMITED' }, 429, requestId, { 'Retry-After': '60' });
        if (!['GET', 'POST'].includes(request.method)) throw new HttpError(405, 'METHOD_NOT_ALLOWED');
        if (request.method === 'POST') requireSameOrigin(request, env);
        if (request.method === 'POST' && request.body && url.pathname !== '/api/bookings') {
          const payload = await readJson(request, 1024);
          if (Object.keys(payload).length) throw new HttpError(400, 'INVALID_REQUEST');
        }
        if (request.method === 'GET' && url.pathname === '/api/health') return json({ ok: true, service: 'wasla-api' }, 200, requestId);
        if (request.method === 'GET' && url.pathname === '/api/maps-config') return json({ apiKey: env.GOOGLE_MAPS_PLATFORM_KEY || '' }, 200, requestId);
        if (request.method === 'GET' && url.pathname === '/api/config') return json({
          features: { ai: false, ads: false, voice: false, maps: false, websiteMessages: false },
          turnstileSiteKey: env.TURNSTILE_SITE_KEY || '',
        }, 200, requestId);

        // These features have no release runtime and must never call an AI provider.
        if (/^\/api\/(assistant|translate|ads|owner|trips\/translate|(?:guest|staff)\/conversations)(?:\/|$)/.test(url.pathname)) throw new HttpError(404, 'FEATURE_DISABLED');
        let firebase = serviceCache.get(env);
        if (!firebase) {
          firebase = (dependencies.firebase || (value => createFirebaseServices(value, { bootstrapOwnerEmail: value.BOOTSTRAPPED_OWNER_EMAIL || '', fetch: dependencies.fetch })))(env);
          serviceCache.set(env, firebase);
        }
        const staff = async (ownerOnly = false) => {
          const match = /^Bearer (\S+)$/i.exec(request.headers.get('Authorization') || '');
          if (!match) throw new HttpError(401, 'AUTHENTICATION_REQUIRED');
          const user = await firebase.verifyIdToken(match[1]);
          if (!user || !user.emailVerified) throw new HttpError(401, 'AUTHENTICATION_REQUIRED');
          const role = await firebase.resolveRole(user);
          if (role !== 'owner' && (ownerOnly || role !== 'operations')) throw new HttpError(403, 'FORBIDDEN');
          return { user, role };
        };
        if (request.method === 'POST' && url.pathname === '/api/bookings') {
          requireSameOrigin(request, env, true);
          const payload = await readJson(request, 8192);
          const authorization = request.headers.get('Authorization');
          const isStaff = authorization ? (await staff(), true) : false;
          const service = createBookingService({
            APP_URL: env.APP_URL,
            FIREBASE_PROJECT_ID: env.FIREBASE_PROJECT_ID,
            FIRESTORE_DATABASE_ID: env.FIRESTORE_DATABASE_ID,
            VOUCHER_LINK_SECRET: env.VOUCHER_LINK_SECRET,
            TURNSTILE_SECRET_KEY: env.TURNSTILE_SECRET_KEY,
            RESEND_API_KEY: env.RESEND_API_KEY,
            RESEND_FROM_EMAIL: env.RESEND_FROM_EMAIL,
            OWNER_ALERT_EMAIL: env.OWNER_ALERT_EMAIL,
          }, firebase, { fetch: dependencies.fetch });
          const result = await service.submit(payload, {
            staff: isStaff,
            remoteIp: request.headers.get('CF-Connecting-IP') || undefined,
          });
          if (!result.replayed) {
            try { await dispatchBookingEmails(env, firebase, result.booking, result.voucherToken, { fetch: dependencies.fetch }); }
            catch { console.error(JSON.stringify({ event: 'wasla_email_status_pending', requestId, code: 'EMAIL_DISPATCH_FAILED' })); }
          }
          return json(result, result.replayed ? 200 : 201, requestId);
        }
        if (request.method === 'GET' && url.pathname === '/api/staff/session') {
          const { user, role } = await staff();
          return json({ ok: true, uid: user.uid, role }, 200, requestId);
        }
        if (request.method === 'GET' && url.pathname === '/api/notifications/status') {
          await staff(true);
          return json({ ok: true, emailConfigured: Boolean(env.RESEND_API_KEY && env.RESEND_FROM_EMAIL && env.OWNER_ALERT_EMAIL), whatsappMode: 'manual' }, 200, requestId);
        }
        if (request.method === 'POST' && url.pathname === '/api/vouchers/sync') {
          await staff();
          return json({ ok: true, source: 'firestore', synced: 0 }, 200, requestId);
        }
        const lifecycle = /^\/api\/bookings\/([A-Z0-9_-]{3,64})\/emails\/([a-z]+)$/i.exec(url.pathname);
        if (request.method === 'POST' && lifecycle) {
          await staff();
          const kind = lifecycle[2].toLowerCase() as LifecycleKind;
          if (!LIFECYCLE_KINDS.includes(kind)) throw new HttpError(404, 'NOT_FOUND');
          const result = await sendLifecycleEmail(env, firebase, kind, lifecycle[1].toUpperCase(), { fetch: dependencies.fetch, force: url.searchParams.get('resend') === '1' });
          if (result === 'missing') throw new HttpError(404, 'NOT_FOUND');
          return json({ ok: result === 'sent' || result === 'skipped', result }, 200, requestId);
        }
        const link = /^\/api\/vouchers\/([A-Z0-9_-]{3,64})\/link$/i.exec(url.pathname);
        if (request.method === 'POST' && link) {
          await staff();
          const id = link[1].toUpperCase();
          if (!await firebase.getDocument('bookings/' + id)) throw new HttpError(404, 'NOT_FOUND');
          return json({ token: await voucherToken(id, env.VOUCHER_LINK_SECRET) }, 200, requestId);
        }
        const voucher = /^\/api\/vouchers\/([A-Z0-9_-]{3,64})$/i.exec(url.pathname);
        if (request.method === 'GET' && voucher) {
          const id = voucher[1].toUpperCase();
          if (!validBookingId(id) || !await validVoucherToken(id, request.headers.get('X-Voucher-Token') || '', env.VOUCHER_LINK_SECRET)) throw new HttpError(403, 'PRIVATE_LINK_REQUIRED');
          const booking = await firebase.getDocument('bookings/' + id);
          if (!booking) throw new HttpError(404, 'NOT_FOUND');
          return json({ ok: true, voucher: guestVoucher({ ...booking, id }) }, 200, requestId);
        }
        throw new HttpError(404, 'NOT_FOUND');
      } catch (error) {
        const known = error instanceof HttpError || error instanceof BookingError;
        const status = known ? error.status : 503;
        const code = known ? error.code : 'SERVICE_UNAVAILABLE';
        if (status >= 500) console.error(JSON.stringify({ event: 'wasla_api_failure', requestId, code }));
        return json({ ok: false, error: status >= 500 ? 'Service temporarily unavailable.' : 'The request could not be completed.', code }, status, requestId);
      }
    },
  };
}

export default createApi();
