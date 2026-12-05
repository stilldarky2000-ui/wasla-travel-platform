import test from 'node:test';
import assert from 'node:assert/strict';
import { dispatchBookingEmails, pendingEmailLogs, type NotificationEnv } from '../src/notifications.ts';
import { decodeFirestoreFields } from '../src/firebase.ts';

const time = Date.parse('2026-12-04T12:00:00Z');
const booking = {
  id: 'WT23456789', guestName: 'Local Test Guest', guestEmail: 'guest@example.invalid',
  tripTitle: 'Island excursion', date: '2026-12-10', grossEur: 100, hotel: 'Test Hotel',
};
const token = 'local-test-private-voucher-token';
const env: NotificationEnv = {
  APP_URL: 'https://staging.example.invalid', FIREBASE_PROJECT_ID: 'demo-email-tests',
  FIRESTORE_DATABASE_ID: 'named-email-tests', RESEND_API_KEY: 'local-mock-resend-key',
  RESEND_FROM_EMAIL: 'Wasla Travel <booking@example.invalid>', OWNER_ALERT_EMAIL: 'operations@example.invalid',
};
type Call = { url: string; init: RequestInit; body: Record<string, unknown> };
type Data = Record<string, unknown>;

function fixture(options: {
  patch?: Partial<NotificationEnv>;
  provider?: (call: Call) => Response | Promise<Response>;
  auditFailure?: 'network' | 'status';
} = {}) {
  const configuration = { ...env, ...options.patch };
  const calls: Call[] = [];
  const commits: Data[] = [];
  const logs = new Map(pendingEmailLogs(booking.id, booking, configuration).map(log => [String(log.id), log]));
  const firebase = {
    async firestoreRequest(suffix: string, init?: RequestInit) {
      assert.equal(suffix, ':commit');
      assert.equal(init?.method, 'POST');
      const body = JSON.parse(String(init?.body));
      commits.push(body);
      if (options.auditFailure === 'network') throw new Error('private-audit-provider-detail');
      if (options.auditFailure === 'status') return Response.json({ error: 'private-audit-provider-detail' }, { status: 503 });
      for (const write of body.writes) {
        assert.ok(write.update.name.startsWith(`projects/${env.FIREBASE_PROJECT_ID}/databases/${env.FIRESTORE_DATABASE_ID}/documents/email_logs/`));
        assert.deepEqual(write.currentDocument, { exists: true });
        const id = write.update.name.split('/').pop();
        assert.ok(logs.has(id));
        logs.set(id, { ...logs.get(id), ...decodeFirestoreFields(write.update.fields) });
      }
      return Response.json({ writeResults: body.writes.map(() => ({ updateTime: new Date(time).toISOString() })) });
    },
  };
  const request: typeof fetch = async (url, init) => {
    const call = { url: String(url), init: init || {}, body: JSON.parse(String(init?.body)) };
    calls.push(call);
    return options.provider ? options.provider(call) : Response.json({ id: 'accepted-' + calls.length });
  };
  return {
    calls, commits, logs,
    run: () => dispatchBookingEmails(configuration, firebase, booking, token, { fetch: request, now: () => time }),
  };
}

const audience = (call: Call) => new Headers(call.init.headers).get('Idempotency-Key')?.split('-').pop();

test('booking reserves two Pending email logs with manual follow-up before attempting delivery', () => {
  const logs = pendingEmailLogs(booking.id, booking, env);
  assert.deepEqual(logs.map(log => log.id), [`${booking.id}-guest`, `${booking.id}-operations`]);
  for (const log of logs) {
    assert.equal(log.status, 'Pending');
    assert.equal(log.manualFollowUp, true);
    assert.equal(log.bookingRef, booking.id);
    assert.equal(log.direction, 'outbound');
    assert.equal(log.sentAt, '');
  }
  assert.equal(logs[0].to, booking.guestEmail);
  assert.equal(logs[1].to, env.OWNER_ALERT_EMAIL);
  assert.equal(JSON.stringify(logs).includes(token), false);
});

