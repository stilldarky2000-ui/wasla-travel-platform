import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createApi, readJson, type Env, type Dependencies } from '../src/index.ts';
import { decodeFirestoreFields } from '../src/firebase.ts';
import { voucherToken } from '../src/security.ts';

function fixture() {
  const accesses: string[] = [];
  let role = 'owner';
  let failure = false;
  let limited = false;
  const limiter = { async limit({ key }: { key: string }) { assert.match(key, /^[a-f0-9]{64}$/); return { success: !limited }; } };
  const env: Env = { APP_URL: 'https://wasla.example.test', FIREBASE_PROJECT_ID: 'demo-wasla', FIRESTORE_DATABASE_ID: '(default)', VOUCHER_LINK_SECRET: 'v'.repeat(64), API_RATE_LIMITER: limiter, BOOKING_RATE_LIMITER: limiter, RESEND_API_KEY: 'not-a-real-provider-key' };
  const firebase: ReturnType<NonNullable<Dependencies['firebase']>> = {
    async verifyIdToken(token) { return token === 'verified-staff' ? { uid: 'staff-one', email: 'staff@example.test', emailVerified: true, idToken: token } : null; },
    async resolveRole() { return role as 'owner' | 'operations' | 'supplier' | 'none'; },
    async getDocument(path) {
      accesses.push(path);
      if (failure) throw new Error('PRIVATE INTERNAL PROVIDER DETAIL');
      if (path.endsWith('MISSING')) return null;
      return { id: 'WT12345678', guestName: 'Guest', status: 'Pending', grossEur: 80, guestEmail: 'private@example.test', notes: 'PRIVATE NOTE', costEur: 20, locationImageUrl: 'PRIVATE IMAGE' };
    },
    async firestoreRequest() { throw new Error('Unexpected write'); },
  };
  const api = createApi({ firebase: () => firebase });
  const request = (path: string, init: RequestInit = {}) => api.fetch(new Request(env.APP_URL + path, init), env);
  return { env, accesses, request, setRole: (value: string) => { role = value; }, setFailure: () => { failure = true; }, setLimited: () => { limited = true; } };
}

test('public configuration reveals feature switches and public settings only', async () => {
  const f = fixture();
  const response = await f.request('/api/config');
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(body.features, { ai: false, ads: false, voice: false, maps: false, websiteMessages: false });
  assert.equal(JSON.stringify(body).includes(f.env.RESEND_API_KEY!), false);
  assert.equal(JSON.stringify(body).includes(f.env.VOUCHER_LINK_SECRET), false);
  assert.equal(f.accesses.length, 0);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.equal(response.headers.get('X-Request-ID'), body.requestId);
  assert.deepEqual((await (await f.request('/api/maps-config')).json()).apiKey, '');
});

test('maps configuration returns the configured browser key without exposing server secrets', async () => {
  const f = fixture();
  Object.assign(f.env, { GOOGLE_MAPS_PLATFORM_KEY: 'configured-staging-browser-key' });
  const response = await f.request('/api/maps-config');
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.apiKey, 'configured-staging-browser-key');
  assert.deepEqual(Object.keys(body).sort(), ['apiKey', 'requestId']);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.equal(response.headers.get('X-Request-ID'), body.requestId);
  assert.equal(JSON.stringify(body).includes(f.env.RESEND_API_KEY!), false);
  assert.equal(JSON.stringify(body).includes(f.env.VOUCHER_LINK_SECRET), false);
  assert.equal(f.accesses.length, 0);
});

test('maps configuration preserves the empty response when no browser key is configured', async () => {
  const f = fixture();
  Object.assign(f.env, { GOOGLE_MAPS_PLATFORM_KEY: '' });
  const response = await f.request('/api/maps-config');
  assert.equal(response.status, 200);
  assert.equal((await response.json()).apiKey, '');
  assert.equal(f.accesses.length, 0);
});

