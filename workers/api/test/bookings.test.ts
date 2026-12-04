import test from 'node:test';
import assert from 'node:assert/strict';
import { createBookingService, BookingError, type BookingEnv } from '../src/bookings.ts';
import { childUnitPrice, quoteBooking, transferFee } from '../src/pricing.ts';
import { decodeFirestoreFields } from '../src/firebase.ts';

const time = Date.parse('2026-12-03T22:30:00Z'); // Already December 4 in Cairo.
const trip = () => ({ id: 'sea-trip', name: { en: 'Island excursion' }, category: 'sea', destination: 'Hurghada', price: 40, supplierName: 'Marine Partner', supplierUid: 'supplier-one', approvalStatus: 'Approved', departureTimes: ['09:00 AM', '02:00 PM'], maxGuests: 8 });
const input = (patch: Record<string, unknown> = {}) => ({ requestId: 'a1234567-1234-4123-8123-123456789abc', tripId: 'sea-trip', date: '2026-12-10', adults: 2, children: 1, infants: 1, guestName: 'Guest Name', guestEmail: 'guest@example.invalid', guestWhatsapp: '+201234567890', hotel: 'Test Hotel', expectedTotalEur: 100, ...patch });
const env: BookingEnv = { APP_URL: 'https://staging.example.invalid', FIREBASE_PROJECT_ID: 'demo-booking', FIRESTORE_DATABASE_ID: 'named-db', VOUCHER_LINK_SECRET: 'local-test-only'.repeat(4), TURNSTILE_SECRET_KEY: 'mock-turnstile-secret' };

function setup(patch: Record<string, unknown> = {}) {
  const docs = new Map<string, Record<string, unknown>>([
    ['trips/sea-trip', { ...trip(), ...patch }],
    ['staff_roles/supplier-one', { status: 'Active', role: 'supplier' }],
    ['suppliers/supplier-one', { status: 'Active', linkedUid: 'supplier-one' }],
  ]);
  const reads: string[] = [], commits: any[] = [], captchaCalls: RequestInit[] = [];
  let sequence = 0, captcha: Record<string, unknown> = { success: true, hostname: 'staging.example.invalid', action: 'booking' };
  let networkFailure = false, commitFailure = 0, loseCommitResponse = false;
  const firebase = {
    async getDocument(path: string) { reads.push(path); return structuredClone(docs.get(path) || null); },
    async firestoreRequest(suffix: string, init?: RequestInit) {
      const body = JSON.parse(String(init?.body));
      if (suffix === ':runQuery') {
        const filter = body.structuredQuery.where.fieldFilter;
        return Response.json([...docs].filter(([path, data]) => path.startsWith('suppliers/') && data[filter.field.fieldPath] === filter.value.stringValue).map(([path, data]) => ({ document: { name: path, fields: Object.fromEntries(Object.entries(data).map(([key, value]) => [key, { stringValue: value }])) } })));
      }
      assert.equal(suffix, ':commit');
      if (commitFailure) return Response.json({}, { status: commitFailure });
      const writes = body.writes;
      const path = (write: any) => write.update.name.split('/documents/')[1];
      if (writes.some((write: any) => docs.has(path(write)))) return Response.json({}, { status: 409 });
      for (const write of writes) {
        assert.deepEqual(write.currentDocument, { exists: false });
        const data = decodeFirestoreFields(write.update.fields);
        for (const transform of write.updateTransforms) {
          assert.equal(transform.setToServerValue, 'REQUEST_TIME');
          data[transform.fieldPath] = new Date(time).toISOString();
        }
        docs.set(path(write), data);
      }
      commits.push(writes);
      if (loseCommitResponse) { loseCommitResponse = false; throw new Error('private-network-detail'); }
      return Response.json({ writeResults: writes.map(() => ({ updateTime: new Date(time).toISOString() })) });
    },
  };
  const localEnv = { ...env };
  const service = createBookingService(localEnv, firebase, { now: () => time, newBookingId: () => 'WT2345678' + '9ABCDEFGH'[sequence++], fetch: (async (_url, init) => {
    captchaCalls.push(init!); if (networkFailure) throw new Error('private-provider-detail'); return Response.json(captcha);
  }) as typeof fetch });
  return { service, docs, reads, commits, captchaCalls, env: localEnv,
    captcha: (value: Record<string, unknown>) => { captcha = value; },
    failCaptcha: () => { networkFailure = true; }, failCommit: (status: number) => { commitFailure = status; },
    loseCommitResponse: () => { loseCommitResponse = true; } };
}
const rejected = (promise: Promise<unknown>, status: number, code: string) => assert.rejects(promise, error => error instanceof BookingError && error.status === status && error.code === code);

