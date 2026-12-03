import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createApi, readJson, type Env, type Dependencies } from '../src/index.ts';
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
