import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createApi, type Env, type Dependencies } from '../workers/api/src/index.ts';
import { decodeFirestoreFields } from '../workers/api/src/firebase.ts';
import { pendingEmailLogs } from '../workers/api/src/notifications.ts';

// This suite deliberately refuses cloud hosts, production project IDs and the
// default database. Provider requests are injected mocks; only localhost is fetched.
if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8094') {
  throw new Error('Run with the dedicated local Firestore emulator at 127.0.0.1:8094.');
}
const project = 'demo-wasla-staging';
const databaseId = 'ai-studio-waslatravelhurgh-3fa1bc37-c47f-4aef-af93-bd53d7bb71d1';
const origin = 'http://127.0.0.1:8094';
const database = `projects/${project}/databases/${databaseId}`;
const documents = `${database}/documents`;
const actualFetch = globalThis.fetch.bind(globalThis);
const stamp = new Date();
const tripDate = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
type Data = Record<string, unknown>;
type WireWrite = { update?: { name: string; fields: Data }; updateMask?: unknown; delete?: string };

async function localFetch(path: string, init: RequestInit = {}) {
  const url = new URL(path, origin);
  assert.equal(url.origin, origin, 'Tests may reach only the dedicated local emulator');
  return actualFetch(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(15000) });
}
function field(value: unknown): Data {
  if (value === null) return { nullValue: null };
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(field) } };
  if (typeof value === 'string') return { stringValue: value };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  if (value && typeof value === 'object') return { mapValue: { fields: fields(value as Data) } };
  throw new TypeError('Unsupported local fixture field');
}
const fields = (data: Data): Data => Object.fromEntries(Object.entries(data).map(([key, value]) => [key, field(value)]));
const update = (path: string, data: Data): WireWrite => ({ update: { name: `${documents}/${path}`, fields: fields(data) } });
async function commit(writes: WireWrite[], token?: string) {
  return localFetch(`/v1/${documents}:commit`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ writes }),
  });
}
async function read(path: string, token?: string) {
  return localFetch(`/v1/${documents}/${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
}
async function saved(path: string): Promise<Data> {
  const response = await read(path, 'owner');
  assert.equal(response.status, 200, 'Expected a persisted local Firestore document');
  return decodeFirestoreFields((await response.json()).fields);
}
function userToken(uid: string, email: string) {
  const encoded = (value: Data) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const seconds = Math.floor(Date.now() / 1000);
  return `${encoded({ alg: 'none', typ: 'JWT' })}.${encoded({
    iss: `https://securetoken.google.com/${project}`, aud: project, sub: uid, user_id: uid,
    email, email_verified: true, iat: seconds, exp: seconds + 3600, auth_time: seconds,
    firebase: { sign_in_provider: 'custom', identities: {} },
  })}.`;
}
const owner = userToken('staging-owner-test', 'stilldarky2000@gmail.com');
const operations = userToken('staging-operator-test', 'operator@example.invalid');
const guest = userToken('staging-guest-test', 'guest@example.invalid');
const limiter = { async limit() { return { success: true }; } };
const env: Env = {
  ENVIRONMENT: 'staging', APP_URL: 'https://staging.example.invalid',
  FIREBASE_PROJECT_ID: project, FIRESTORE_DATABASE_ID: databaseId,
  VOUCHER_LINK_SECRET: 'local-emulator-voucher-key-only-'.repeat(2),
  TURNSTILE_SECRET_KEY: 'local-mock-turnstile-key', RESEND_API_KEY: 'local-mock-resend-key',
  RESEND_FROM_EMAIL: 'Wasla Travel <booking@example.invalid>', OWNER_ALERT_EMAIL: 'operations@example.invalid',
  API_RATE_LIMITER: limiter, BOOKING_RATE_LIMITER: limiter,
};

test.before(async () => {
  const config = JSON.parse(await readFile(new URL('../firebase.staging-test.json', import.meta.url), 'utf8'));
  assert.equal(config.firestore.database, databaseId);
  assert.equal(config.firestore.rules, 'firestore.rules');
  assert.equal(config.emulators.firestore.port, 8094);
  const rules = await readFile(new URL('../firestore.rules', import.meta.url), 'utf8');
  // Explicitly load rules into the named database; implicit emulator databases
  // otherwise have open rules and would make write-denial tests meaningless.
  const uploaded = await localFetch(`/emulator/v1/${database}:securityRules`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rules: { files: [{ name: 'firestore.rules', content: rules }] } }),
  });
  assert.equal(uploaded.status, 200, 'Named database rules must load successfully');
  const cleared = await localFetch(`/emulator/v1/${database}/documents`, { method: 'DELETE' });
  assert.equal(cleared.status, 200);
  const seeded = await commit([
    update('trips/staging-sea-trip', {
      id: 'staging-sea-trip', name: { en: 'Local island excursion' }, category: 'sea', destination: 'Hurghada',
      price: 40, supplierName: 'Local Marine Partner', supplierUid: 'staging-supplier', approvalStatus: 'Approved',
      departureTimes: ['09:00 AM'], maxGuests: 8,
    }),
    update('suppliers/staging-supplier', { status: 'Active', linkedUid: 'staging-supplier' }),
    update('staff_roles/staging-supplier', { status: 'Active', role: 'supplier' }),
    update('staff_roles/staging-operator-test', {
      uid: 'staging-operator-test', email: 'operator@example.invalid', displayName: 'Local Operations',
      status: 'Active', role: 'operations', createdAt: stamp, updatedAt: stamp,
    }),
    update('email_logs/rules-existing', {
      id: 'rules-existing', to: 'guest@example.invalid', subject: 'Local fixture',
      type: 'Booking Confirmation', sentAt: '', status: 'Pending', createdAt: stamp,
    }),
  ], 'owner');
  assert.equal(seeded.status, 200);
});

function fixture(options: { failGuest?: boolean; failAudit?: boolean } = {}) {
  const providerCalls: { url: string; init: RequestInit; body: Data }[] = [];
  const commits: WireWrite[][] = [];
  let captchaCalls = 0;
  const firebase: ReturnType<NonNullable<Dependencies['firebase']>> = {
    // This injected test transport is never part of the production Worker.
    async verifyIdToken() { return null; },
    async resolveRole() { return 'none'; },
    async getDocument(path) {
      assert.match(path, /^[a-z_]+\/[A-Za-z0-9_-]+$/);
      const response = await read(path, 'owner');
      if (response.status === 404) return null;
      assert.equal(response.status, 200);
      const data = await response.json();
      return { ...decodeFirestoreFields(data.fields), id: path.split('/').pop()! };
    },
    async firestoreRequest(suffix, init = {}) {
      assert.ok([':commit', ':runQuery'].includes(suffix));
      if (suffix === ':commit') {
        const writes = JSON.parse(String(init.body)).writes as WireWrite[];
        for (const write of writes) assert.ok(write.update?.name.startsWith(documents + '/'));
        commits.push(writes);
        if (options.failAudit && writes.every(write => write.updateMask)) return Response.json({}, { status: 503 });
      }
      const headers = new Headers(init.headers);
      headers.set('Authorization', 'Bearer owner'); // Local emulator Admin token only.
      return localFetch(`/v1/${documents}${suffix}`, { ...init, headers });
    },
  };
  const providerFetch: typeof fetch = async (url, init = {}) => {
    if (String(url) === 'https://challenges.cloudflare.com/turnstile/v0/siteverify') {
      captchaCalls++;
      const body = new URLSearchParams(String(init.body));
      assert.equal(body.get('secret'), env.TURNSTILE_SECRET_KEY);
      assert.equal(body.get('response'), 'local-captcha-response');
      return Response.json({ success: true, hostname: 'staging.example.invalid', action: 'booking' });
    }
    assert.equal(String(url), 'https://api.resend.com/emails', 'Unexpected provider request must never reach the network');
    const call = { url: String(url), init, body: JSON.parse(String(init.body)) };
    providerCalls.push(call);
    if (options.failGuest && new Headers(init.headers).get('Idempotency-Key')?.endsWith('-guest')) {
      return Response.json({ message: 'private-provider-failure-detail' }, { status: 429 });
    }
    return Response.json({ id: 'mock-accepted-' + providerCalls.length });
  };
  const api = createApi({ firebase: () => firebase, fetch: providerFetch });
  const request = (path: string, init: RequestInit = {}) => api.fetch(new Request(env.APP_URL + path, init), env);
  const input = {
    requestId: crypto.randomUUID(), tripId: 'staging-sea-trip', date: tripDate, adults: 2, children: 0, infants: 0,
    guestName: 'Local Guest', guestEmail: 'guest@example.invalid', guestWhatsapp: '+201234567890',
    hotel: 'Local Hotel', expectedTotalEur: 80, notes: 'Private operations note', turnstileToken: 'local-captcha-response',
  };
  const submit = () => request('/api/bookings', { method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: env.APP_URL }, body: JSON.stringify(input) });
  return { request, submit, providerCalls, commits, captchaCalls: () => captchaCalls };
}

test('named database booking persists atomically, sends two emails, serves private voucher and replays without duplicate sends', async () => {
  const f = fixture();
  const response = await f.submit();
  assert.equal(response.status, 201);
  const result = await response.json();
  assert.equal(result.ok, true);
  assert.equal(result.replayed, false);
  assert.match(result.voucherToken, /^[a-f0-9]{64}$/);
  const id = result.booking.id;
  assert.equal(f.captchaCalls(), 1);
  assert.equal(f.providerCalls.length, 2);
  assert.equal(f.commits[0].length, 5, 'Booking, receipt, request mapping and two Pending logs share one commit');
  const initialLogs = f.commits[0].filter(write => write.update!.name.includes('/email_logs/'));
  assert.equal(initialLogs.length, 2);
  for (const write of initialLogs) {
    const log = decodeFirestoreFields(write.update!.fields);
    assert.equal(log.status, 'Pending');
    assert.equal(log.manualFollowUp, true);
  }
  const stored = await saved('bookings/' + id);
  assert.equal(stored.status, 'Pending');
  assert.equal(stored.grossEur, 80);
  assert.equal(stored.supplierUid, 'staging-supplier');
  assert.ok(String(stored.notes).includes('Private operations note'));
  const receipt = await saved('booking_receipts/' + id);
  assert.equal(receipt.id, id);
  assert.equal('guestEmail' in receipt, false);
  for (const audience of ['guest', 'operations']) {
    const log = await saved(`email_logs/${id}-${audience}`);
    assert.equal(log.status, 'Sent');
    assert.equal(log.manualFollowUp, false);
    assert.match(String(log.providerMessageId), /^mock-accepted-/);
    assert.equal(JSON.stringify(log).includes(result.voucherToken), false);
    assert.equal((await read(`email_logs/${id}-${audience}`, operations)).status, 200);
  }
  const guestSend = f.providerCalls.find(call => new Headers(call.init.headers).get('Idempotency-Key') === `${id}-guest`)!;
  const link = String(guestSend.body.text).match(/https:\/\/[^\s]+#voucherToken=[^\s]+/)?.[0];
  assert.ok(link);
  const privateUrl = new URL(link);
  assert.equal(privateUrl.searchParams.get('track'), id);
  assert.equal(privateUrl.searchParams.has('voucherToken'), false);
  assert.equal(new URLSearchParams(privateUrl.hash.slice(1)).get('voucherToken'), result.voucherToken);
  assert.equal((await f.request(`/api/vouchers/${id}`)).status, 403);
  assert.equal((await f.request(`/api/vouchers/${id}`, { headers: { 'X-Voucher-Token': '0'.repeat(64) } })).status, 403);
  const privateResponse = await f.request(`/api/vouchers/${id}`, { headers: { 'X-Voucher-Token': result.voucherToken } });
  assert.equal(privateResponse.status, 200);
  const { voucher } = await privateResponse.json();
  assert.equal(voucher.id, id);
  assert.equal(voucher.guestName, 'Local Guest');
  for (const key of ['notes', 'supplierUid', 'supplierName', 'guestEmail', 'guestWhatsapp', 'costEur', 'locationImageUrl']) {
    assert.equal(key in voucher, false);
  }
  const replay = await f.submit();
  assert.equal(replay.status, 200);
  const repeated = await replay.json();
  assert.equal(repeated.replayed, true);
  assert.equal(repeated.booking.id, id);
  assert.equal(repeated.voucherToken, result.voucherToken);
  assert.equal(f.providerCalls.length, 2);
  assert.equal(f.captchaCalls(), 1);
  assert.equal(f.commits.length, 2, 'Replay must perform no new writes');
});

test('failed guest Resend submission keeps booking saved and records manual follow-up while operations send succeeds', async () => {
  const f = fixture({ failGuest: true });
  const response = await f.submit();
  assert.equal(response.status, 201);
  const result = await response.json();
  const id = result.booking.id;
  assert.equal((await saved('bookings/' + id)).status, 'Pending');
  const failed = await saved(`email_logs/${id}-guest`);
  assert.equal(failed.status, 'Failed');
  assert.equal(failed.manualFollowUp, true);
  assert.equal(failed.errorCode, 'EMAIL_PROVIDER_UNAVAILABLE');
  assert.equal(JSON.stringify(failed).includes('private-provider-failure-detail'), false);
  assert.equal((await saved(`email_logs/${id}-operations`)).status, 'Sent');
  assert.equal(f.providerCalls.length, 2);
  assert.equal((await f.request(`/api/vouchers/${id}`, { headers: { 'X-Voucher-Token': result.voucherToken } })).status, 200);
});

test('email audit update failure preserves initial Pending records and successful booking for manual review', async () => {
  const f = fixture({ failAudit: true });
  const diagnostics: unknown[][] = [];
  const previous = console.error;
  console.error = (...args) => { diagnostics.push(args); };
  let response: Response;
  try { response = await f.submit(); }
  finally { console.error = previous; }
  assert.equal(response!.status, 201);
  const result = await response!.json();
  assert.equal((await saved('bookings/' + result.booking.id)).status, 'Pending');
  for (const audience of ['guest', 'operations']) {
    const log = await saved(`email_logs/${result.booking.id}-${audience}`);
    assert.equal(log.status, 'Pending');
    assert.equal(log.manualFollowUp, true);
    assert.equal((await read(`email_logs/${result.booking.id}-${audience}`, operations)).status, 200);
  }
  assert.equal(f.providerCalls.length, 2);
  assert.equal(diagnostics.length, 1);
  assert.deepEqual(JSON.parse(String(diagnostics[0][0])), { event: 'wasla_email_status_pending', code: 'EMAIL_AUDIT_UPDATE_FAILED' });
});

for (const client of [
  { label: 'anonymous visitor', token: undefined },
  { label: 'signed-in guest', token: guest },
  { label: 'owner browser', token: owner },
  { label: 'operations browser', token: operations },
]) {
  for (const action of ['create', 'update', 'delete']) {
    test(`${client.label} cannot ${action} email_logs in the named database`, async () => {
      const id = action === 'create' ? `rules-new-${client.label.replace(/ /g, '-')}` : 'rules-existing';
      const fixture = pendingEmailLogs('WT23456789', { guestEmail: 'guest@example.invalid' }, env)[0];
      const writes = action === 'delete' ? [{ delete: `${documents}/email_logs/${id}` }]
        : [update(`email_logs/${id}`, { ...fixture, id, createdAt: stamp })];
      const response = await commit(writes, client.token);
      assert.equal(response.status, 403);
      if (action === 'create') assert.equal((await read(`email_logs/${id}`, 'owner')).status, 404);
      else assert.equal((await saved('email_logs/rules-existing')).status, 'Pending');
    });
  }
}

test('owner and operations can read and list audit logs while guests cannot read them', async () => {
  for (const token of [owner, operations]) {
    assert.equal((await read('email_logs/rules-existing', token)).status, 200);
    const listed = await localFetch(`/v1/${documents}/email_logs?pageSize=100`, { headers: { Authorization: `Bearer ${token}` } });
    assert.equal(listed.status, 200);
    assert.ok((await listed.json()).documents.length > 0);
  }
  for (const token of [undefined, guest]) {
    assert.equal((await read('email_logs/rules-existing', token)).status, 403);
  }
});
