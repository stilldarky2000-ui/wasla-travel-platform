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
const MAX_AUTO_ATTEMPTS = 5;
const fieldsOf = (data: Data) => Object.fromEntries(Object.entries(data).map(([k, v]) => [k, typeof v === 'boolean' ? { booleanValue: v } : { stringValue: String(v) }]));

/** Sends one lifecycle email at most once per booking (a Sent log blocks repeats; a Failed log may be retried). Never throws. */
export async function sendLifecycleEmail(env: LifecycleEnv, firebase: LifecycleFirebase, kind: LifecycleKind, id: string,
  dependencies: { fetch?: typeof fetch; now?: () => number; force?: boolean } = {}): Promise<LifecycleResult> {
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
    if (existing && existing.status === 'Sent' && !dependencies.force) return 'skipped';
    const attempts = (Number(existing?.attempts) || 0) + 1;
    if (!dependencies.force && attempts > MAX_AUTO_ATTEMPTS) return 'skipped'; // stop auto-retrying; staff can still press Resend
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
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': dependencies.force ? `${logId}-r${now()}` : `${logId}-a${attempts}` },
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
      type: `Booking ${kind}`, sentAt: new Date(now()).toISOString(), status, errorCode, providerMessageId, manualFollowUp: status !== 'Sent', attempts: String(attempts) };
    try {
      const root = `projects/${env.FIREBASE_PROJECT_ID}/databases/${env.FIRESTORE_DATABASE_ID}/documents`;
      await firebase.firestoreRequest(':commit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ writes: [{
        update: { name: `${root}/email_logs/${logId}`, fields: fieldsOf(log) },
        updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
      }] }) });
    } catch { console.error(JSON.stringify({ event: 'wasla_email_log_failed', kind })); }
    if (status !== 'Sent' && !(existing && existing.status === 'Failed')) await alertOwner(env, request, id, kind);
    return status === 'Sent' ? 'sent' : 'failed';
  } catch { return 'failed'; }
}

/** One short email to the owner when a guest email fails for the first time. Contains only the booking reference. Best effort. */
async function alertOwner(env: LifecycleEnv, request: typeof fetch, id: string, kind: string): Promise<void> {
  try {
    const to = (env.OWNER_ALERT_EMAIL || '').split(',').map(v => v.trim()).filter(validEmail).slice(0, 5);
    if (!to.length || !env.RESEND_API_KEY) return;
    await request('https://api.resend.com/emails', { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': `${id}-${kind}-alert` },
      body: JSON.stringify({ from: env.RESEND_FROM_EMAIL, to, subject: `Guest email NOT sent: booking ${id} (${kind})`,
        text: `The ${kind} email for booking ${id} could not be sent to the guest.\nThe system will retry automatically a few times.\nTo send it yourself: open the Operations Desk, open the booking, and press "Send now" under the guest email line.\nIf the guest has not heard from you, message them on WhatsApp.` }) });
  } catch { /* the dashboard still shows the failure */ }
}

/** Cairo calendar date (YYYY-MM-DD) offset by whole days from now. */
export function cairoDate(nowMs: number, offsetDays: number): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(nowMs + offsetDays * 86400000));
  return parts;
}

const cairoHour = (nowMs: number) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', hourCycle: 'h23' }).format(new Date(nowMs)));
type Sweep = { kind: LifecycleKind; statuses: string[]; dateTest: (date: string, today: string) => boolean; minHour: number };

/**
 * State-driven sweep (run every 10 minutes). It reads the saved bookings, so it does not depend on the owner's browser:
 * - Confirmed/Driver assigned, trip today or later: guest must have the "confirmed" email.
 * - Cancelled, trip today or later: guest must have the "cancelled" email.
 * - Trip tomorrow, from 08:00 Cairo: reminder. Trip yesterday, from 10:00 Cairo: follow-up.
 * Past trips never get confirmed/cancelled mail, so old test bookings stay silent. Each email is sent once (see sendLifecycleEmail).
 */
export async function runScheduledEmails(env: LifecycleEnv, firebase: LifecycleFirebase,
  dependencies: { fetch?: typeof fetch; now?: () => number } = {}): Promise<Record<string, number>> {
  const now = (dependencies.now || Date.now)();
  const today = cairoDate(now, 0), tomorrow = cairoDate(now, 1), yesterday = cairoDate(now, -1), hour = cairoHour(now);
  const summary: Record<string, number> = { confirmedSent: 0, cancelledSent: 0, reminderSent: 0, followupSent: 0, failed: 0 };
  const sweeps: Sweep[] = [
    { kind: 'confirmed', statuses: LIVE, dateTest: d => d >= today, minHour: 0 },
    { kind: 'cancelled', statuses: ['Cancelled'], dateTest: d => d >= today, minHour: 0 },
    { kind: 'reminder', statuses: LIVE, dateTest: d => d === tomorrow, minHour: 8 },
    { kind: 'followup', statuses: [...LIVE, 'Completed'], dateTest: d => d === yesterday, minHour: 10 },
  ];
  for (const sweep of sweeps) {
    if (hour < sweep.minHour) continue;
    for (const status of sweep.statuses) {
      const response = await firebase.firestoreRequest(':runQuery', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ structuredQuery: {
        from: [{ collectionId: 'bookings' }], where: { fieldFilter: { field: { fieldPath: 'status' }, op: 'EQUAL', value: { stringValue: status } } }, limit: 500,
      } }) });
      if (!response.ok) { summary.failed++; continue; }
      const rows: unknown = await response.json();
      if (!Array.isArray(rows)) { summary.failed++; continue; }
      for (const row of rows) {
        const doc = row && typeof row === 'object' && 'document' in row && row.document && typeof row.document === 'object' ? row.document as { name?: unknown; fields?: unknown } : null;
        if (!doc) continue;
        const id = String(doc.name || '').split('/').pop() || '';
        const date = (doc.fields as { date?: { stringValue?: string } } | undefined)?.date?.stringValue || '';
        if (!id || !sweep.dateTest(date, today)) continue;
        const result = await sendLifecycleEmail(env, firebase, sweep.kind, id, dependencies);
        if (result === 'sent') summary[sweep.kind + 'Sent']++;
        else if (result === 'failed') summary.failed++;
      }
    }
  }
  return summary;
}
