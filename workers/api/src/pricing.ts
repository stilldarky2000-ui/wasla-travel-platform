export class BookingError extends Error {
  constructor(public readonly status: number, public readonly code: string) { super(code); this.name = 'BookingError'; }
}

export interface PriceSelection {
  date: string;
  optionId?: string;
  transferZoneId: string;
  departureTime?: string;
  adults: number;
  children: number;
  infants: number;
}
type Data = Record<string, unknown>;
const zones: Record<string, number> = { hurghada: 0, 'el-gouna': 10, 'sahl-hasheesh': 10, makadi: 10, 'soma-bay': 15, safaga: 15, kalawy: 15 };
export const isTransferZone = (value: string) => Object.hasOwn(zones, value);
export const isData = (value: unknown): value is Data => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
export function english(value: unknown): string { return isData(value) && typeof value.en === 'string' ? value.en.trim() : ''; }
export function validDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value + 'T00:00:00Z'))
    && new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) === value;
}
export function cairoToday(time: number): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(time);
  const part = (type: string) => parts.find(value => value.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

/** Mirrors the existing storefront child-price precedence, including its legacy copy fallback. */
export function childUnitPrice(adult: number, trip: Data): number {
  if (typeof trip.childPriceEur === 'number' && Number.isFinite(trip.childPriceEur) && trip.childPriceEur >= 0) return Math.min(adult, Math.round(trip.childPriceEur));
  if (typeof trip.childDiscountPercent === 'number' && Number.isFinite(trip.childDiscountPercent)) {
    const percentage = Math.min(100, Math.max(0, trip.childDiscountPercent));
    return Math.max(0, Math.round(adult * (1 - percentage / 100)));
  }
  const copy = english(trip.kidsDiscount);
  const percentage = copy.match(/(\d+)\s*%\s*off/i);
  if (percentage) return Math.max(0, Math.round(adult * (1 - Math.min(95, Math.max(0, Number(percentage[1]) || 50)) / 100)));
  const flat = copy.match(/€\s*(\d+)/i);
  if (flat && !copy.includes('%')) return Math.min(adult, Math.max(0, Number(flat[1]) || 0));
  return Math.round(adult * 0.5);
}

/** Authoritative copy of marketplaceData's directional transfer fee, without frontend imports. */
export function transferFee(zone: string, trip: Data): number {
  const destination = trip.destination;
  const enabled = trip.outerTransferEnabled !== false
    && (['Hurghada', 'Cairo', 'Luxor'].includes(String(destination)) || trip.outerTransferEnabled === true);
  if (!enabled || zone === 'hurghada' || (Array.isArray(trip.freeTransferZones) && trip.freeTransferZones.includes(zone))) return 0;
  if (destination === 'Cairo') return ['sahl-hasheesh', 'makadi'].includes(zone) ? 10 : ['soma-bay', 'safaga', 'kalawy'].includes(zone) ? 15 : 0;
  if (destination === 'Luxor') return ['el-gouna', 'sahl-hasheesh'].includes(zone) ? 10 : zone === 'kalawy' ? 15 : 0;
  return zones[zone] ?? 0;
}

export function quoteBooking(trip: Data, input: PriceSelection) {
  if (trip.approvalStatus !== 'Approved') throw new BookingError(409, 'TRIP_UNAVAILABLE');
  if (!validDate(input.date)) throw new BookingError(400, 'INVALID_BOOKING');
  for (const field of ['availableFrom', 'availableTo']) {
    if (trip[field] !== undefined && trip[field] !== '' && (typeof trip[field] !== 'string' || !validDate(trip[field]))) throw new BookingError(503, 'CATALOG_UNAVAILABLE');
  }
  if ((typeof trip.availableFrom === 'string' && trip.availableFrom && input.date < trip.availableFrom)
    || (typeof trip.availableTo === 'string' && trip.availableTo && input.date > trip.availableTo)) throw new BookingError(409, 'DATE_UNAVAILABLE');
  if (trip.operatingDays !== undefined) {
    if (!Array.isArray(trip.operatingDays) || trip.operatingDays.some(value => !Number.isInteger(value) || value < 0 || value > 6)) throw new BookingError(503, 'CATALOG_UNAVAILABLE');
    if (trip.operatingDays.length && !trip.operatingDays.includes(new Date(input.date + 'T12:00:00Z').getUTCDay())) throw new BookingError(409, 'DATE_UNAVAILABLE');
  }
  if (trip.maxGuests !== undefined && (typeof trip.maxGuests !== 'number' || !Number.isInteger(trip.maxGuests) || trip.maxGuests < 1)) throw new BookingError(503, 'CATALOG_UNAVAILABLE');
  if (typeof trip.maxGuests === 'number' && input.adults + input.children + input.infants > trip.maxGuests) throw new BookingError(409, 'CAPACITY_EXCEEDED');
  if (trip.options !== undefined && !Array.isArray(trip.options)) throw new BookingError(503, 'CATALOG_UNAVAILABLE');
  const options = (trip.options || []) as unknown[];
  if (options.some(option => !isData(option) || typeof option.id !== 'string' || !option.id)) throw new BookingError(503, 'CATALOG_UNAVAILABLE');
  const option = (input.optionId ? options.find(value => isData(value) && value.id === input.optionId) : options[0]) as Data | undefined;
  if (input.optionId && !option) throw new BookingError(409, 'OPTION_UNAVAILABLE');
  const adult = option ? option.price : trip.price;
  if (typeof adult !== 'number' || !Number.isFinite(adult) || adult <= 0 || adult > 50000 || Math.abs(Math.round(adult * 100) - adult * 100) > 0.000001) throw new BookingError(503, 'CATALOG_UNAVAILABLE');
  const departures = trip.departureTimes ?? [];
  if (!Array.isArray(departures) || departures.some(value => typeof value !== 'string' || value.length > 80)) throw new BookingError(503, 'CATALOG_UNAVAILABLE');
  const slots = departures.map(value => value.trim()).filter(Boolean);
  if (slots.length && input.departureTime && !slots.includes(input.departureTime)) throw new BookingError(409, 'DEPARTURE_UNAVAILABLE');
  if (!slots.length && trip.category === 'transfers' && input.departureTime && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(input.departureTime)) throw new BookingError(409, 'DEPARTURE_UNAVAILABLE');
  const departureTime = slots.length ? input.departureTime || slots[0] : input.departureTime || english(trip.timingNote) || 'To be confirmed';
  const group = trip.pricingMode === 'per-group';
  const child = group ? 0 : childUnitPrice(adult, trip);
  const fee = transferFee(input.transferZoneId, trip);
  const totalCents = Math.round(((group ? adult : adult * input.adults + child * input.children) + fee * (input.adults + input.children)) * 100);
  if (totalCents <= 0 || totalCents > 10000000) throw new BookingError(409, 'QUOTE_UNAVAILABLE');
  return { totalEur: totalCents / 100, adultUnitEur: adult, childUnitEur: child, transferFeePerPersonEur: fee, optionId: String(option?.id || ''), optionTitle: english(option?.title), departureTime };
}
