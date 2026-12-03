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

function field(value) {
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(field) } };
  if (typeof value === 'number') return Number.isInteger(value)
    ? { integerValue: String(value) } : { doubleValue: value };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'string') return { stringValue: value };
  if (value && typeof value === 'object') return { mapValue: { fields: fields(value) } };
  throw new TypeError('Unsupported emulator fixture field.');
}

const fields = (record) => Object.fromEntries(Object.entries(record).map(([key, value]) => [key, field(value)]));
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

async function readDocument(path, token) {
  const response = await fetch(`${origin}/v1/${documents}/${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  return { status: response.status, text: await response.text() };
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

function trip(id, approvalStatus) {
  const record = {
    id, name: { en: 'Emulator trip', ar: 'Emulator trip', de: 'Emulator trip' },
    category: 'sea', destination: 'Hurghada', images: [], rating: 0, reviewCount: 0,
    duration: { en: 'Full day' }, price: 40,
    shortDescription: { en: 'A complete trip fixture for local rules tests.' },
    highlights: ['Boat trip'], included: ['Hotel pickup'], pickup: { en: 'Hotel pickup' },
    supplierName: 'Test Supplier', supplierUid: 'supplier-test',
    familyFriendly: true, womenFriendly: true, featured: false,
    createdAt: stamp, updatedAt: stamp,
  };
  // Only this intentionally malformed legacy catalog record omits a required field.
  if (approvalStatus !== undefined) record.approvalStatus = approvalStatus;
  return record;
}

function staffRole(uid, role, email) {
  return {
    uid, email, displayName: 'Emulator staff', role,
    status: 'Active', createdAt: stamp, updatedAt: stamp,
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
      update(`trips/${approvalStatus.toLowerCase()}`, trip(approvalStatus.toLowerCase(), approvalStatus))),
    update('trips/missing-status', trip('missing-status')),
    update('staff_roles/operator-test', staffRole('operator-test', 'operations', 'operator@example.invalid')),
    update('staff_roles/supplier-test', staffRole('supplier-test', 'supplier', 'supplier@example.invalid')),
  ], 'owner'), 200);
});

const owner = userToken('owner-test', 'stilldarky2000@gmail.com');
const operations = userToken('operator-test', 'operator@example.invalid');
const clients = [
  { name: 'visitor', token: undefined },
  { name: 'owner', token: owner },
  { name: 'operations', token: operations },
  { name: 'supplier', token: userToken('supplier-test', 'supplier@example.invalid') },
  { name: 'signed-in customer', key: 'customer', token: userToken('customer-test', 'customer@example.invalid') },
];
const scenarios = [
  { name: 'approved', tripId: 'approved', category: 'sea' },
  { name: 'custom', tripId: 'custom-itinerary', category: 'custom' },
  ...['pending', 'paused', 'rejected', 'missing-status', 'absent'].map((tripId) => ({
    name: tripId, tripId, category: 'sea',
  })),
];

for (const scenario of scenarios) {
  for (const client of clients) {
    test(`${client.name} cannot directly create ${scenario.name} bookings or receipts`, async () => {
      const prefix = `WT-DENY-${client.key || client.name}-${scenario.name}`;
      const { tripId, category } = scenario;
      const pairId = `${prefix}-PAIR`;
      expectStatus(await commit(pair(pairId, tripId, category), client.token), 403);
      expectStatus(await readDocument(`bookings/${pairId}`, 'owner'), 404);
      expectStatus(await readDocument(`booking_receipts/${pairId}`, 'owner'), 404);

      // Pre-create the atomic partner through the emulator Admin path. Each
      // independent create must still fail, including Approved/custom and staff.
      const bookingId = `${prefix}-BOOKING`;
      expectStatus(await commit([
        update(`booking_receipts/${bookingId}`, receipt(bookingId, tripId)),
      ], 'owner'), 200);
      expectStatus(await commit([
        update(`bookings/${bookingId}`, booking(bookingId, tripId, category)),
      ], client.token), 403);
      expectStatus(await readDocument(`bookings/${bookingId}`, 'owner'), 404);

      const receiptId = `${prefix}-RECEIPT`;
      expectStatus(await commit([
        update(`bookings/${receiptId}`, booking(receiptId, tripId, category)),
      ], 'owner'), 200);
      expectStatus(await commit([
        update(`booking_receipts/${receiptId}`, receipt(receiptId, tripId)),
      ], client.token), 403);
      expectStatus(await readDocument(`booking_receipts/${receiptId}`, 'owner'), 404);
    });
  }
}

for (const scenario of scenarios.slice(0, 2)) {
  test(`emulator Admin can atomically create a valid ${scenario.name} pair that operations can service`, async () => {
    const id = `WT-ADMIN-${scenario.name}`;
    const { tripId, category } = scenario;
    // 'owner' is the local emulator's Admin bypass, not the owner's Firebase JWT.
    expectStatus(await commit(pair(id, tripId, category), 'owner'), 200);
    expectStatus(await readDocument(`bookings/${id}`, operations), 200);
    expectStatus(await readDocument(`booking_receipts/${id}`, operations), 200);

    // A successful non-Admin update validates both complete fixtures against the
    // real schema rules, preventing malformed data from explaining the denials.
    expectStatus(await commit(pair(id, tripId, category, 'Confirmed'), operations), 200);
    for (const collection of ['bookings', 'booking_receipts']) {
      const saved = await readDocument(`${collection}/${id}`, operations);
      expectStatus(saved, 200);
      assert.equal(JSON.parse(saved.text).fields.status.stringValue, 'Confirmed');
    }
  });
}

for (const staff of [{ name: 'owner', token: owner }, { name: 'operations', token: operations }]) {
  for (const tripId of ['paused', 'removed-trip']) {
    test(`${staff.name} can read and update an existing ${tripId} pair without regaining create access`, async () => {
      const id = `WT-SERVICE-${staff.name}-${tripId}`;
      expectStatus(await commit(pair(id, tripId), 'owner'), 200);
      expectStatus(await readDocument(`bookings/${id}`, staff.token), 200);
      expectStatus(await readDocument(`booking_receipts/${id}`, staff.token), 200);
      expectStatus(await commit(pair(id, tripId, 'sea', 'Cancelled'), staff.token), 200);
      for (const collection of ['bookings', 'booking_receipts']) {
        const saved = await readDocument(`${collection}/${id}`, staff.token);
        expectStatus(saved, 200);
        assert.equal(JSON.parse(saved.text).fields.status.stringValue, 'Cancelled');
      }
      expectStatus(await commit(pair(`${id}-NEW`, tripId), staff.token), 403);
    });
  }
}

test('trip approval changes never reopen direct browser booking intake', async () => {
  expectStatus(await commit([update('trips/changed', trip('changed', 'Approved'))], 'owner'), 200);
  expectStatus(await commit(pair('WT-BEFORE-PAUSE', 'changed')), 403);
  expectStatus(await commit([update('trips/changed', trip('changed', 'Paused'))], 'owner'), 200);
  expectStatus(await commit(pair('WT-AFTER-PAUSE', 'changed')), 403);
  expectStatus(await commit([{ delete: `${documents}/trips/changed` }], 'owner'), 200);
  expectStatus(await commit(pair('WT-AFTER-DELETE', 'changed')), 403);
});

test('an incorrectly categorized custom request cannot bypass API-only creation', async () => {
  expectStatus(await commit(pair('WT-CUSTOM-WRONG-CATEGORY', 'custom-itinerary', 'sea')), 403);
});
