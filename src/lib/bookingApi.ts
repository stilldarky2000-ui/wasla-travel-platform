import type { PlatformBooking } from '../data/platformData';

export interface BookingApiInput {
  requestId: string;
  tripId: string;
  date: string;
  optionId?: string;
  transferZoneId: string;
  departureTime?: string;
  adults: number;
  children: number;
  infants: number;
  guestName: string;
  guestEmail: string;
  guestWhatsapp: string;
  guestCountry?: string;
  guestLang?: string;
  guideLanguage?: string;
  hotel: string;
  roomNumber?: string;
  notes?: string;
  expectedTotalEur: number;
  turnstileToken: string;
}

export type ApiBooking = Omit<PlatformBooking, 'guestContact' | 'pickupTime' | 'assignedDriverOrGuide'> & {
  guestContact?: string;
  pickupTime?: string;
  assignedDriverOrGuide?: string;
  guideLanguage?: string;
};

export interface BookingApiResult {
  ok: true;
  booking: ApiBooking;
  voucherToken: string;
  replayed: boolean;
}

export class BookingApiError extends Error {
  constructor(public readonly code: string, public readonly status: number, public readonly traceId = '') {
    super('The booking could not be saved.');
    this.name = 'BookingApiError';
  }
}

export function newBookingRequestId(): string {
  return crypto.randomUUID();
}

/** Send only guest input. References, prices, roles and supplier data come from the API. */
export async function submitBooking(input: BookingApiInput, request: typeof fetch = fetch): Promise<BookingApiResult> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.requestId)) {
    throw new BookingApiError('INVALID_REQUEST', 400);
  }
  const body: BookingApiInput = {
    requestId: input.requestId,
    tripId: input.tripId,
    date: input.date,
    optionId: input.optionId,
    transferZoneId: input.transferZoneId,
    departureTime: input.departureTime,
    adults: input.adults,
    children: input.children,
    infants: input.infants,
    guestName: input.guestName,
    guestEmail: input.guestEmail,
    guestWhatsapp: input.guestWhatsapp,
    guestCountry: input.guestCountry,
    guestLang: input.guestLang,
    guideLanguage: input.guideLanguage,
    hotel: input.hotel,
    roomNumber: input.roomNumber,
    notes: input.notes,
    expectedTotalEur: input.expectedTotalEur,
    turnstileToken: input.turnstileToken,
  };
  let response: Response;
  try {
    response = await request('/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      body: JSON.stringify(body),
    });
  } catch {
    throw new BookingApiError('NETWORK_ERROR', 0);
  }
  const headerTrace = response.headers.get('X-Request-ID') || '';
  if (!response.headers.get('Content-Type')?.includes('application/json')) {
    throw new BookingApiError('SERVICE_UNAVAILABLE', response.status, headerTrace);
  }
  let result: Record<string, unknown>;
  try {
    const payload: unknown = await response.json();
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error();
    result = payload as Record<string, unknown>;
  } catch {
    throw new BookingApiError('INVALID_RESPONSE', response.status, headerTrace);
  }
  const traceId = typeof result.requestId === 'string' ? result.requestId : headerTrace;
  if (!response.ok) {
    throw new BookingApiError(typeof result.error === 'string' ? result.error : 'REQUEST_FAILED', response.status, traceId);
  }
  const booking = result.booking as ApiBooking | undefined;
  if (result.ok !== true || !booking || typeof booking.id !== 'string' || !booking.id ||
      typeof booking.tripId !== 'string' || typeof booking.tripTitle !== 'string' ||
      typeof booking.grossEur !== 'number' || !Number.isFinite(booking.grossEur) || booking.grossEur < 0 ||
      typeof booking.guestName !== 'string' || typeof booking.hotel !== 'string' ||
      typeof result.voucherToken !== 'string' || !result.voucherToken || typeof result.replayed !== 'boolean') {
    throw new BookingApiError('INVALID_RESPONSE', response.status, traceId);
  }
  return { ok: true, booking, voucherToken: result.voucherToken, replayed: result.replayed };
}

