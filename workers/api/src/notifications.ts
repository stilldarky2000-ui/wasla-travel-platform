import type { BookingFirebase } from './bookings';

type Data = Record<string, unknown>;
export interface NotificationEnv {
  APP_URL: string;
  FIREBASE_PROJECT_ID: string;
  FIRESTORE_DATABASE_ID: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  OWNER_ALERT_EMAIL?: string;
}
const validEmail = (value: string) => value.length <= 254 && /^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/.test(value);
function recipients(env: NotificationEnv): string[] {
  const values = (env.OWNER_ALERT_EMAIL || '').split(',').map(value => value.trim()).filter(Boolean);
  return values.length > 0 && values.length <= 10 && values.every(validEmail) ? [...new Set(values)] : [];
}
export function pendingEmailLogs(id: string, booking: Data, env: NotificationEnv): Data[] {
  return ['guest', 'operations'].map(audience => ({
    id: `${id}-${audience}`, bookingRef: id, audience, direction: 'outbound',
    to: audience === 'guest' ? String(booking.guestEmail || '') : recipients(env).join(', '),
    from: env.RESEND_FROM_EMAIL || '',
    subject: audience === 'guest' ? `Wasla booking request ${id}` : `New booking ${id} — operations follow-up`,
    type: 'Booking Confirmation', sentAt: '', status: 'Pending', manualFollowUp: true,
  }));
}
const fields = (data: Data) => Object.fromEntries(Object.entries(data).map(([key, value]) => [key,
  typeof value === 'boolean' ? { booleanValue: value } : { stringValue: String(value) },
]));

/** Booking plus Pending logs are already committed. Nothing here may reject that booking. */
export async function dispatchBookingEmails(env: NotificationEnv, firebase: Pick<BookingFirebase, 'firestoreRequest'>, booking: Data, token: string,
  dependencies: { fetch?: typeof fetch; now?: () => number } = {}): Promise<void> {
  const request = dependencies.fetch || globalThis.fetch.bind(globalThis);
  const now = dependencies.now || Date.now;
  const id = String(booking.id);
  const root = `projects/${env.FIREBASE_PROJECT_ID}/databases/${env.FIRESTORE_DATABASE_ID}/documents`;
  const results = await Promise.all(pendingEmailLogs(id, booking, env).map(async log => {
    let status = 'Failed', errorCode = 'EMAIL_NOT_CONFIGURED', providerMessageId = '';
    try {
      const to = log.audience === 'guest' ? [String(booking.guestEmail || '')] : recipients(env);
      const from = env.RESEND_FROM_EMAIL || '';
      const sender = /^(?:[^<>\r\n]+<([^<>]+)>|([^<>]+))$/.exec(from);
      const app = new URL(env.APP_URL);
      if (!env.RESEND_API_KEY || !sender || !validEmail((sender[1] || sender[2]).trim())
        || !to.length || !to.every(validEmail) || app.protocol !== 'https:') throw new Error('configuration');
      const link = `${app.origin}/?track=${encodeURIComponent(id)}#voucherToken=${encodeURIComponent(token)}`;
      const text = log.audience === 'guest'
        ? `Hello ${booking.guestName},\n\nWe saved your booking request ${id}. Status: Pending — operations will confirm availability.\nTrip: ${booking.tripTitle}\nDate: ${booking.date}\nTotal: EUR ${booking.grossEur}\n\nYour private voucher: ${link}\nKeep this link private.\n\nWasla Travel`
        : `A new booking request needs review.\nReference: ${id}\nGuest: ${booking.guestName}\nEmail: ${booking.guestEmail}\nTrip: ${booking.tripTitle}\nDate: ${booking.date}\nHotel: ${booking.hotel}\nTotal: EUR ${booking.grossEur}\n\nOpen the Operations Desk on ${app.origin} and confirm availability.\nUse email_logs for manual follow-up if a message fails.`;
      errorCode = 'EMAIL_PROVIDER_UNAVAILABLE';
      const response = await request('https://api.resend.com/emails', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': String(log.id) },
        body: JSON.stringify({ from, to, subject: log.subject, text }),
      });
      if (!response.ok) throw new Error('provider');
      const result: unknown = await response.json();
      if (!result || typeof result !== 'object' || !('id' in result) || typeof result.id !== 'string' || !result.id || result.id.length > 128) throw new Error('provider');
      providerMessageId = result.id;
      status = 'Sent'; // Provider acceptance is not evidence of delivery.
      errorCode = '';
    } catch { /* Keep only safe error codes; never log the request, private link or response body. */ }
    return { ...log, id: String(log.id), status, errorCode, providerMessageId, manualFollowUp: status !== 'Sent', sentAt: new Date(now()).toISOString() };
  }));
  try {
    const writes = results.map(log => ({
      update: { name: `${root}/email_logs/${log.id}`, fields: fields(log) },
      updateMask: { fieldPaths: Object.keys(log) }, currentDocument: { exists: true },
      updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
    }));
    const response = await firebase.firestoreRequest(':commit', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ writes }),
    });
    if (!response.ok) throw new Error('status');
  } catch { console.error(JSON.stringify({ event: 'wasla_email_status_pending', code: 'EMAIL_AUDIT_UPDATE_FAILED' })); }
}