test('creates five documents including two Pending email logs atomically with authoritative fields and server timestamps', async () => {
  const f = setup();
  const result = await f.service.submit(input(), { staff: true });
  assert.equal(result.replayed, false);
  assert.equal(result.booking.status, 'Pending'); assert.equal(result.booking.paymentStatus, 'Awaiting link');
  assert.equal(result.booking.tripTitle, 'Island excursion'); assert.equal(result.booking.grossEur, 100);
  assert.equal(result.booking.supplierName, 'Marine Partner');
  assert.equal(result.booking.guestEmail, 'guest@example.invalid');
  assert.equal(result.booking.guestWhatsapp, '+201234567890');
  assert.equal(result.booking.guideLanguage, 'English');
  assert.equal('supplierUid' in result.booking, false); assert.equal(result.booking.pickupTime, 'TBD');
  assert.match(result.voucherToken, /^[a-f0-9]{64}$/);
  assert.equal(f.commits.length, 1); assert.equal(f.commits[0].length, 5);
  const saved = f.docs.get('bookings/' + result.booking.id)!;
  assert.equal(saved.supplierUid, 'supplier-one');
  assert.equal(saved.createdAt, new Date(time).toISOString());
  assert.equal('createdAtMs' in saved, false); assert.equal('turnstileToken' in saved, false);
  assert.equal(f.docs.get('booking_receipts/' + result.booking.id)?.tripEndAt, '2026-12-10T23:59:59.000Z');
  assert.equal(f.captchaCalls.length, 0);
});

test('strict schema rejects prices/status/IDs/private images before any Firebase access', async () => {
  for (const patch of [{ grossEur: 0 }, { status: 'Confirmed' }, { id: 'WTATTACK' }, { supplierUid: 'attacker' }, { locationImageUrl: 'data:image/test' }, { passportPhoto: 'private' }]) {
    const f = setup(); await rejected(f.service.submit(input(patch), { staff: true }), 400, 'INVALID_BOOKING');
    assert.equal(f.reads.length, 0); assert.equal(f.commits.length, 0);
  }
});

test('guest counts, email, phone, input lengths and expected price are bounded', async () => {
  const cases: [Record<string, unknown>, string][] = [
    [{ adults: 0 }, 'INVALID_BOOKING'], [{ adults: 1.5 }, 'INVALID_BOOKING'], [{ children: -1 }, 'INVALID_BOOKING'], [{ infants: 51 }, 'INVALID_BOOKING'],
    [{ guestEmail: 'not-email' }, 'INVALID_BOOKING'], [{ guestWhatsapp: 'abc' }, 'INVALID_BOOKING'], [{ hotel: 'a'.repeat(201) }, 'INVALID_BOOKING'],
    [{ expectedTotalEur: NaN }, 'INVALID_BOOKING'], [{ expectedTotalEur: 100.001 }, 'INVALID_BOOKING'], [{ transferZoneId: 'free-magic-zone' }, 'INVALID_BOOKING'],
  ];
  for (const [patch, code] of cases) { const f = setup(); await rejected(f.service.submit(input(patch), { staff: true }), 400, code); assert.equal(f.reads.length, 0); }
});

