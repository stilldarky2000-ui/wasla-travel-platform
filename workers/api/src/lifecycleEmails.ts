import { lifecycleEmail, type LifecycleKind } from './emailTemplate';
import type { NotificationEnv } from './notifications';
import { validBookingId, voucherToken } from './security';

type Data = Record<string, unknown>;
export interface LifecycleEnv extends NotificationEnv { VOUCHER_LINK_SECRET?: string; REVIEW_URL?: string }
export interface LifecycleFirebase {
  getDocument(path: string): Promise<Data | null>;
  firestoreRequest(suffix: string, init?: RequestInit): Promise<Response>;
}
export type LifecycleResult = 'sent' | 'skipped' | 'missing' | 'ineligible' | 'no_email' | 'failed';
export const LIFECYCLE_KINDS: LifecycleKind[] = ['confirmed', 'reminder', 'followup', 'cancelled'];
const LIVE = ['Confirmed', 'Driver assigned'];
const ELIGIBLE: Record<LifecycleKind, string[]> = {
  confirmed: LIVE, reminder: LIVE, followup: [...LIVE, 'Completed'], cancelled: ['Cancelled'],
};
const validEmail = (v: string) => v.length <= 254 && /^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/.test(v);
const fieldsOf = (data: Data) => Object.fromEntries(Object.entries(data).map(([k, v]) => [k, typeof v === 'boolean' ? { booleanValue: v } : { stringValue: String(v) }]));

/** Sends one lifecycle email at most once per booking (a Sent log blocks repeats; a Failed log may be retried). Never throws. */
export async function sendLifecycleEmail(env: LifecycleEnv, firebase: LifecycleFirebase, kind: LifecycleKind, id: string,
  dependencies: { fetch?: typeof fetch; now?: () => number } = {}): Promise<LifecycleResult> {
  const request = dependencies.fetch || globalThis.fetch.bind(globalThis);
  const now = dependencies.now || Date.now;
  try {
    if (!validBookingId(id)) return 'missing';
    const booking = await firebase.getDocument('bookings/' + id);
    if (!booking) return 'missing';
    if (!ELIGIBLE[kind].includes(String(booking.status))) return 'ineligible';
    const to = String(booking.guestEmail || '').trim();
    if (!validEmail(to)) return 'no_email';
    const logId = `${id}-${kind}`;
    const existing = await firebase.getDocument('email_logs/' + logId);
    if (existing && existing.status === 'Sent') return 'skipped';
    const app = new URL(env.APP_URL);
    const sender = /^(?:[^<>\r\n]+<([^<>]+)>|([^<>]+))$/.exec(env.RESEND_FROM_EMAIL || '');
    if (!env.RESEND_API_KEY || !env.VOUCHER_LINK_SECRET || !sender || !validEmail((sender[1] || sender[2]).trim()) || app.protocol !== 'https:') return 'failed';
    const token = await voucherToken(id, env.VOUCHER_LINK_SECRET);
    const voucherUrl = `${app.origin}/?track=${encodeURIComponent(id)}#voucherToken=${encodeURIComponent(token)}`;
    const reviewUrl = env.REVIEW_URL && /^https:\/\//.test(env.REVIEW_URL) ? env.REVIEW_URL : undefined;
    const message = lifecycleEmail(kind, { ...booking, id }, { origin: app.origin, voucherUrl, reviewUrl });
    let status = 'Failed', errorCode = 'EMAIL_PROVIDER_UNAVAILABLE', providerMessageId = '';
    try {
      const response = await request('https://api.resend.com/emails', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': logId },
        body: JSON.stringify({ from: env.RESEND_FROM_EMAIL, to: [to], subject: message.subject, html: message.html, text: message.text }),
      });
      if (response.ok) {
        const result: unknown = await response.json();
        if (result && typeof result === 'object' && 'id' in result && typeof result.id === 'string' && result.id && result.id.length <= 128) {
          providerMessageId = result.id; status = 'Sent'; errorCode = '';
        }
      }
    } catch { /* keep only the safe code */ }
    const log = { id: logId, bookingRef: id, audience: 'guest', direction: 'outbound', to, from: env.RESEND_FROM_EMAIL || '', subject: message.subject,
      type: `Booking ${kind}`, sentAt: new Date(now()).toISOString(), status, errorCode, providerMessageId, manualFollowUp: status !== 'Sent' };
    try {
      const root = `projects/${env.FIREBASE_PROJECT_ID}/databases/${env.FIRESTORE_DATABASE_ID}/documents`;
      await firebase.firestoreRequest(':commit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ writes: [{
        update: { name: `${root}/email_logs/${logId}`, fields: fieldsOf(log) },
        updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
      }] }) });
    } catch { console.error(JSON.stringify({ event: 'wasla_email_log_failed', kind })); }
    return status === 'Sent' ? 'sent' : 'failed';
  } catch { return 'failed'; }
}

/** Cairo calendar date (YYYY-MM-DD) offset by whole days from now. */
export function cairoDate(nowMs: number, offsetDays: number): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(nowMs + offsetDays * 86400000));
  return parts;
}

/** Daily job: reminders for trips tomorrow, thank-you emails for trips that were yesterday. */
export async function runScheduledEmails(env: LifecycleEnv, firebase: LifecycleFirebase,
  dependencies: { fetch?: typeof fetch; now?: () => number } = {}): Promise<Record<string, number>> {
  const now = (dependencies.now || Date.now)();
  const summary: Record<string, number> = { reminderSent: 0, followupSent: 0, failed: 0 };
  for (const [kind, offset] of [['reminder', 1], ['followup', -1]] as const) {
    const response = await firebase.firestoreRequest(':runQuery', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ structuredQuery: {
      from: [{ collectionId: 'bookings' }], where: { fieldFilter: { field: { fieldPath: 'date' }, op: 'EQUAL', value: { stringValue: cairoDate(now, offset) } } }, limit: 300,
    } }) });
    if (!response.ok) { summary.failed++; continue; }
    const rows: unknown = await response.json();
    if (!Array.isArray(rows)) { summary.failed++; continue; }
    for (const row of rows) {
      const name = row && typeof row === 'object' && 'document' in row && row.document && typeof row.document === 'object' && 'name' in row.document ? String(row.document.name) : '';
      const id = name.split('/').pop() || '';
      if (!id) continue;
      const result = await sendLifecycleEmail(env, firebase, kind, id, dependencies);
      if (result === 'sent') summary[kind + 'Sent']++;
      else if (result === 'failed') summary.failed++;
    }
  }
  return summary;
}
