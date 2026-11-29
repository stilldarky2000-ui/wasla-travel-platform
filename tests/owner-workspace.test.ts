import test from 'node:test';
import assert from 'node:assert/strict';
import type { BookingStatus, PlatformBooking } from '../src/data/platformData.ts';
import {
  filterOwnerBookings,
  getOwnerActionCounts,
  getOwnerSchedule,
  type OwnerBookingFilter,
} from '../src/lib/ownerWorkspace.ts';

const yearEnd = new Date(2026, 11, 31, 23, 55);

function booking(id: string, patch: Partial<PlatformBooking> = {}): PlatformBooking {
  return {
    id,
    tripId: 'orange-bay-small-group',
    tripTitle: 'Orange Bay Island Day Trip',
    category: 'sea',
    destination: 'Hurghada',
    date: '2026-12-31',
    pickupTime: '08:00',
    guestName: 'Guest',
    guestCountry: 'Egypt',
    guestContact: '',
    guestLang: 'en',
    hotel: 'Hurghada Hotel',
    adults: 2,
    children: 0,
    grossEur: 76,
    supplierName: 'Marine Partner',
    assignedDriverOrGuide: '',
    paymentStatus: 'Cash on pickup',
    status: 'Confirmed',
    notes: '',
    ...patch,
  };
}

const ids = (bookings: readonly PlatformBooking[]) => bookings.map((entry) => entry.id);

test('all bookings use the existing newest-first ordering, including stable timestamp ties', () => {
  const source = [
    booking('first-tie', { createdAtMs: 20 }),
    booking('old', { createdAtMs: 10 }),
    booking('newest', { createdAtMs: 30 }),
    booking('second-tie', { createdAtMs: 20 }),
    booking('without-time'),
  ];
  assert.deepEqual(ids(filterOwnerBookings(source, 'all', '', yearEnd)), [
    'newest', 'first-tie', 'second-tie', 'old', 'without-time',
  ]);
});

test('status filters distinguish pending, active confirmed, completed, and all closed outcomes', () => {
  const statuses: BookingStatus[] = ['Pending', 'Confirmed', 'Driver assigned', 'Completed', 'Cancelled', 'Refunded', 'No show'];
  const source = statuses.map((status) => booking(status, { status }));
  assert.deepEqual(ids(filterOwnerBookings(source, 'pending', '', yearEnd)), ['Pending']);
  assert.deepEqual(ids(filterOwnerBookings(source, 'confirmed', '', yearEnd)), ['Confirmed', 'Driver assigned']);
  assert.deepEqual(ids(filterOwnerBookings(source, 'completed', '', yearEnd)), ['Completed']);
  assert.deepEqual(ids(filterOwnerBookings(source, 'cancelled', '', yearEnd)), ['Cancelled', 'Refunded', 'No show']);
});

test('assignment follow-up is restricted to confirmed pickups today or tomorrow across year end', () => {
  const source = [
    booking('today'),
    booking('tomorrow', { date: '2027-01-01', assignedDriverOrGuide: '   ' }),
    booking('inconsistent-assigned-status', { status: 'Driver assigned', date: ' 2027-01-01 ' }),
    booking('already-assigned', { assignedDriverOrGuide: 'Driver Name' }),
    booking('unconfirmed', { status: 'Pending' }),
    booking('completed', { status: 'Completed' }),
    booking('cancelled', { status: 'Cancelled' }),
    booking('yesterday', { date: '2026-12-30' }),
    booking('later', { date: '2027-01-02' }),
  ];
  assert.deepEqual(ids(filterOwnerBookings(source, 'assignment', '', yearEnd)), [
    'today', 'tomorrow', 'inconsistent-assigned-status',
  ]);
});

test('payment follow-up uses recorded link states and never treats cash or closed bookings as unpaid tasks', () => {
  const source = [
    booking('awaiting', { status: 'Pending', paymentStatus: 'Awaiting link', date: '2026-01-01' }),
    booking('link-sent', { paymentStatus: 'Link sent' }),
    booking('assigned-link', { status: 'Driver assigned', paymentStatus: 'Link sent' }),
    booking('cash', { paymentStatus: 'Cash on pickup' }),
    booking('paid', { paymentStatus: 'Paid online' }),
    ...(['Completed', 'Cancelled', 'Refunded', 'No show'] satisfies BookingStatus[]).map((status) =>
      booking(status, { status, paymentStatus: 'Awaiting link' })),
  ];
  assert.deepEqual(ids(filterOwnerBookings(source, 'payment', '', yearEnd)), ['awaiting', 'link-sent', 'assigned-link']);
});

test('today and tomorrow schedules roll over calendar months and leap day using local dates', () => {
  const leapDay = new Date(2028, 1, 29, 18);
  const source = [
    booking('today', { date: '2028-02-29' }),
    booking('tomorrow', { date: '2028-03-01' }),
    booking('not-yet', { date: '2028-03-02' }),
  ];
  assert.deepEqual(ids(getOwnerSchedule(source, 'today', leapDay)), ['today']);
  assert.deepEqual(ids(getOwnerSchedule(source, 'tomorrow', leapDay)), ['tomorrow']);
  assert.deepEqual(ids(getOwnerSchedule([booking('new-year', { date: '2027-01-01' })], 'tomorrow', yearEnd)), ['new-year']);
});

