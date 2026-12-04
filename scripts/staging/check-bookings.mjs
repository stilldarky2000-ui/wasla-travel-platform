import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const origin = 'https://staging.waslatravel.com';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const here = path.join(root, 'work/staging-recovery/bookings-audit');
const seedFile = path.join(here, '../seed-fix/prepared-data.json');
const decode = value => {
  if ('stringValue' in value) return value.stringValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return Number(value.doubleValue);
  if ('booleanValue' in value) return value.booleanValue;
  if ('arrayValue' in value) return (value.arrayValue.values || []).map(decode);
  if ('mapValue' in value) return Object.fromEntries(Object.entries(value.mapValue.fields || {}).map(([key, item]) => [key, decode(item)]));
  if ('nullValue' in value) return null;
  if ('timestampValue' in value) return value.timestampValue;
  throw Error('Unsupported seed field');
};
async function payload() {
  const seed = JSON.parse(await readFile(seedFile, 'utf8'));
  assert.equal(seed.project, 'wasla-staging');
  assert.equal(seed.database, '(default)');
  const document = seed.documents.find(doc => doc.name.endsWith('/trips/orange-bay-small-group'));
  assert.ok(document, 'Orange Bay starter trip is present');
  const trip = Object.fromEntries(Object.entries(document.fields).map(([key, item]) => [key, decode(item)]));
  assert.equal(trip.approvalStatus, 'Approved');
  const date = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  assert.ok(!trip.availableFrom || date >= trip.availableFrom);
  assert.ok(!trip.availableTo || date <= trip.availableTo);
  assert.ok(!trip.operatingDays?.length || trip.operatingDays.includes(new Date(date + 'T12:00:00Z').getUTCDay()));
  const option = trip.options?.[0];
  const price = option ? option.price : trip.price;
  assert.ok(Number.isFinite(price) && price > 0);
  return {
    requestId: crypto.randomUUID(), tripId: trip.id, date,
    ...(option ? { optionId: option.id } : {}),
    transferZoneId: 'hurghada',
    ...(trip.departureTimes?.length ? { departureTime: trip.departureTimes[0] } : {}),
    adults: 1, children: 0, infants: 0,
    guestName: 'STAGING QA - DO NOT FULFILL', guestEmail: 'staging-qa@example.invalid',
    guestWhatsapp: '+000000000', guestCountry: 'Staging QA', guestLang: 'en', guideLanguage: 'English',
    hotel: 'STAGING QA - NO PICKUP', roomNumber: '',
    notes: 'Synthetic staging verification only. No traveler, payment or pickup required.',
    expectedTotalEur: price,
  };
}
async function call(route, { method = 'GET', body, token } = {}) {
  const response = await fetch(origin + route, {
    method, redirect: 'error', signal: AbortSignal.timeout(20000),
    headers: { ...(body ? { 'Content-Type': 'application/json', Origin: origin } : {}), ...(token ? { 'X-Voucher-Token': token } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  assert.ok(response.headers.get('Content-Type')?.includes('application/json'), 'API returns JSON');
  const data = await response.json();
  return { status: response.status, data };
}
const checks = [];
async function record(name, check) {
  const result = await check();
  checks.push({ name, ...result });
  console.log(JSON.stringify({ name, ...result }));
}
const mode = process.argv[2] || 'prepare';
try {
  const input = await payload();
  await mkdir(here, { recursive: true });
  if (mode === 'prepare') {
    await writeFile(path.join(here, 'synthetic-booking-input.json'), JSON.stringify(input, null, 2) + '\n');
    console.log(JSON.stringify({ prepared: true, tripId: input.tripId, date: input.date, expectedTotalEur: input.expectedTotalEur, submitted: false,
      notice: 'Submitting creates a Pending booking, receipt, mapping and two email logs. Configured Resend also sends guest/operations notifications.' }));
  } else if (mode === 'safe') {
    await record('public-config', async () => {
      const { status, data } = await call('/api/config');
      assert.equal(status, 200); assert.equal(data.turnstileSiteKey, '0x4AAAAAAGfDvJXL3rNiM5MM');
      return { status, matchesBuildSiteKey: true };
    });
    await record('reject-missing-captcha', async () => {
      const { status, data } = await call('/api/bookings', { method: 'POST', body: input });
      checks.push({ name: 'missing-captcha-response', status, code: data.code, requestId: data.requestId });
      assert.equal(status, 400, `Expected CAPTCHA_REQUIRED; got ${data.code}, trace ${data.requestId}`);
      assert.equal(data.code, 'CAPTCHA_REQUIRED');
      return { status, code: data.code, requestId: data.requestId };
    });
  } else if (mode === 'submit') {
    // A real, fresh challenge for this hostname/action is required. No test-key or bypass path exists.
    const challenge = process.env.WASLA_QA_TURNSTILE_TOKEN || '';
    assert.ok(challenge && challenge.length <= 2048, 'Supply a fresh WASLA_QA_TURNSTILE_TOKEN without putting it in the command line');
    const first = await call('/api/bookings', { method: 'POST', body: { ...input, turnstileToken: challenge } });
    assert.equal(first.status, 201, `Booking failed: ${first.data.code}, trace ${first.data.requestId}`);
    assert.equal(first.data.ok, true); assert.equal(first.data.replayed, false);
    const id = first.data.booking.id, voucher = first.data.voucherToken;
    assert.match(id, /^WT[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/);
    assert.equal(first.data.booking.status, 'Pending'); assert.equal(first.data.booking.grossEur, input.expectedTotalEur);
    checks.push({ name: 'created-synthetic-booking', status: first.status, id, requestId: first.data.requestId });
    // Replaying the same request must not create another booking or send again, even after challenge consumption.
    const replay = await call('/api/bookings', { method: 'POST', body: { ...input, turnstileToken: challenge } });
    assert.equal(replay.status, 200); assert.equal(replay.data.replayed, true); assert.equal(replay.data.booking.id, id);
    checks.push({ name: 'idempotent-replay', status: replay.status, id });
    const denied = await call('/api/vouchers/' + id);
    assert.equal(denied.status, 403);
    const allowed = await call('/api/vouchers/' + id, { token: voucher });
    assert.equal(allowed.status, 200); assert.equal(allowed.data.voucher.id, id);
    for (const field of ['notes', 'supplierUid', 'supplierName', 'guestEmail', 'guestWhatsapp', 'costEur']) assert.equal(field in allowed.data.voucher, false);
    checks.push({ name: 'private-voucher', withoutToken: denied.status, withToken: allowed.status, id });
    // Persist no challenge, voucher token or private URL.
    console.log(JSON.stringify({ passed: true, bookingId: id, checks }));
  } else throw Error('Use prepare, safe, or submit');
  await writeFile(path.join(here, `verification-${mode}.json`), JSON.stringify({ checkedAt: new Date().toISOString(), mode, checks, passed: true }, null, 2) + '\n');
} catch (error) {
  await mkdir(here, { recursive: true });
  await writeFile(path.join(here, `verification-${mode}.json`), JSON.stringify({ checkedAt: new Date().toISOString(), mode, checks, passed: false, error: error.message }, null, 2) + '\n');
  console.error(JSON.stringify({ passed: false, error: error.message }));
  process.exitCode = 1;
}