/** Public error copy is deliberately independent of provider/internal error text. */
export function bookingErrorMessage(error: unknown, language: string): string {
  const code = error instanceof BookingApiError ? error.code : '';
  const ar = language === 'ar';
  const de = language === 'de';
  let message = ar ? 'تعذر حفظ الحجز. تحقق من الاتصال وحاول مرة أخرى.' : de ? 'Die Anfrage konnte nicht gespeichert werden. Prüfen Sie die Verbindung und versuchen Sie es erneut.' : 'Could not save your booking. Check your connection and try again.';
  if (code === 'PRICE_CHANGED') {
    message = ar ? 'السعر اتغير. ارجع لتفاصيل الرحلة وحدّث الصفحة وراجع الإجمالي قبل إرسال طلب جديد.' : de ? 'Der Preis hat sich geändert. Laden Sie die Tour neu und prüfen Sie den Gesamtpreis vor einer neuen Anfrage.' : 'The price has changed. Reload the trip and review the total before making a new request.';
  } else if (/TURNSTILE|CAPTCHA|VERIFICATION/.test(code)) {
    message = ar ? 'أكمل التحقق الأمني مرة أخرى ثم أعد المحاولة.' : de ? 'Bitte bestätigen Sie die Sicherheitsprüfung erneut.' : 'Please complete the security check again and retry.';
  } else if (['TRIP_UNAVAILABLE', 'NOT_OPERATING', 'DATE_UNAVAILABLE', 'SUPPLIER_UNAVAILABLE', 'OPTION_UNAVAILABLE', 'DEPARTURE_UNAVAILABLE'].includes(code)) {
    message = ar ? 'الرحلة أو الموعد غير متاح. اختار رحلة أو موعد تاني.' : de ? 'Die Tour oder das Datum ist nicht verfügbar. Bitte wählen Sie eine andere Option.' : 'This trip or date is unavailable. Please choose another.';
  } else if (code === 'CAPACITY_EXCEEDED') {
    message = ar ? 'عدد الأفراد أكبر من سعة الرحلة. قلل العدد أو تواصل مع فريق العمليات.' : de ? 'Die Gästezahl überschreitet die Kapazität. Bitte reduzieren Sie sie oder kontaktieren Sie unser Team.' : 'The guest count exceeds this trip’s capacity. Reduce it or contact Operations.';
  } else if (code === 'INVALID_BOOKING') {
    message = ar ? 'راجع بيانات التواصل والموعد وعدد الأفراد، واختصر الملاحظات، ثم حاول مرة أخرى.' : de ? 'Prüfen Sie Kontaktdaten, Datum und Gästezahl, kürzen Sie die Notizen und versuchen Sie es erneut.' : 'Check your contact details, date and guest count, shorten any long notes, then retry.';
  } else if (code === 'REQUEST_CONFLICT') {
    message = ar ? 'الطلب ده اتسجل ببيانات مختلفة. تواصل مع الدعم قبل إنشاء طلب آخر.' : de ? 'Diese Anfrage wurde mit anderen Angaben gespeichert. Kontaktieren Sie den Support vor einer neuen Buchung.' : 'This request was saved with different details. Contact support before making another booking.';
  } else if (error instanceof BookingApiError && error.status === 429) {
    message = ar ? 'في محاولات كتير دلوقتي. استنى شوية وجرب تاني.' : de ? 'Zu viele Versuche. Bitte warten Sie kurz und versuchen Sie es erneut.' : 'Too many attempts. Please wait a moment and retry.';
  }
  const trace = error instanceof BookingApiError && /^[A-Za-z0-9_-]{8,80}$/.test(error.traceId) ? error.traceId : '';
  return trace ? `${message} (${ar ? 'مرجع الدعم' : de ? 'Support-Referenz' : 'Support reference'}: ${trace})` : message;
}
