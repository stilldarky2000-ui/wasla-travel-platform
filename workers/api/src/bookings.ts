import { decodeFirestoreFields } from './firebase';
import { voucherToken } from './security';
import { pendingEmailLogs, type NotificationEnv } from './notifications';
import { BookingError, cairoToday, english, isData, isTransferZone, quoteBooking, validDate, type PriceSelection } from './pricing';
export { BookingError } from './pricing';

type Data = Record<string, unknown>;
export interface BookingEnv extends NotificationEnv {
  APP_URL: string;
  FIREBASE_PROJECT_ID: string;
  FIRESTORE_DATABASE_ID: string;
  VOUCHER_LINK_SECRET: string;
  TURNSTILE_SECRET_KEY?: string;
}
export interface BookingFirebase {
  getDocument(path: string): Promise<Data | null>;
  firestoreRequest(suffix: string, init?: RequestInit): Promise<Response>;
}
export interface BookingInput extends PriceSelection {
  requestId: string;
  tripId: string;
  guestName: string;
  guestEmail: string;
  guestWhatsapp: string;
  guestCountry: string;
  guestLang: string;
  guideLanguage: string;
  hotel: string;
  roomNumber: string;
  notes: string;
  expectedTotalEur: number;
  turnstileToken?: string;
}
export interface BookingDependencies { fetch?: typeof fetch; now?: () => number; newBookingId?: () => string; }
const allowed = new Set(['requestId', 'tripId', 'date', 'optionId', 'transferZoneId', 'departureTime', 'adults', 'children', 'infants', 'guestName', 'guestEmail', 'guestWhatsapp', 'guestCountry', 'guestLang', 'guideLanguage', 'hotel', 'roomNumber', 'notes', 'expectedTotalEur', 'turnstileToken']);
const guideLanguages = ['English', 'German', 'Arabic', 'French', 'Italian', 'Spanish', 'Dutch', 'Polish', 'Russian'];
const idPattern = /^[A-Za-z0-9_-]{1,128}$/;
const encoder = new TextEncoder();

function text(input: Data, field: string, max: number, required = false, fallback = ''): string {
  const value = input[field];
  if (value === undefined && !required) return fallback;
  if (typeof value !== 'string' || value.length > max || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value) || (required && !value.trim())) throw new BookingError(400, 'INVALID_BOOKING');
  return value.trim();
}

export function validateBookingInput(raw: unknown, time: number): BookingInput {
  if (!isData(raw) || Object.keys(raw).some(key => !allowed.has(key))) throw new BookingError(400, 'INVALID_BOOKING');
  const requestId = text(raw, 'requestId', 36, true).toLowerCase();
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(requestId)) throw new BookingError(400, 'INVALID_BOOKING');
  const tripId = text(raw, 'tripId', 128, true);
  const optionId = text(raw, 'optionId', 128);
  if (!idPattern.test(tripId) || (optionId && !idPattern.test(optionId))) throw new BookingError(400, 'INVALID_BOOKING');
  const date = text(raw, 'date', 10, true);
  const today = cairoToday(time);
  const last = new Date(Date.parse(today + 'T00:00:00Z') + 365 * 86400000).toISOString().slice(0, 10);
  if (!validDate(date) || date < today || date > last) throw new BookingError(400, 'INVALID_BOOKING');
  const count = (key: string, min: number, fallback?: number) => {
    const value = raw[key] === undefined ? fallback : raw[key];
    if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > 50) throw new BookingError(400, 'INVALID_BOOKING');
    return value;
  };
  const adults = count('adults', 1), children = count('children', 0, 0), infants = count('infants', 0, 0);
  if (adults + children + infants > 100) throw new BookingError(400, 'INVALID_BOOKING');
  const guestEmail = text(raw, 'guestEmail', 120, true).toLowerCase();
  const guestWhatsapp = text(raw, 'guestWhatsapp', 30, true);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail) || !/^\+?[\d ()-]+$/.test(guestWhatsapp) || guestWhatsapp.replace(/\D/g, '').length < 6 || guestWhatsapp.replace(/\D/g, '').length > 15) throw new BookingError(400, 'INVALID_BOOKING');
  const transferZoneId = text(raw, 'transferZoneId', 32, false, 'hurghada');
  const guestLang = text(raw, 'guestLang', 8, false, 'en');
  const guideLanguage = text(raw, 'guideLanguage', 32, false, guestLang === 'ar' ? 'Arabic' : guestLang === 'de' ? 'German' : 'English');
  if (!isTransferZone(transferZoneId) || !/^[a-z]{2,3}(?:-[A-Za-z]{2})?$/.test(guestLang) || !guideLanguages.includes(guideLanguage)) throw new BookingError(400, 'INVALID_BOOKING');
  const expectedTotalEur = raw.expectedTotalEur;
  if (typeof expectedTotalEur !== 'number' || !Number.isFinite(expectedTotalEur) || expectedTotalEur <= 0 || expectedTotalEur > 100000 || Math.abs(expectedTotalEur * 100 - Math.round(expectedTotalEur * 100)) > 0.000001) throw new BookingError(400, 'INVALID_BOOKING');
  return {
    requestId, tripId, date, optionId: optionId || undefined, transferZoneId,
    departureTime: text(raw, 'departureTime', 80) || undefined,
    adults, children, infants, guestName: text(raw, 'guestName', 120, true), guestEmail, guestWhatsapp,
    guestCountry: text(raw, 'guestCountry', 80, false, 'Guest'), guestLang, guideLanguage,
    hotel: text(raw, 'hotel', 200, true), roomNumber: text(raw, 'roomNumber', 40), notes: text(raw, 'notes', 500), expectedTotalEur,
    turnstileToken: text(raw, 'turnstileToken', 2048) || undefined,
  };
}