test('dates use Cairo today, reject rollover dates and enforce a 365-day horizon', async () => {
  for (const date of ['2026-12-03', '2026-02-30', '2027-12-05', 'tomorrow']) {
    const f = setup(); await rejected(f.service.submit(input({ date }), { staff: true }), 400, 'INVALID_BOOKING'); assert.equal(f.reads.length, 0);
  }
  assert.equal((await setup().service.submit(input({ date: '2026-12-04' }), { staff: true })).ok, true);
});

test('wrong expected price never commits; option, child and transfer prices come from the stored trip', async () => {
  const f = setup({ options: [{ id: 'premium', title: { en: 'Premium' }, price: 60 }], childPriceEur: 15 });
  await rejected(f.service.submit(input(), { staff: true }), 409, 'PRICE_CHANGED'); assert.equal(f.commits.length, 0);
  const result = await f.service.submit(input({ optionId: 'premium', transferZoneId: 'el-gouna', expectedTotalEur: 165 }), { staff: true });
  assert.equal(result.booking.grossEur, 165); assert.equal(result.booking.tripTitle, 'Island excursion — Premium');
  assert.match(String(f.docs.get('bookings/' + result.booking.id)!.notes), /EL-GOUNA/);
});

test('child-price precedence and legacy fallbacks mirror storefront behavior', () => {
  assert.equal(childUnitPrice(41, { childPriceEur: 10.6, childDiscountPercent: 90 }), 11);
  assert.equal(childUnitPrice(41, { childDiscountPercent: 25 }), 31);
  assert.equal(childUnitPrice(40, { kidsDiscount: { en: 'Kids 75% off' } }), 10);
  assert.equal(childUnitPrice(40, { kidsDiscount: { en: 'Children €12' } }), 12);
  assert.equal(childUnitPrice(41, {}), 21);
  assert.equal(childUnitPrice(40, { childPriceEur: 99 }), 40);
});

test('group prices are charged once; infants do not pay transfer fees but count for capacity', () => {
  const group = { ...trip(), pricingMode: 'per-group', price: 100, maxGuests: 4 };
  const selection = { date: '2026-12-10', transferZoneId: 'el-gouna', adults: 2, children: 1, infants: 1 };
  assert.equal(quoteBooking(group, selection).totalEur, 130);
  assert.throws(() => quoteBooking(group, { ...selection, infants: 2 }), error => error instanceof BookingError && error.code === 'CAPACITY_EXCEEDED');
});

test('directional and free-zone transfer fees remain authoritative', () => {
  assert.equal(transferFee('el-gouna', { destination: 'Cairo' }), 0);
  assert.equal(transferFee('makadi', { destination: 'Cairo' }), 10);
  assert.equal(transferFee('kalawy', { destination: 'Luxor' }), 15);
  assert.equal(transferFee('makadi', { destination: 'Luxor' }), 0);
  assert.equal(transferFee('el-gouna', { destination: 'Hurghada', freeTransferZones: ['el-gouna'] }), 0);
  assert.equal(transferFee('el-gouna', { destination: 'Marsa Alam' }), 0);
  assert.equal(transferFee('safaga', { destination: 'Hurghada', outerTransferEnabled: false }), 0);
});

test('unapproved trips, operating dates, seasonal availability, slots and capacity reject without writes', async () => {
  const cases: [Record<string, unknown>, Record<string, unknown>, string][] = [
    [{ approvalStatus: 'Paused' }, {}, 'TRIP_UNAVAILABLE'], [{ operatingDays: [0] }, {}, 'DATE_UNAVAILABLE'],
    [{ availableFrom: '2026-12-11' }, {}, 'DATE_UNAVAILABLE'], [{ availableTo: '2026-12-09' }, {}, 'DATE_UNAVAILABLE'],
    [{}, { departureTime: 'midnight' }, 'DEPARTURE_UNAVAILABLE'], [{ maxGuests: 3 }, {}, 'CAPACITY_EXCEEDED'], [{}, { optionId: 'fake' }, 'OPTION_UNAVAILABLE'],
  ];
  for (const [tripPatch, patch, code] of cases) { const f = setup(tripPatch); await rejected(f.service.submit(input(patch), { staff: true }), 409, code); assert.equal(f.commits.length, 0); }
});