test('staff routes reject missing/invalid tokens and insufficient roles', async () => {
  const f = fixture();
  assert.equal((await f.request('/api/staff/session')).status, 401);
  assert.equal((await f.request('/api/staff/session', { headers: { Authorization: 'Bearer forged' } })).status, 401);
  const init = { headers: { Authorization: 'Bearer verified-staff' } };
  f.setRole('supplier');
  assert.equal((await f.request('/api/staff/session', init)).status, 403);
  f.setRole('operations');
  assert.equal((await f.request('/api/staff/session', init)).status, 200);
  assert.equal((await f.request('/api/notifications/status', init)).status, 403);
  f.setRole('owner');
  assert.equal((await f.request('/api/notifications/status', init)).status, 200);
});

test('private voucher uses the existing HMAC format and never exposes internal booking fields', async () => {
  const f = fixture();
  const token = await voucherToken('WT12345678', f.env.VOUCHER_LINK_SECRET);
  assert.equal(token, createHmac('sha256', f.env.VOUCHER_LINK_SECRET).update('voucher:v1:WT12345678').digest('hex'));
  assert.equal((await f.request('/api/vouchers/WT12345678')).status, 403);
  assert.equal(f.accesses.length, 0);
  assert.equal((await f.request('/api/vouchers/WTOTHER', { headers: { 'X-Voucher-Token': token } })).status, 403);
  const response = await f.request('/api/vouchers/WT12345678', { headers: { 'X-Voucher-Token': token } });
  const { voucher } = await response.json();
  assert.equal(response.status, 200);
  assert.equal(voucher.guestName, 'Guest');
  assert.equal(voucher.status, 'Pending');
  for (const field of ['guestEmail', 'notes', 'costEur', 'locationImageUrl']) assert.equal(field in voucher, false);
});

test('staff-issued links require authentication and a persisted booking', async () => {
  const f = fixture();
  const path = '/api/vouchers/WT12345678/link';
  assert.equal((await f.request(path, { method: 'POST' })).status, 401);
  const init = { method: 'POST', headers: { Authorization: 'Bearer verified-staff', Origin: f.env.APP_URL } };
  assert.equal((await f.request('/api/vouchers/MISSING/link', init)).status, 404);
  const response = await f.request(path, init);
  assert.equal((await response.json()).token, await voucherToken('WT12345678', f.env.VOUCHER_LINK_SECRET));
  assert.equal((await f.request(path, { ...init, headers: { ...init.headers, Origin: 'https://attacker.example.test' } })).status, 403);
});

test('oversized staff request is rejected even with no trusted length header', async () => {
  const f = fixture();
  const response = await f.request('/api/vouchers/WT12345678/link', { method: 'POST', headers: { Authorization: 'Bearer verified-staff', 'Content-Type': 'application/json' }, body: JSON.stringify({ excess: 'x'.repeat(2048) }) });
  assert.equal(response.status, 413);
});

test('rate binding denies before Firestore and a missing binding fails closed', async () => {
  const f = fixture();
  f.setLimited();
  const response = await f.request('/api/vouchers/WT12345678');
  assert.equal(response.status, 429);
  assert.equal(response.headers.get('Retry-After'), '60');
  assert.equal(f.accesses.length, 0);
  f.env.API_RATE_LIMITER = undefined as never;
  assert.equal((await f.request('/api/health')).status, 503);
});

test('provider failure returns a generic error and a matching trace identifier', async () => {
  const f = fixture();
  f.setFailure();
  const token = await voucherToken('WT12345678', f.env.VOUCHER_LINK_SECRET);
  const response = await f.request('/api/vouchers/WT12345678', { headers: { 'X-Voucher-Token': token } });
  const body = await response.json();
  assert.equal(response.status, 503);
  assert.equal(JSON.stringify(body).includes('PRIVATE'), false);
  assert.equal(body.requestId, response.headers.get('X-Request-ID'));
});

test('disabled features cannot invoke Firebase or a provider', async () => {
  const f = fixture();
  for (const path of ['/api/assistant', '/api/translate', '/api/ads/generate', '/api/owner/copilot', '/api/owner/tts', '/api/trips/translate', '/api/guest/conversations/WT12345678']) {
    assert.equal((await f.request(path, { method: 'POST' })).status, 404);
  }
  assert.equal(f.accesses.length, 0);
});

