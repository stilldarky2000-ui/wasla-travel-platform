import { sortBookingsNewestFirst, type PlatformBooking } from '../data/platformData';

export type OwnerBookingFilter =
  | 'all'
  | 'pending'
  | 'assignment'
  | 'payment'
  | 'confirmed'
  | 'completed'
  | 'cancelled';

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function scheduleDates(now: Date): { today: string; tomorrow: string } {
  return {
    today: localDateKey(now),
    tomorrow: localDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)),
  };
}

function isActive(booking: PlatformBooking): boolean {
  return booking.status === 'Pending'
    || booking.status === 'Confirmed'
    || booking.status === 'Driver assigned';
}

function matchesFilter(
  booking: PlatformBooking,
  filter: OwnerBookingFilter,
  dates: ReturnType<typeof scheduleDates>
): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'pending':
      return booking.status === 'Pending';
    case 'assignment': {
      const date = text(booking.date);
      return (booking.status === 'Confirmed' || booking.status === 'Driver assigned')
        && text(booking.assignedDriverOrGuide) === ''
        && (date === dates.today || date === dates.tomorrow);
    }
    case 'payment':
      // These are manual follow-up states, not proof of a balance or deadline.
      return isActive(booking)
        && (booking.paymentStatus === 'Awaiting link' || booking.paymentStatus === 'Link sent');
    case 'confirmed':
      return booking.status === 'Confirmed' || booking.status === 'Driver assigned';
    case 'completed':
      return booking.status === 'Completed';
    case 'cancelled':
      return booking.status === 'Cancelled' || booking.status === 'Refunded' || booking.status === 'No show';
    default:
      return false;
  }
}

export function filterOwnerBookings(
  bookings: readonly PlatformBooking[],
  filter: OwnerBookingFilter,
  search = '',
  now = new Date()
): PlatformBooking[] {
  const dates = scheduleDates(now);
  const query = text(search).toLowerCase();
  const matches = bookings.filter((booking) => {
    if (!matchesFilter(booking, filter, dates)) return false;
    return !query || [booking.id, booking.guestName, booking.hotel, booking.tripTitle, booking.supplierName]
      .some((value) => text(value).toLowerCase().includes(query));
  });
  return sortBookingsNewestFirst(matches);
}

function pickupMinutes(booking: PlatformBooking): number {
  const time = text(booking.pickupTime);
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return Number.POSITIVE_INFINITY;
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
}

export function getOwnerSchedule(
  bookings: readonly PlatformBooking[],
  day: 'today' | 'tomorrow',
  now = new Date()
): PlatformBooking[] {
  const date = scheduleDates(now)[day];
  return bookings.filter((booking) => isActive(booking) && text(booking.date) === date)
    .sort((left, right) => {
      const leftTime = pickupMinutes(left);
      const rightTime = pickupMinutes(right);
      if (leftTime !== rightTime) return leftTime - rightTime;
      const leftId = text(left.id);
      const rightId = text(right.id);
      return leftId < rightId ? -1 : leftId > rightId ? 1 : 0;
    });
}

export function getOwnerActionCounts(
  bookings: readonly PlatformBooking[],
  now = new Date()
): { pending: number; assignment: number; payment: number } {
  const dates = scheduleDates(now);
  const counts = { pending: 0, assignment: 0, payment: 0 };
  for (const booking of bookings) {
    if (matchesFilter(booking, 'pending', dates)) counts.pending += 1;
    if (matchesFilter(booking, 'assignment', dates)) counts.assignment += 1;
    if (matchesFilter(booking, 'payment', dates)) counts.payment += 1;
  }
  return counts;
}
