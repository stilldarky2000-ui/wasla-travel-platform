import assert from 'node:assert/strict';
import test from 'node:test';
import { BookingApiError, bookingErrorMessage, newBookingRequestId, submitBooking, type BookingApiInput } from '../src/lib/bookingApi';

function input(): BookingApiInput {
  return {
    requestId: newBookingRequestId(), tripId: 'sea-trip', date: '2027-01-15',
    optionId: 'standard', transferZoneId: 'hurghada', departureTime: '09:00',
    adults: 2, children: 1, infants: 0, guestName: 'Test Guest',
    guestEmail: 'guest@example.test', guestWhatsapp: '+201000000000', guestCountry: 'Germany',
    guestLang: 'de', guideLanguage: 'German', hotel: 'Test Hotel', roomNumber: '100',
    notes: 'Test request', expectedTotalEur: 75, turnstileToken: 'mock-verification-response',
  };
}

function success(replayed = false): Response {
  return Response.json({
    ok: true, replayed, voucherToken: 'mock-private-capability',
    booking: {
      id: 'WT7K9M4X2P', tripId: 'sea-trip', tripTitle: 'Server trip title',
      destination: 'Hurghada', category: 'sea', date: '2027-01-15', tripStartTime: '09:00',
      guestName: 'Test Guest', guestEmail: 'guest@example.test', guestWhatsapp: '+201000000000',
      guestCountry: 'Germany', guestLang: 'de', hotel: 'Test Hotel', roomNumber: '100',
      adults: 2, children: 1, infants: 0, grossEur: 75, supplierName: 'Server supplier',
      status: 'Pending', paymentStatus: 'Awaiting link', notes: 'Test request',
    },
  });
}

test('booking client sends only the allowed input and uses the server reference and price', async () => {
  const original = input();
  const source = { ...original, id: 'FORGED', grossEur: 0, role: 'owner', supplierUid: 'FORGED', locationImageUrl: 'PASSPORT' };
  let sent: Record<string, unknown> = {};
  const request: typeof fetch = async (url, init) => {
    assert.equal(url, '/api/bookings');
    assert.equal(init?.method, 'POST');
    assert.equal(init?.cache, 'no-store');
    assert.equal(new Headers(init?.headers).get('Content-Type'), 'application/json');
    sent = JSON.parse(String(init?.body));
    return success();
  };
  const result = await submitBooking(source, request);
  assert.deepEqual(sent, original);
  assert.equal(result.booking.id, 'WT7K9M4X2P');
  assert.equal(result.booking.grossEur, 75);
  assert.equal(result.booking.tripTitle, 'Server trip title');
  assert.equal(result.replayed, false);
  assert.equal(source.id, 'FORGED');
});

test('retry after a lost response keeps the request ID while allowing fresh verification', async () => {
  const original = input();
  const attempts: BookingApiInput[] = [];
  const request: typeof fetch = async (_url, init) => {
    attempts.push(JSON.parse(String(init?.body)));
    if (attempts.length === 1) throw new Error('Simulated lost response');
    return success(true);
  };
  await assert.rejects(submitBooking(original, request), (error: unknown) => error instanceof BookingApiError && error.code === 'NETWORK_ERROR');
  const result = await submitBooking({ ...original, turnstileToken: 'fresh-mock-verification' }, request);
  assert.equal(attempts.length, 2);
  assert.equal(attempts[0].requestId, attempts[1].requestId);
  assert.notEqual(attempts[0].turnstileToken, attempts[1].turnstileToken);
  assert.equal(result.replayed, true);
  assert.equal(result.booking.id, 'WT7K9M4X2P');
});

test('a stale price is surfaced once with safe copy and the support trace, without automatic retries', async () => {
  let calls = 0;
  const request: typeof fetch = async () => {
    calls++;
    return Response.json({ error: 'PRICE_CHANGED', requestId: 'trace-price-123', providerDetail: 'PRIVATE_INTERNAL_DETAIL' }, { status: 409 });
  };
  await assert.rejects(submitBooking(input(), request), (error: unknown) => {
    assert.ok(error instanceof BookingApiError);
    assert.equal(error.status, 409);
    const message = bookingErrorMessage(error, 'en');
    assert.match(message, /price has changed/);
    assert.match(message, /trace-price-123/);
    assert.doesNotMatch(message, /PRIVATE_INTERNAL_DETAIL/);
    return true;
  });
  assert.equal(calls, 1);
});

test('static-host HTML and malformed success never produce a saved booking', async () => {
  await assert.rejects(submitBooking(input(), async () => new Response('<html>SPA</html>', { headers: { 'Content-Type': 'text/html' } })), (error: unknown) => error instanceof BookingApiError && error.code === 'SERVICE_UNAVAILABLE');
  await assert.rejects(submitBooking(input(), async () => Response.json({ ok: true, booking: { id: 'WT7K9M4X2P' }, replayed: false })), (error: unknown) => error instanceof BookingApiError && error.code === 'INVALID_RESPONSE');
});

test('invalid request IDs fail before a request and unknown provider errors are never displayed', async () => {
  let calls = 0;
  await assert.rejects(submitBooking({ ...input(), requestId: 'client-booking-reference' }, async () => { calls++; return success(); }), (error: unknown) => error instanceof BookingApiError && error.code === 'INVALID_REQUEST');
  assert.equal(calls, 0);
  assert.doesNotMatch(bookingErrorMessage(new BookingApiError('PRIVATE_PROVIDER_FAILURE', 500, 'trace-safe-123'), 'ar'), /PRIVATE_PROVIDER_FAILURE/);
});