test('paused linked staff or legacy supplier directory entries stop booking', async () => {
  const f = setup(); f.docs.set('staff_roles/supplier-one', { status: 'Paused' });
  await rejected(f.service.submit(input(), { staff: true }), 409, 'SUPPLIER_UNAVAILABLE'); assert.equal(f.commits.length, 0);
  const legacy = setup({ supplierUid: undefined }); legacy.docs.set('suppliers/legacy', { name: 'Marine Partner', status: 'Paused' });
  await rejected(legacy.service.submit(input(), { staff: true }), 409, 'SUPPLIER_UNAVAILABLE'); assert.equal(legacy.commits.length, 0);
});

test('only one active supplier profile with a matching staff role may accept bookings', async () => {
  for (const patch of [
    { role: 'operations', status: 'Active' },
    { role: 'supplier', status: 'Pending' },
  ]) {
    const f = setup(); f.docs.set('staff_roles/supplier-one', patch);
    await rejected(f.service.submit(input(), { staff: true }), 409, 'SUPPLIER_UNAVAILABLE');
    assert.equal(f.commits.length, 0);
  }
  const missingRole = setup(); missingRole.docs.delete('staff_roles/supplier-one');
  await rejected(missingRole.service.submit(input(), { staff: true }), 409, 'SUPPLIER_UNAVAILABLE');
  const pendingProfile = setup(); pendingProfile.docs.set('suppliers/supplier-one', { status: 'Pending', linkedUid: 'supplier-one' });
  await rejected(pendingProfile.service.submit(input(), { staff: true }), 409, 'SUPPLIER_UNAVAILABLE');
  const missingProfile = setup(); missingProfile.docs.delete('suppliers/supplier-one');
  await rejected(missingProfile.service.submit(input(), { staff: true }), 409, 'SUPPLIER_UNAVAILABLE');
  const duplicateProfile = setup(); duplicateProfile.docs.set('suppliers/duplicate', { status: 'Active', linkedUid: 'supplier-one' });
  await rejected(duplicateProfile.service.submit(input(), { staff: true }), 409, 'SUPPLIER_UNAVAILABLE');
});

test('public booking requires successful Turnstile hostname and action checks', async () => {
  const f = setup();
  await rejected(f.service.submit(input()), 400, 'CAPTCHA_REQUIRED');
  for (const result of [{ success: false }, { success: true, hostname: 'attacker.invalid', action: 'booking' }, { success: true, hostname: 'staging.example.invalid', action: 'other' }]) {
    f.captcha(result); await rejected(f.service.submit(input({ turnstileToken: 'challenge-token' })), 403, 'CAPTCHA_FAILED');
  }
  assert.equal(f.commits.length, 0);
  f.captcha({ success: true, hostname: 'staging.example.invalid', action: 'booking' });
  assert.equal((await f.service.submit(input({ turnstileToken: 'challenge-token' }), { remoteIp: '192.0.2.1' })).ok, true);
  const form = new URLSearchParams(String(f.captchaCalls.at(-1)!.body));
  assert.equal(form.get('remoteip'), '192.0.2.1'); assert.ok(f.captchaCalls.at(-1)!.signal);
});

test('Turnstile outages and missing configuration fail closed, without writes or leaked details', async () => {
  const f = setup(); f.failCaptcha();
  await rejected(f.service.submit(input({ turnstileToken: 'challenge-token' })), 503, 'CAPTCHA_UNAVAILABLE'); assert.equal(f.commits.length, 0);
  f.env.TURNSTILE_SECRET_KEY = '';
  await rejected(f.service.submit(input()), 503, 'CAPTCHA_UNAVAILABLE'); assert.equal(f.commits.length, 0);
});