test('JSON reader checks media type, byte size, malformed JSON and object shape', async () => {
  const request = (body: string, type = 'application/json') => new Request('https://example.test', { method: 'POST', headers: { 'Content-Type': type }, body });
  await assert.rejects(readJson(request('{}', 'text/plain'), 16), error => (error as any).status === 415);
  await assert.rejects(readJson(request('x'.repeat(17)), 16), error => (error as any).status === 413);
  await assert.rejects(readJson(request('{'), 16), error => (error as any).status === 400);
  await assert.rejects(readJson(request('[]'), 16), error => (error as any).status === 400);
  assert.deepEqual(await readJson(request('{"ok":true}'), 16), { ok: true });
});

function bookingRouteFixture(options: { role?: string; turnstileSecret?: string; turnstile?: Record<string, unknown> } = {}) {
  const docs = new Map<string, Record<string, unknown>>([
    ['trips/sea-trip', {
      id: 'sea-trip', name: { en: 'Island excursion' }, category: 'sea', destination: 'Hurghada',
      price: 40, supplierName: 'Marine Partner', supplierUid: 'supplier-one', approvalStatus: 'Approved',
      departureTimes: ['09:00 AM'], maxGuests: 8,
    }],
    ['staff_roles/supplier-one', { status: 'Active', role: 'supplier' }],
    ['suppliers/supplier-one', { status: 'Active', linkedUid: 'supplier-one' }],
  ]);
  const commits: string[][] = [];
  const reads: string[] = [];
  const captchaCalls: RequestInit[] = [];
  const limiter = { async limit() { return { success: true }; } };
  const env: Env = {
    APP_URL: 'https://wasla.example.test', FIREBASE_PROJECT_ID: 'demo-wasla', FIRESTORE_DATABASE_ID: '(default)',
    VOUCHER_LINK_SECRET: 'v'.repeat(64), TURNSTILE_SITE_KEY: 'sitekey_1234567890abcd',
    TURNSTILE_SECRET_KEY: options.turnstileSecret ?? 'mock-turnstile-secret',
    API_RATE_LIMITER: limiter, BOOKING_RATE_LIMITER: limiter,
  };
  const firebase: ReturnType<NonNullable<Dependencies['firebase']>> = {
    async verifyIdToken(token) {
      return token === 'verified-staff'
        ? { uid: 'staff-one', email: 'staff@example.test', emailVerified: true, idToken: token }
        : null;
    },
    async resolveRole() { return (options.role || 'owner') as 'owner' | 'operations' | 'supplier' | 'none'; },
    async getDocument(path) { reads.push(path); return structuredClone(docs.get(path) || null); },
    async firestoreRequest(suffix, init) {
      const body = JSON.parse(String(init?.body || '{}')) as Record<string, any>;
      if (suffix === ':runQuery') {
        const filter = body.structuredQuery.where.fieldFilter;
        const matches = [...docs].filter(([path, data]) => path.startsWith('suppliers/') && data[filter.field.fieldPath] === filter.value.stringValue);
        return Response.json(matches.map(([path, data]) => ({
          document: { name: path, fields: Object.fromEntries(Object.entries(data).map(([key, value]) => [key, { stringValue: value }])) },
        })));
      }
      assert.equal(suffix, ':commit');
      const writes = body.writes as { update: { name: string; fields: Record<string, unknown> }; updateTransforms: { fieldPath: string }[]; updateMask?: unknown }[];
      const paths = writes.map(write => write.update.name.split('/documents/')[1]);
      if (!writes[0].updateMask && paths.some(path => docs.has(path))) return Response.json({}, { status: 409 });
      for (const write of writes) {
        const path = write.update.name.split('/documents/')[1];
        const fields = decodeFirestoreFields(write.update.fields);
        for (const transform of write.updateTransforms) fields[transform.fieldPath] = new Date().toISOString();
        docs.set(path, fields);
      }
      commits.push(paths);
      return Response.json({ writeResults: writes.map(() => ({ updateTime: new Date().toISOString() })) });
    },
  };
  const api = createApi({
    firebase: () => firebase,
    fetch: (async (_url, init) => {
      captchaCalls.push(init || {});
      return Response.json(options.turnstile ?? { success: true, hostname: 'wasla.example.test', action: 'booking' });
    }) as typeof fetch,
  });
  const request = (payload: Record<string, unknown>, headers: Record<string, string> = {}, origin?: string) => api.fetch(new Request(env.APP_URL + '/api/bookings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(origin === undefined ? {} : { Origin: origin }), ...headers },
    body: JSON.stringify(payload),
  }), env);
  const input = (patch: Record<string, unknown> = {}) => ({
    requestId: 'a1234567-1234-4123-8123-123456789abc', tripId: 'sea-trip', date: '2027-01-15',
    departureTime: '09:00 AM', adults: 1, children: 0, infants: 0, guestName: 'Test Guest',
    guestEmail: 'guest@example.test', guestWhatsapp: '+201000000000', hotel: 'Test Hotel',
    expectedTotalEur: 40, turnstileToken: 'mock-challenge', ...patch,
  });
  return { env, api, request, input, docs, reads, commits, captchaCalls };
}