test('Resend receives independent idempotent guest and operations messages and accepted status is Sent', async () => {
  const f = fixture();
  await assert.doesNotReject(f.run());
  assert.equal(f.calls.length, 2);
  assert.equal(f.commits.length, 1);
  assert.deepEqual(new Set(f.calls.map(audience)), new Set(['guest', 'operations']));
  for (const call of f.calls) {
    assert.equal(call.url, 'https://api.resend.com/emails');
    assert.equal(call.init.method, 'POST');
    const headers = new Headers(call.init.headers);
    assert.equal(headers.get('Authorization'), `Bearer ${env.RESEND_API_KEY}`);
    assert.equal(headers.get('Idempotency-Key'), `${booking.id}-${audience(call)}`);
    assert.equal(call.body.from, env.RESEND_FROM_EMAIL);
    assert.equal(typeof call.body.text, 'string');
    const log = f.logs.get(`${booking.id}-${audience(call)}`)!;
    assert.equal(log.status, 'Sent');
    assert.equal(log.manualFollowUp, false);
    assert.equal(log.sentAt, new Date(time).toISOString());
    assert.match(String(log.providerMessageId), /^accepted-/);
    assert.equal(log.errorCode, '');
  }
  const guest = f.calls.find(call => audience(call) === 'guest')!;
  const operations = f.calls.find(call => audience(call) === 'operations')!;
  assert.deepEqual(guest.body.to, [booking.guestEmail]);
  assert.deepEqual(operations.body.to, [env.OWNER_ALERT_EMAIL]);
  const privateLink = String(guest.body.text).match(/https:\/\/[^\s]+#voucherToken=[^\s]+/)?.[0];
  assert.ok(privateLink, 'Guest message must include a private voucher URL');
  const url = new URL(privateLink);
  assert.equal(url.origin, env.APP_URL);
  assert.equal(url.pathname, '/');
  assert.equal(url.searchParams.get('track'), booking.id);
  assert.equal(url.searchParams.has('voucherToken'), false);
  assert.equal(new URLSearchParams(url.hash.slice(1)).get('voucherToken'), token);
  assert.equal(String(operations.body.text).includes(token), false);
  assert.equal(JSON.stringify([...f.logs.values()]).includes(token), false);
});

test('a rejected guest send retains its failure for follow-up while the operations email succeeds', async () => {
  const providerBody = 'private-provider-body-with-sensitive-details';
  const f = fixture({ provider: call => audience(call) === 'guest'
    ? Response.json({ message: providerBody }, { status: 429 })
    : Response.json({ id: 'operations-accepted' }) });
  await assert.doesNotReject(f.run());
  assert.equal(f.calls.length, 2);
  const guest = f.logs.get(`${booking.id}-guest`)!;
  assert.equal(guest.status, 'Failed');
  assert.equal(guest.manualFollowUp, true);
  assert.equal(guest.providerMessageId, '');
  assert.equal(guest.errorCode, 'EMAIL_PROVIDER_UNAVAILABLE');
  assert.equal(f.logs.get(`${booking.id}-operations`)?.status, 'Sent');
  assert.equal(JSON.stringify(f.commits).includes(providerBody), false);
  assert.equal(JSON.stringify(f.commits).includes(env.RESEND_API_KEY!), false);
});

test('operations network failure does not undo a successful guest email or reject the saved booking', async () => {
  const f = fixture({ provider: call => {
    if (audience(call) === 'operations') throw new Error('private-network-failure');
    return Response.json({ id: 'guest-accepted' });
  } });
  await assert.doesNotReject(f.run());
  assert.equal(f.calls.length, 2);
  assert.equal(f.logs.get(`${booking.id}-guest`)?.status, 'Sent');
  const operations = f.logs.get(`${booking.id}-operations`)!;
  assert.equal(operations.status, 'Failed');
  assert.equal(operations.manualFollowUp, true);
  assert.equal(JSON.stringify(f.commits).includes('private-network-failure'), false);
});

test('missing Resend credentials records two actionable failures without attempting a network request', async () => {
  const f = fixture({ patch: { RESEND_API_KEY: undefined } });
  await assert.doesNotReject(f.run());
  assert.equal(f.calls.length, 0);
  assert.equal(f.commits.length, 1);
  for (const log of f.logs.values()) {
    assert.equal(log.status, 'Failed');
    assert.equal(log.errorCode, 'EMAIL_NOT_CONFIGURED');
    assert.equal(log.manualFollowUp, true);
  }
});

test('missing operations recipient still permits guest notification and records the operations failure', async () => {
  const f = fixture({ patch: { OWNER_ALERT_EMAIL: undefined } });
  await assert.doesNotReject(f.run());
  assert.equal(f.calls.length, 1);
  assert.equal(audience(f.calls[0]), 'guest');
  assert.equal(f.logs.get(`${booking.id}-guest`)?.status, 'Sent');
  assert.equal(f.logs.get(`${booking.id}-operations`)?.status, 'Failed');
  assert.equal(f.logs.get(`${booking.id}-operations`)?.errorCode, 'EMAIL_NOT_CONFIGURED');
  assert.equal(f.logs.get(`${booking.id}-operations`)?.manualFollowUp, true);
});

test('an invalid provider acceptance response is not recorded as a sent message', async () => {
  const f = fixture({ provider: call => audience(call) === 'guest'
    ? Response.json({ unexpected: 'private-provider-success-detail' })
    : Response.json({ id: 'operations-accepted' }) });
  await assert.doesNotReject(f.run());
  assert.equal(f.logs.get(`${booking.id}-guest`)?.status, 'Failed');
  assert.equal(f.logs.get(`${booking.id}-guest`)?.manualFollowUp, true);
  assert.equal(f.logs.get(`${booking.id}-operations`)?.status, 'Sent');
  assert.equal(JSON.stringify(f.commits).includes('private-provider-success-detail'), false);
});

for (const auditFailure of ['network', 'status'] as const) {
  test(`email audit ${auditFailure} failure leaves Pending follow-up and emits only a safe diagnostic`, async () => {
    const f = fixture({ auditFailure });
    const diagnostics: unknown[][] = [];
    const original = console.error;
    console.error = (...args) => { diagnostics.push(args); };
    try { await assert.doesNotReject(f.run()); }
    finally { console.error = original; }
    assert.equal(f.calls.length, 2);
    for (const log of f.logs.values()) {
      assert.equal(log.status, 'Pending');
      assert.equal(log.manualFollowUp, true);
    }
    assert.equal(diagnostics.length, 1);
    assert.deepEqual(JSON.parse(String(diagnostics[0][0])), {
      event: 'wasla_email_status_pending', code: 'EMAIL_AUDIT_UPDATE_FAILED',
    });
    const printed = JSON.stringify(diagnostics);
    for (const privateValue of [token, env.RESEND_API_KEY!, booking.guestEmail, 'private-audit-provider-detail']) {
      assert.equal(printed.includes(privateValue), false);
    }
  });
}

import { lifecycleEmail } from '../src/emailTemplate.ts';
import { cairoDate, runScheduledEmails, sendLifecycleEmail } from '../src/lifecycleEmails.ts';
import { voucherToken } from '../src/security.ts';

const lifeEnv = { ...env, VOUCHER_LINK_SECRET: 'x'.repeat(40) };
function lifeFixture(status: string, logs: Record<string, Data> = {}, fetchOk = true, date = '2026-12-10') {
  const sent: Call[] = [];
  const stored: Record<string, Data> = { ['bookings/' + booking.id]: { ...booking, date, status, tripId: 'orange-bay-small-group', category: 'sea', pickupTime: '07:30' }, ...logs };
  const firebase = {
    async getDocument(path: string) { return stored[path] || null; },
    async firestoreRequest(suffix: string, init?: RequestInit) {
      if (suffix === ':commit') { for (const w of JSON.parse(String(init?.body)).writes) stored[w.update.name.split('/documents/')[1]] = decodeFirestoreFields(w.update.fields); return Response.json({}); }
      return Response.json([{ document: { name: `x/documents/bookings/${booking.id}`, fields: { date: { stringValue: date } } } }]);
    },
  };
  const request: typeof fetch = async (url, init) => { sent.push({ url: String(url), init: init || {}, body: JSON.parse(String(init?.body)) }); return fetchOk ? Response.json({ id: 'ok-1' }) : new Response('no', { status: 500 }); };
  return { sent, stored, firebase, request };
}

test('confirmed email goes out once, only for a confirmed booking, with the voucher link and no hidden token leak in logs', async () => {
  const f = lifeFixture('Confirmed');
  assert.equal(await sendLifecycleEmail(lifeEnv, f.firebase, 'confirmed', booking.id, { fetch: f.request, now: () => time }), 'sent');
  assert.equal(f.sent.length, 1);
  const body = f.sent[0].body as { html: string; text: string; to: string[]; subject: string };
  assert.deepEqual(body.to, [booking.guestEmail]);
  assert.match(body.html, /confirmed/i);
  assert.match(body.html, /\+20 103 669 0363/);
  assert.match(body.text, /voucherToken=/);
  assert.match(body.html, /staging\.example\.invalid\/email\/hero\/orange-bay-small-group\.jpg/);
  assert.equal(JSON.stringify(f.stored[`email_logs/${booking.id}-confirmed`]).includes(await voucherToken(booking.id, lifeEnv.VOUCHER_LINK_SECRET)), false);
  assert.equal(await sendLifecycleEmail(lifeEnv, f.firebase, 'confirmed', booking.id, { fetch: f.request, now: () => time }), 'skipped');
  assert.equal(f.sent.length, 1);
});
test('lifecycle emails refuse the wrong booking status', async () => {
  for (const [kind, status] of [['confirmed', 'Pending'], ['reminder', 'Cancelled'], ['cancelled', 'Confirmed'], ['followup', 'Refunded']] as const) {
    const f = lifeFixture(status);
    assert.equal(await sendLifecycleEmail(lifeEnv, f.firebase, kind, booking.id, { fetch: f.request }), 'ineligible');
    assert.equal(f.sent.length, 0);
  }
});
test('a failed send is logged for retry and not reported as sent', async () => {
  const f = lifeFixture('Confirmed', {}, false);
  assert.equal(await sendLifecycleEmail(lifeEnv, f.firebase, 'reminder', booking.id, { fetch: f.request, now: () => time }), 'failed');
  assert.equal(f.stored[`email_logs/${booking.id}-reminder`].manualFollowUp, true);
});
test('sweep sends what is due from saved bookings, once, and stays silent for past trips', async () => {
  const f = lifeFixture('Confirmed', {}, true, '2026-12-05'); // trip tomorrow in Cairo time (clock is 2026-12-04 14:00 Cairo)
  const early = Date.parse('2026-12-04T05:00:00Z'); // 07:00 Cairo: confirmed goes, reminder waits for 08:00
  assert.deepEqual(await runScheduledEmails(lifeEnv, f.firebase, { fetch: f.request, now: () => early }), { confirmedSent: 1, cancelledSent: 0, reminderSent: 0, followupSent: 0, failed: 0 });
  const later = await runScheduledEmails(lifeEnv, f.firebase, { fetch: f.request, now: () => time });
  assert.equal(later.reminderSent, 1); assert.equal(later.confirmedSent, 0);
  assert.equal((await runScheduledEmails(lifeEnv, f.firebase, { fetch: f.request, now: () => time })).reminderSent, 0); // second run: nothing repeats
  assert.equal(f.sent.length, 2);
  const old = lifeFixture('Confirmed', {}, true, '2026-11-01');
  assert.deepEqual(await runScheduledEmails(lifeEnv, old.firebase, { fetch: old.request, now: () => time }), { confirmedSent: 0, cancelledSent: 0, reminderSent: 0, followupSent: 0, failed: 0 });
  assert.equal(old.sent.length, 0);
  assert.equal(cairoDate(Date.parse('2026-12-04T23:30:00Z'), 0), '2026-12-05');
});
test('a failed confirmation alerts the owner once, retries on the next sweep, and stops auto-retrying after 5 tries', async () => {
  const f = lifeFixture('Confirmed', {}, false);
  const run = () => sendLifecycleEmail(lifeEnv, f.firebase, 'confirmed', booking.id, { fetch: f.request, now: () => time });
  assert.equal(await run(), 'failed');
  const alerts = () => f.sent.filter(c => String(c.body.subject).startsWith('Guest email NOT sent'));
  assert.equal(alerts().length, 1);
  assert.equal(JSON.stringify(alerts()[0].body).includes(booking.guestEmail), false);
  for (let i = 0; i < 4; i++) assert.equal(await run(), 'failed');
  assert.equal(alerts().length, 1); // not again on retries
  assert.equal(f.stored[`email_logs/${booking.id}-confirmed`].attempts, '5');
  assert.equal(await run(), 'skipped'); // auto-retry cap reached
  // staff can still force a resend; provider key is new so Resend does not dedupe it
  const ok = lifeFixture('Confirmed', f.stored as Record<string, Data>, true);
  assert.equal(await sendLifecycleEmail(lifeEnv, ok.firebase, 'confirmed', booking.id, { fetch: ok.request, now: () => time, force: true }), 'sent');
});
test('a repeated trigger for an already sent email does nothing; staff resend sends again on purpose', async () => {
  const f = lifeFixture('Confirmed');
  const go = (force = false) => sendLifecycleEmail(lifeEnv, f.firebase, 'confirmed', booking.id, { fetch: f.request, now: () => time, force });
  assert.equal(await go(), 'sent'); assert.equal(await go(), 'skipped'); assert.equal(await go(), 'skipped');
  assert.equal(f.sent.length, 1);
  assert.equal(await go(true), 'sent'); assert.equal(f.sent.length, 2);
});
test('every lifecycle email renders, escapes guest text and keeps a readable contact number', () => {
  for (const kind of ['confirmed', 'reminder', 'followup', 'cancelled'] as const) {
    const m = lifecycleEmail(kind, { ...booking, guestName: '<b>Eve</b>', tripId: 'nope', category: 'desert' }, { origin: 'https://x.example' });
    assert.equal(m.html.includes('<b>Eve</b>'), false);
    assert.equal(/<script/i.test(m.html), false);
    assert.match(m.text, /\+20 103 669 0363/);
  }
});

test('passport images are deleted 3 days after the trip date, never before, and bad dates are left alone', async () => {
  const { runImageRetention } = await import('../src/imageRetention.ts');
  const rows = [
    ['old', '2026-11-01'], ['edge', '2026-12-01'], ['recent', '2026-12-02'], ['future', '2026-12-20'], ['nodate', ''],
  ];
  const commits: string[] = [];
  const firebase = { firestoreRequest: async (suffix: string, init?: RequestInit) => {
    if (suffix === ':runQuery') return Response.json(rows.map(([id, date]) => ({ document: { name: `projects/p/databases/(default)/documents/bookings/${id}`, fields: { date: { stringValue: date }, locationImageUrl: { stringValue: 'data:image/x' } } } })));
    const body = JSON.parse(String(init?.body));
    assert.deepEqual(body.writes[0].updateMask.fieldPaths, ['locationImageUrl']);
    assert.equal(body.writes[0].update.fields.locationImageUrl.stringValue, '');
    commits.push(body.writes[0].update.name.split('/').pop());
    return Response.json({});
  } };
  const result = await runImageRetention(firebase, { now: () => Date.parse('2026-12-04T10:00:00Z') });
  assert.deepEqual(commits, ['old', 'edge']);
  assert.deepEqual(result, { imagesDeleted: 2, failed: 0 });
});