async function hash(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}
function randomBookingId(): string {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  return 'WT' + Array.from(crypto.getRandomValues(new Uint8Array(8)), value => alphabet[value % 32]).join('');
}
function encodeFields(data: Data): Data {
  const value = (item: unknown): Data => {
    if (item === null) return { nullValue: null };
    if (typeof item === 'string') return { stringValue: item };
    if (typeof item === 'boolean') return { booleanValue: item };
    if (typeof item === 'number') return Number.isInteger(item) ? { integerValue: String(item) } : { doubleValue: item };
    throw new BookingError(503, 'SERVICE_UNAVAILABLE');
  };
  return Object.fromEntries(Object.entries(data).filter(([, item]) => item !== undefined).map(([key, item]) => [key, value(item)]));
}
function safeBooking(data: Data): Data {
  const fields = ['id', 'tripId', 'tripTitle', 'category', 'destination', 'date', 'tripStartTime', 'pickupTime', 'pickupSpot', 'guestName', 'guestCountry', 'guestLang', 'guideLanguage', 'guestEmail', 'guestWhatsapp', 'guestContact', 'hotel', 'roomNumber', 'adults', 'children', 'infants', 'grossEur', 'supplierName', 'assignedDriverOrGuide', 'paymentStatus', 'status', 'createdAtMs'];
  const booking = Object.fromEntries(fields.filter(key => ['string', 'number', 'boolean'].includes(typeof data[key])).map(key => [key, data[key]]));
  if (!('createdAtMs' in booking) && typeof data.createdAt === 'string') booking.createdAtMs = Date.parse(data.createdAt);
  return booking;
}