test('same request replays the saved booking/token even with a new single-use challenge token', async () => {
  const f = setup();
  const first = await f.service.submit(input({ turnstileToken: 'first-challenge' }));
  f.docs.get('bookings/' + first.booking.id)!.supplierNotes = 'PRIVATE STAFF DATA';
  const second = await f.service.submit(input({ turnstileToken: 'fresh-challenge' }));
  assert.equal(second.replayed, true); assert.equal(first.booking.id, second.booking.id); assert.equal(first.voucherToken, second.voucherToken);
  assert.equal('supplierNotes' in second.booking, false); assert.equal(f.commits.length, 1); assert.equal(f.captchaCalls.length, 1);
  await rejected(f.service.submit(input({ guestName: 'Different guest' })), 409, 'REQUEST_CONFLICT');
});

test('concurrent submissions with one requestId commit one booking and replay the winner', async () => {
  const f = setup();
  const results = await Promise.all(Array.from({ length: 5 }, () => f.service.submit(input(), { staff: true })));
  assert.equal(new Set(results.map(value => value.booking.id)).size, 1);
  assert.equal(new Set(results.map(value => value.voucherToken)).size, 1);
  assert.equal(results.filter(value => !value.replayed).length, 1); assert.equal(f.commits.length, 1);
  assert.equal([...f.docs.keys()].filter(path => path.startsWith('bookings/')).length, 1);
});

test('storage errors remain generic and never pretend a booking was saved', async () => {
  const f = setup(); f.failCommit(500);
  await rejected(f.service.submit(input(), { staff: true }), 503, 'BOOKING_STORAGE_UNAVAILABLE'); assert.equal(f.commits.length, 0);
});

test('a lost successful commit response recovers through its idempotency mapping', async () => {
  const f = setup(); f.loseCommitResponse();
  const result = await f.service.submit(input(), { staff: true });
  assert.equal(result.ok, true); assert.equal(result.replayed, true); assert.equal(f.commits.length, 1);
  assert.equal((await f.service.submit(input(), { staff: true })).booking.id, result.booking.id);
  assert.equal(f.commits.length, 1);
});

test('a random reference collision does not overwrite an existing booking', async () => {
  const f = setup(); f.docs.set('bookings/WT23456789', { id: 'WT23456789', notes: 'Existing booking' });
  const result = await f.service.submit(input(), { staff: true });
  assert.notEqual(result.booking.id, 'WT23456789'); assert.equal(f.commits.length, 1);
  assert.equal(f.docs.get('bookings/WT23456789')!.notes, 'Existing booking');
});

test('different concurrent payloads cannot reuse one idempotency request', async () => {
  const f = setup();
  const results = await Promise.allSettled([f.service.submit(input(), { staff: true }), f.service.submit(input({ guestName: 'Another guest' }), { staff: true })]);
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  const rejected = results.find(result => result.status === 'rejected') as PromiseRejectedResult;
  assert.equal(rejected.reason instanceof BookingError, true); assert.equal(rejected.reason.code, 'REQUEST_CONFLICT');
  assert.equal(f.commits.length, 1);
});

test('cent-based prices do not fail because of floating-point representation', async () => {
  const f = setup({ price: 19.99 });
  assert.equal((await f.service.submit(input({ children: 0, expectedTotalEur: 39.98 }), { staff: true })).booking.grossEur, 39.98);
});

test('transfer bookings accept valid flight clock time when no catalog slots exist', async () => {
  const f = setup({ category: 'transfers', departureTimes: [] });
  await rejected(f.service.submit(input({ departureTime: '24:75' }), { staff: true }), 409, 'DEPARTURE_UNAVAILABLE');
  const result = await f.service.submit(input({ departureTime: '23:45' }), { staff: true });
  assert.equal(result.booking.tripStartTime, '23:45'); assert.equal(f.commits.length, 1);
});