test('schedules include active requests only and order valid pickup times before unscheduled pickups', () => {
  const source = [
    booking('late', { pickupTime: '23:59' }),
    booking('bad-hour', { pickupTime: '24:00' }),
    booking('bad-minute', { pickupTime: '09:60' }),
    booking('early-b', { pickupTime: '00:00' }),
    booking('flight-time', { pickupTime: 'According to flight time' }),
    booking('early-a', { status: 'Pending', pickupTime: ' 00:00 ' }),
    booking('assigned', { status: 'Driver assigned', pickupTime: '09:00' }),
    ...(['Completed', 'Cancelled', 'Refunded', 'No show'] satisfies BookingStatus[]).map((status) =>
      booking(status, { status, pickupTime: '01:00' })),
  ];
  const expected = ['early-a', 'early-b', 'assigned', 'late', 'bad-hour', 'bad-minute', 'flight-time'];
  assert.deepEqual(ids(getOwnerSchedule(source, 'today', yearEnd)), expected);
  assert.deepEqual(ids(getOwnerSchedule([...source].reverse(), 'today', yearEnd)), expected);
});

test('each action count equals the number of bookings opened by its corresponding filter', () => {
  const source = [
    booking('pending-paid', { status: 'Pending', paymentStatus: 'Paid online' }),
    booking('pending-link', { status: 'Pending', paymentStatus: 'Link sent' }),
    booking('need-driver'),
    booking('need-both', { date: '2027-01-01', paymentStatus: 'Awaiting link' }),
    booking('already-done', { status: 'Completed', paymentStatus: 'Link sent' }),
    booking('cancelled', { status: 'Cancelled' }),
  ];
  const counts = getOwnerActionCounts(source, yearEnd);
  assert.deepEqual(counts, { pending: 2, assignment: 2, payment: 2 });
  for (const filter of ['pending', 'assignment', 'payment'] satisfies OwnerBookingFilter[]) {
    assert.equal(counts[filter], filterOwnerBookings(source, filter, '', yearEnd).length, filter);
  }
});

test('search trims and matches reference, guest, hotel, trip, and supplier without changing the selected filter', () => {
  const source = [
    booking('WT-REFERENCE', { guestName: 'Nora', hotel: 'Sunrise Resort', supplierName: 'Captain Marine' }),
    booking('other', { guestName: 'Nora', status: 'Completed' }),
  ];
  for (const query of ['  wt-reference ', 'NORA', ' sunrise RESORT ', ' orange BAY ', 'CAPTAIN MARINE']) {
    assert.deepEqual(ids(filterOwnerBookings(source, 'confirmed', query, yearEnd)), ['WT-REFERENCE'], query);
  }
  assert.equal(filterOwnerBookings(source, 'all', 'not present', yearEnd).length, 0);
});

test('missing or blank imported fields do not crash search, assignment checks, or the schedule', () => {
  const missing = booking('missing-fields', { status: 'Pending', paymentStatus: 'Awaiting link' });
  for (const field of ['date', 'pickupTime', 'guestName', 'hotel', 'tripTitle', 'supplierName', 'assignedDriverOrGuide']) {
    Reflect.deleteProperty(missing, field);
  }
  const blank = booking('blank-fields', { date: '   ', pickupTime: ' ', assignedDriverOrGuide: ' ' });
  assert.deepEqual(ids(filterOwnerBookings([missing, blank], 'all', 'missing', yearEnd)), ['missing-fields']);
  assert.deepEqual(getOwnerSchedule([missing, blank], 'today', yearEnd), []);
  assert.deepEqual(getOwnerActionCounts([missing, blank], yearEnd), { pending: 1, assignment: 0, payment: 1 });
  const missingDriver = booking('missing-driver');
  Reflect.deleteProperty(missingDriver, 'assignedDriverOrGuide');
  assert.deepEqual(ids(filterOwnerBookings([missingDriver], 'assignment', '', yearEnd)), ['missing-driver']);
});

test('all selectors preserve the source order and booking objects, including frozen inputs', () => {
  const source = Object.freeze([
    Object.freeze(booking('later', { pickupTime: '10:00', createdAtMs: 1 })),
    Object.freeze(booking('earlier', { pickupTime: '06:00', createdAtMs: 2 })),
  ]);
  const before = structuredClone(source);
  const all = filterOwnerBookings(source, 'all', '', yearEnd);
  const schedule = getOwnerSchedule(source, 'today', yearEnd);
  getOwnerActionCounts(source, yearEnd);
  assert.notEqual(all, source);
  assert.notEqual(schedule, source);
  assert.equal(all[0], source[1]);
  assert.equal(schedule[0], source[1]);
  assert.deepEqual(source, before);
});

test('empty collections produce empty views and zero action counts', () => {
  assert.deepEqual(filterOwnerBookings([], 'all', '', yearEnd), []);
  assert.deepEqual(getOwnerSchedule([], 'tomorrow', yearEnd), []);
  assert.deepEqual(getOwnerActionCounts([], yearEnd), { pending: 0, assignment: 0, payment: 0 });
});