test('public booking route verifies Turnstile, writes through the Worker and returns the server quote', async () => {
  const f = bookingRouteFixture();
  const response = await f.request(f.input(), { 'CF-Connecting-IP': '192.0.2.10' }, f.env.APP_URL);
  const result = await response.json();
  assert.equal(response.status, 201);
  assert.equal(result.ok, true);
  assert.equal(result.booking.grossEur, 40);
  assert.equal(result.booking.tripTitle, 'Island excursion');
  assert.equal(result.booking.guestEmail, 'guest@example.test');
  assert.equal(result.booking.guestWhatsapp, '+201000000000');
  assert.equal(result.booking.guideLanguage, 'English');
  assert.equal(result.replayed, false);
  assert.equal(result.voucherToken.length, 64);
  assert.equal(f.commits.length, 2);
  assert.equal(f.commits[0].length, 5);
  assert.equal(f.captchaCalls.length, 1);
  assert.equal(new URLSearchParams(String(f.captchaCalls[0].body)).get('remoteip'), '192.0.2.10');
  assert.equal(f.docs.get('bookings/' + result.booking.id)?.status, 'Pending');
});

test('booking route requires same-origin JSON and fails closed without CAPTCHA or on stale price', async () => {
  const f = bookingRouteFixture();
  assert.equal((await f.request(f.input())).status, 403);
  assert.equal((await f.request(f.input(), {}, 'https://attacker.example.test')).status, 403);
  const absent = bookingRouteFixture({ turnstileSecret: '' });
  const unavailable = await absent.request(absent.input(), {}, absent.env.APP_URL);
  assert.equal(unavailable.status, 503);
  assert.equal((await unavailable.json()).code, 'CAPTCHA_UNAVAILABLE');
  assert.equal(absent.commits.length, 0);
  const stale = bookingRouteFixture();
  const changed = await stale.request(stale.input({ expectedTotalEur: 41 }), {}, stale.env.APP_URL);
  assert.equal(changed.status, 409);
  assert.equal((await changed.json()).code, 'PRICE_CHANGED');
  assert.equal(stale.commits.length, 0);
});

test('only verified owner or operations staff can bypass the public challenge', async () => {
  const denied = bookingRouteFixture({ role: 'supplier' });
  const deniedResponse = await denied.request(denied.input({ turnstileToken: '' }), { Authorization: 'Bearer verified-staff' }, denied.env.APP_URL);
  assert.equal(deniedResponse.status, 403);
  assert.equal(denied.commits.length, 0);
  assert.equal(denied.captchaCalls.length, 0);

  const owner = bookingRouteFixture({ turnstileSecret: '' });
  const staffResponse = await owner.request(owner.input({ turnstileToken: '' }), { Authorization: 'Bearer verified-staff' }, owner.env.APP_URL);
  assert.equal(staffResponse.status, 201);
  assert.equal(owner.captchaCalls.length, 0);
  assert.equal(owner.commits.length, 2);
});
