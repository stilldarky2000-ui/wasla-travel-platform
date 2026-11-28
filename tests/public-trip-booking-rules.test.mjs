import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// Run only against the dedicated local emulator, never a production project.
// firebase emulators:exec --only firestore --project demo-wasla-public-trips \
//   --config firebase.public-trips-test.json "node --test tests/public-trip-booking-rules.test.mjs"
const host = process.env.FIRESTORE_EMULATOR_HOST;
if (host !== '127.0.0.1:8092') {
  throw new Error('Use the dedicated local Firestore emulator at 127.0.0.1:8092.');
}
const project = 'demo-wasla-public-trips';
const origin = `http://${host}`;
const database = `projects/${project}/databases/(default)`;
const documents = `${database}/documents`;
const stamp = new Date('2026-11-28T00:00:00.000Z');

function fields(record) {
  return Object.fromEntries(Object.entries(record).map(([key, value]) => [key,
    value instanceof Date ? { timestampValue: value.toISOString() }
      : typeof value === 'number' ? { integerValue: String(value) }
        : typeof value === 'boolean' ? { booleanValue: value }
          : { stringValue: value },
  ]));
}

const update = (path, record) => ({ update: { name: `${documents}/${path}`, fields: fields(record) } });

async function commit(writes, token) {
  const response = await fetch(`${origin}/v1/${documents}:commit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ writes }),
  });
  return { status: response.status, text: await response.text() };
}

function expectStatus(result, expected) {
  assert.equal(result.status, expected, result.text);
}

function userToken(uid, email) {
  const encoded = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  return `${encoded({ alg: 'none', typ: 'JWT' })}.${encoded({
    iss: `https://securetoken.google.com/${project}`, aud: project,
    sub: uid, user_id: uid, email, email_verified: true,
    iat: now, exp: now + 3600, auth_time: now,
    firebase: { sign_in_provider: 'custom', identities: {} },
  })}.`;
}

function booking(id, tripId, category = 'sea', status = 'Pending') {
  return {
    id, tripId, tripTitle: 'Emulator test trip', category, destination: 'Hurghada',
    date: '2026-12-10', pickupTime: '08:00', guestName: 'Test Guest', guestCountry: 'Test',
    guestContact: 'test@example.invalid', guestLang: 'en', hotel: 'Test Hotel',
    adults: 1, children: 0, grossEur: 40, supplierName: 'Test Supplier',
    assignedDriverOrGuide: '', paymentStatus: 'Awaiting link', status, notes: '',
    createdAt: stamp, updatedAt: stamp,
  };
}

function receipt(id, tripId, status = 'Pending') {
  return {
    id, tripId, tripDate: '2026-12-10', tripEndAt: new Date('2026-12-10T18:00:00.000Z'),
    status, createdAt: stamp, updatedAt: stamp,
  };
}

const pair = (id, tripId, category = 'sea', status = 'Pending') => [
  update(`bookings/${id}`, booking(id, tripId, category, status)),
  update(`booking_receipts/${id}`, receipt(id, tripId, status)),
];

test.before(async () => {
  const rules = await readFile(new URL('../firestore.rules', import.meta.url), 'utf8');
  const uploaded = await fetch(`${origin}/emulator/v1/projects/${project}:securityRules`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rules: { files: [{ name: 'firestore.rules', content: rules }] } }),
  });
  assert.equal(uploaded.status, 200, await uploaded.text());
  const cleared = await fetch(`${origin}/emulator/v1/${database}/documents`, { method: 'DELETE' });
  assert.equal(cleared.status, 200, await cleared.text());
  expectStatus(await commit([
    ...['Approved', 'Pending', 'Paused', 'Rejected'].map((approvalStatus) =>
      update(`trips/${approvalStatus.toLowerCase()}`, { id: approvalStatus.toLowerCase(), approvalStatus })),
    update('trips/missing-status', { id: 'missing-status' }),
    update('staff_roles/operator-test', { uid: 'operator-test', role: 'operations', status: 'Active' }),
    update('staff_roles/supplier-test', { uid: 'supplier-test', role: 'supplier', status: 'Active' }),
  ], 'owner'), 200);
});

test('a visitor can atomically request an approved trip or a custom itinerary', async () => {
  expectStatus(await commit(pair('WT-PUBLIC-APPROVED', 'approved')), 200);
  expectStatus(await commit(pair('WT-PUBLIC-CUSTOM', 'custom-itinerary', 'custom')), 200);
  expectStatus(await commit(pair('WT-CUSTOM-WRONG-CATEGORY', 'custom-itinerary', 'sea')), 403);
});

for (const tripId of ['pending', 'paused', 'rejected', 'missing-status', 'absent']) {
  test(`public intake rejects ${tripId} trips in both the booking and receipt rules`, async () => {
    expectStatus(await commit(pair(`WT-PAIR-${tripId}`, tripId)), 403);

    // Isolate each rule so a denial by its atomic partner cannot mask a bypass.
    const bookingId = `WT-BOOKING-${tripId}`;
    expectStatus(await commit([update(`booking_receipts/${bookingId}`, receipt(bookingId, tripId))], 'owner'), 200);
    expectStatus(await commit([update(`bookings/${bookingId}`, booking(bookingId, tripId))]), 403);
    const receiptId = `WT-RECEIPT-${tripId}`;
    expectStatus(await commit([update(`bookings/${receiptId}`, booking(receiptId, tripId))], 'owner'), 200);
    expectStatus(await commit([update(`booking_receipts/${receiptId}`, receipt(receiptId, tripId))]), 403);
  });
}

test('pausing or deleting an approved trip blocks new requests immediately', async () => {
  expectStatus(await commit([update('trips/changed', { id: 'changed', approvalStatus: 'Approved' })], 'owner'), 200);
  expectStatus(await commit(pair('WT-BEFORE-PAUSE', 'changed')), 200);
  expectStatus(await commit([update('trips/changed', { id: 'changed', approvalStatus: 'Paused' })], 'owner'), 200);
  expectStatus(await commit(pair('WT-AFTER-PAUSE', 'changed')), 403);
  expectStatus(await commit([{ delete: `${documents}/trips/changed` }], 'owner'), 200);
  expectStatus(await commit(pair('WT-AFTER-DELETE', 'changed')), 403);
});

test('supplier sign-in does not bypass the public approval boundary', async () => {
  const supplier = userToken('supplier-test', 'supplier@example.invalid');
  expectStatus(await commit(pair('WT-SUPPLIER-APPROVED', 'approved'), supplier), 200);
  expectStatus(await commit(pair('WT-SUPPLIER-PAUSED', 'paused'), supplier), 403);
});

test('authorized staff can create and service bookings for unpublished or removed trips', async () => {
  const owner = userToken('owner-test', 'stilldarky2000@gmail.com');
  const operations = userToken('operator-test', 'operator@example.invalid');
  expectStatus(await commit(pair('WT-OWNER-PAUSED', 'paused'), owner), 200);
  expectStatus(await commit(pair('WT-OPS-PAUSED', 'paused'), operations), 200);
  expectStatus(await commit(pair('WT-OPS-REMOVED', 'removed-trip'), operations), 200);
  expectStatus(await commit(pair('WT-OPS-REMOVED', 'removed-trip', 'sea', 'Cancelled'), operations), 200);
});