export function createBookingService(env: BookingEnv, firebase: BookingFirebase, dependencies: BookingDependencies = {}) {
  const request = dependencies.fetch || globalThis.fetch.bind(globalThis);
  const now = dependencies.now || Date.now;
  const newId = dependencies.newBookingId || randomBookingId;
  if (!env.FIREBASE_PROJECT_ID || !env.FIRESTORE_DATABASE_ID) throw new BookingError(503, 'SERVICE_UNAVAILABLE');
  const root = `projects/${env.FIREBASE_PROJECT_ID}/databases/${env.FIRESTORE_DATABASE_ID}/documents`;

  async function checkTurnstile(input: BookingInput, remoteIp?: string): Promise<void> {
    if (!env.TURNSTILE_SECRET_KEY) throw new BookingError(503, 'CAPTCHA_UNAVAILABLE');
    if (!input.turnstileToken) throw new BookingError(400, 'CAPTCHA_REQUIRED');
    let hostname: string;
    try { const app = new URL(env.APP_URL); if (app.protocol !== 'https:') throw new Error(); hostname = app.hostname; }
    catch { throw new BookingError(503, 'SERVICE_UNAVAILABLE'); }
    try {
      const form = new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: input.turnstileToken });
      if (remoteIp) form.set('remoteip', remoteIp);
      const response = await request('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form.toString(), redirect: 'error', signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw new BookingError(503, 'CAPTCHA_UNAVAILABLE');
      const result: unknown = await response.json();
      if (!isData(result) || result.success !== true || result.hostname !== hostname || result.action !== 'booking') throw new BookingError(403, 'CAPTCHA_FAILED');
    } catch (error) { if (error instanceof BookingError) throw error; throw new BookingError(503, 'CAPTCHA_UNAVAILABLE'); }
  }

  async function assertSupplierAvailable(trip: Data): Promise<void> {
    const uid = typeof trip.supplierUid === 'string' ? trip.supplierUid : '';
    if (uid && !idPattern.test(uid)) throw new BookingError(503, 'CATALOG_UNAVAILABLE');
    if (uid) {
      const staff = await firebase.getDocument('staff_roles/' + uid);
      if (!staff || staff.role !== 'supplier' || staff.status !== 'Active') throw new BookingError(409, 'SUPPLIER_UNAVAILABLE');
    }
    const field = uid ? 'linkedUid' : 'name';
    const supplier = uid || trip.supplierName;
    if (typeof supplier !== 'string' || supplier.length < 2 || supplier.length > 128) throw new BookingError(503, 'CATALOG_UNAVAILABLE');
    const response = await firebase.firestoreRequest(':runQuery', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ structuredQuery: {
      from: [{ collectionId: 'suppliers' }], where: { fieldFilter: { field: { fieldPath: field }, op: 'EQUAL', value: { stringValue: supplier } } }, limit: 2,
    } }) });
    if (!response.ok) throw new BookingError(503, 'SERVICE_UNAVAILABLE');
    const rows: unknown = await response.json();
    if (!Array.isArray(rows)) throw new BookingError(503, 'SERVICE_UNAVAILABLE');
    if (rows.length !== 1 || !isData(rows[0]) || !isData(rows[0].document)) throw new BookingError(409, 'SUPPLIER_UNAVAILABLE');
    const profile = decodeFirestoreFields(rows[0].document.fields);
    if (profile[field] !== supplier) throw new BookingError(503, 'SERVICE_UNAVAILABLE');
    if (profile.status !== 'Active') throw new BookingError(409, 'SUPPLIER_UNAVAILABLE');
  }

  async function submit(raw: unknown, context: { staff?: boolean; remoteIp?: string } = {}) {
    try {
      const input = validateBookingInput(raw, now());
      const { turnstileToken: _captcha, requestId: _requestId, ...canonical } = input;
      const requestKey = await hash(input.requestId);
      const payloadHash = await hash(JSON.stringify(canonical));
      const mappingPath = 'booking_requests/' + requestKey;
      const replay = async (mapping: Data) => {
        if (mapping.payloadHash !== payloadHash) throw new BookingError(409, 'REQUEST_CONFLICT');
        if (typeof mapping.bookingId !== 'string' || !/^WT[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/.test(mapping.bookingId)) throw new BookingError(503, 'SERVICE_UNAVAILABLE');
        const saved = await firebase.getDocument('bookings/' + mapping.bookingId);
        if (!saved) throw new BookingError(503, 'SERVICE_UNAVAILABLE');
        return { ok: true as const, booking: safeBooking(saved), voucherToken: await voucherToken(mapping.bookingId, env.VOUCHER_LINK_SECRET), replayed: true };
      };
      const mapping = await firebase.getDocument(mappingPath);
      if (mapping) return await replay(mapping);
      if (context.staff !== true) await checkTurnstile(input, context.remoteIp);
      const trip = await firebase.getDocument('trips/' + input.tripId);
      if (!trip) throw new BookingError(409, 'TRIP_UNAVAILABLE');
      const quote = quoteBooking(trip, input);
      if (Math.round(quote.totalEur * 100) !== Math.round(input.expectedTotalEur * 100)) throw new BookingError(409, 'PRICE_CHANGED');
      await assertSupplierAvailable(trip);
      const title = english(trip.displayName) || english(trip.name);
      if (!title || title.length > 160 || !['sea', 'desert', 'historical', 'horse', 'city', 'shopping', 'guides', 'transfers'].includes(String(trip.category))
        || !['Hurghada', 'Marsa Alam', 'Luxor', 'Cairo'].includes(String(trip.destination)) || typeof trip.supplierName !== 'string' || trip.supplierName.length > 120) throw new BookingError(503, 'CATALOG_UNAVAILABLE');
      const notes = [`Guide & Email Language: ${input.guideLanguage}`, `Transfer Zone: ${input.transferZoneId.toUpperCase()} (+€${quote.transferFeePerPersonEur}/pp)`, input.notes].filter(Boolean).join(' · ').slice(0, 800);
      for (let attempt = 0; attempt < 3; attempt++) {
        const id = newId();
        if (!/^WT[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/.test(id)) throw new BookingError(503, 'SERVICE_UNAVAILABLE');
        const token = await voucherToken(id, env.VOUCHER_LINK_SECRET);
        const booking: Data = {
          id, tripId: input.tripId, tripTitle: (title + (quote.optionTitle ? ' — ' + quote.optionTitle : '')).slice(0, 240), category: trip.category, destination: trip.destination,
          date: input.date, tripStartTime: quote.departureTime, pickupTime: 'TBD', pickupSpot: 'Inside Reception', guestName: input.guestName,
          guestCountry: input.guestCountry || 'Guest', guestWhatsapp: input.guestWhatsapp, guestEmail: input.guestEmail,
          guestContact: input.guestWhatsapp + ' · ' + input.guestEmail, guestLang: input.guestLang, guideLanguage: input.guideLanguage, hotel: input.hotel, roomNumber: input.roomNumber,
          adults: input.adults, children: input.children, infants: input.infants, grossEur: quote.totalEur, supplierName: trip.supplierName,
          ...(trip.supplierUid ? { supplierUid: trip.supplierUid } : {}), assignedDriverOrGuide: '', paymentStatus: 'Awaiting link', status: 'Pending', notes,
        };
        const receipt = { id, tripId: input.tripId, tripDate: input.date, status: 'Pending' };
        const create = (path: string, data: Data) => ({
          update: { name: root + '/' + path, fields: encodeFields(data) }, currentDocument: { exists: false },
          updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }, { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
        });
        const writes = [create('bookings/' + id, booking), create('booking_receipts/' + id, receipt), create(mappingPath, { bookingId: id, payloadHash }),
          ...pendingEmailLogs(id, booking, env).map(log => create('email_logs/' + log.id, log))];
        // tripEndAt is a date boundary, not the creation timestamp.
        writes[1].update.fields.tripEndAt = { timestampValue: input.date + 'T23:59:59.000Z' };
        let response: Response;
        try {
          response = await firebase.firestoreRequest(':commit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ writes }) });
        } catch {
          const recovered = await firebase.getDocument(mappingPath);
          if (recovered) return await replay(recovered);
          throw new BookingError(503, 'BOOKING_STORAGE_UNAVAILABLE');
        }
        if (response.ok) return { ok: true as const, booking: safeBooking({ ...booking, createdAtMs: now() }), voucherToken: token, replayed: false };
        if (response.status === 409 || response.status === 412) {
          const concurrent = await firebase.getDocument(mappingPath);
          if (concurrent) return await replay(concurrent);
          continue; // An extraordinarily rare booking-reference collision; nothing was committed.
        }
        throw new BookingError(503, 'BOOKING_STORAGE_UNAVAILABLE');
      }
      throw new BookingError(503, 'BOOKING_STORAGE_UNAVAILABLE');
    } catch (error) {
      if (error instanceof BookingError) throw error;
      throw new BookingError(503, 'SERVICE_UNAVAILABLE');
    }
  }
  return { submit };
}
