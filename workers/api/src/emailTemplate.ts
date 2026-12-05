// Branded booking emails. Table layout, inline styles, no scripts or web fonts.
// Colours come from src/index.css (navy #0F2233, orange #EE5426, cream #FAF4ED, divider #C8C2B8).
// Images are built from APP_URL and live in public/email/ (copied to the site root by the Pages build).
type Data = Record<string, unknown>;
export interface EmailContext { origin: string; voucherUrl?: string }

export const COMPANY = {
  name: 'Wasla Travel',
  arabicName: 'وصلة ترافيل',
  whatsappDisplay: '+20 103 669 0363',
  whatsappDigits: '201036690363',
  email: 'booking@waslatravel.com',
  location: 'Hurghada, Egypt',
  social: [
    { id: 'facebook', label: 'Facebook', url: 'https://www.facebook.com/profile.php?id=61596605604344' },
    { id: 'instagram', label: 'Instagram', url: 'https://www.instagram.com/waslatravel' },
  ],
};
export const CANCELLATION_SENTENCE = 'Free cancellation up to 24 hours before the trip start time shown on your booking. Cancellations within 24 hours of the start time are charged at the full trip price.';
const NAVY = '#0F2233', ORANGE = '#EE5426', CREAM = '#FAF4ED', LINE = '#C8C2B8';
const FONT = "'Plus Jakarta Sans',Inter,Arial,Helvetica,sans-serif";
// Trips that have a photo in public/email/hero/<tripId>.jpg. Trips without one get the branded header only.
export const EMAIL_HERO_TRIPS = new Set([
  'orange-bay-small-group', 'dolphin-house-snorkeling', 'paradise-island-premium', 'hula-hula-island', 'hurghada-private-speed-boat',
  'sahl-hasheesh-beach-dive', 'hurghada-diving-snorkeling-boat', 'luxor-valley-small-van', 'eastern-desert-sunset-safari',
  'hurghada-super-safari', 'hurghada-star-gazing-jeep', 'sahl-hasheesh-horse-swim', 'hurghada-horse-photoshoot-session',
  'hurghada-flying-dress-photoshoot', 'hurghada-horse-carriage-sea-ride', 'hurghada-camel-ride-beach',
  'marsa-alam-samadai-dolphin-house', 'cairo-pyramids-gem-day',
]);

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
const str = (v: unknown) => String(v ?? '').trim();
function prettyDate(value: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return value;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}
function party(b: Data): string {
  const n = (k: string) => Number(b[k]) || 0;
  const parts = [[n('adults'), 'adult'], [n('children'), 'child'], [n('infants'), 'infant']]
    .filter(([c]) => (c as number) > 0).map(([c, w]) => `${c} ${w}${c === 1 ? '' : w === 'child' ? 'ren' : 's'}`);
  return parts.join(', ');
}
function details(b: Data) {
  const hotel = str(b.hotel) ? (str(b.roomNumber) ? `${str(b.hotel)} (room ${str(b.roomNumber)})` : str(b.hotel)) : '';
  const pickupRaw = str(b.pickupTime);
  const pickup = !pickupRaw || pickupRaw === 'TBD' ? 'Exact pickup time confirmed the evening before, by WhatsApp or email' : pickupRaw;
  return {
    id: str(b.id), name: str(b.guestName), trip: str(b.tripTitle), date: prettyDate(str(b.date)), start: str(b.tripStartTime),
    hotel, pickup, party: party(b), total: b.grossEur !== undefined && b.grossEur !== '' ? `EUR ${esc(b.grossEur)}` : '', tripId: str(b.tripId),
  };
}
const steps = (title: string, items: string[]) => `<tr><td style="padding:16px 24px 0;"><div style="font:800 14px/1.4 ${FONT};color:${NAVY};padding-bottom:4px;">${esc(title)}</div>${items.map((t, i) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:6px;"><tr><td valign="top" style="font:800 14px/1.5 ${FONT};color:${ORANGE};width:22px;">${i + 1}.</td><td style="font:400 14px/1.5 ${FONT};color:#334155;">${esc(t)}</td></tr></table>`).join('')}</td></tr>`;
const row = (label: string, value: string) => value ? `<tr><td style="padding:9px 0;border-bottom:1px solid ${LINE};font:600 13px/1.4 ${FONT};color:#5B6B7A;width:34%;vertical-align:top;">${esc(label)}</td><td style="padding:9px 0;border-bottom:1px solid ${LINE};font:600 15px/1.45 ${FONT};color:${NAVY};vertical-align:top;">${value}</td></tr>` : '';

function header(origin: string): string {
  return `<tr><td style="background:${NAVY};padding:18px 24px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="vertical-align:middle;padding-right:12px;"><img src="${origin}/email/logo-mark.png" width="48" height="48" alt="" style="display:block;border:0;border-radius:12px;"></td>
<td style="vertical-align:middle;"><div style="font:800 24px/1.1 ${FONT};color:#FFFFFF;letter-spacing:-0.3px;">Wasla</div><div style="font:700 11px/1.4 ${FONT};color:${ORANGE};letter-spacing:5px;">TRAVEL</div></td>
</tr></table></td></tr>`;
}
function footer(origin: string): string {
  const icons = COMPANY.social.map(s => `<a href="${esc(s.url)}" style="text-decoration:none;display:inline-block;margin:0 4px;"><img src="${origin}/email/icon-${s.id}.png" width="32" height="32" alt="${esc(s.label)}" style="border:0;vertical-align:middle;font:600 12px ${FONT};color:#FFFFFF;"></a>`).join('');
  return `<tr><td style="background:${NAVY};padding:22px 24px;text-align:center;">
<div style="font:800 16px/1.3 ${FONT};color:#FFFFFF;">${COMPANY.name} <span style="color:${ORANGE};">&middot;</span> ${COMPANY.arabicName}</div>
<div style="font:400 13px/1.6 ${FONT};color:#C9D3DC;padding-top:4px;">Small-group trips in ${COMPANY.location}</div>
<div style="padding:12px 0 4px;">${icons}</div>
<div style="font:400 12px/1.6 ${FONT};color:#C9D3DC;"><a href="mailto:${COMPANY.email}" style="color:#FDBA74;text-decoration:none;">${COMPANY.email}</a> &middot; <a href="${origin}" style="color:#FDBA74;text-decoration:none;">${esc(origin.replace(/^https?:\/\//, ''))}</a></div>
</td></tr>`;
}
function shell(origin: string, preheader: string, inner: string): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><title>Wasla Travel</title></head>
<body style="margin:0;padding:0;background:${CREAM};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${CREAM};">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${CREAM};"><tr><td align="center" style="padding:16px 8px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#FFFFFF;border-radius:14px;overflow:hidden;">
${header(origin)}${inner}${footer(origin)}
</table></td></tr></table></body></html>`;
}
function hero(origin: string, tripId: string, trip: string): string {
  return EMAIL_HERO_TRIPS.has(tripId)
    ? `<tr><td style="padding:0;line-height:0;"><img src="${origin}/email/hero/${encodeURIComponent(tripId)}.jpg" width="600" alt="${esc(trip)}" style="font:700 16px/1.4 ${FONT};color:#0F2233;display:block;width:100%;max-width:600px;height:auto;border:0;"></td></tr>` : '';
}
const rows = (d: ReturnType<typeof details>) =>
  row('Reference', `<span style="color:${ORANGE};letter-spacing:.5px;">${esc(d.id)}</span>`) + row('Trip', esc(d.trip)) + row('Date', esc(d.date)) +
  row('Start time', esc(d.start)) + row('Hotel', esc(d.hotel)) + row('Pickup', esc(d.pickup)) + row('Guests', esc(d.party)) + row('Total', `<strong>${d.total}</strong>`);

export function guestEmail(booking: Data, ctx: EmailContext): { html: string; text: string } {
  const d = details(booking), o = ctx.origin;
  const url = ctx.voucherUrl || o;
  const wa = `https://wa.me/${COMPANY.whatsappDigits}`;
  const inner = `${hero(o, d.tripId, d.trip)}
<tr><td style="padding:26px 24px 8px;">
<div style="font:800 24px/1.25 ${FONT};color:${NAVY};">We received your booking request${d.name ? ', ' + esc(d.name.split(' ')[0]) : ''}</div>
<div style="font:400 15px/1.6 ${FONT};color:#334155;padding-top:8px;">Our team is now confirming your seats and pickup. You will hear from us shortly. Status: <strong style="color:${ORANGE};">Pending confirmation</strong>.</div>
</td></tr>
<tr><td style="padding:12px 24px 4px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows(d)}</table></td></tr>
<tr><td style="padding:14px 24px 4px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="background:${CREAM};border-left:4px solid ${ORANGE};padding:12px 14px;font:700 15px/1.5 ${FONT};color:${NAVY};">Nothing to pay now. You pay in cash on pickup.</td></tr></table></td></tr>
${steps('What happens next', ['Our team checks availability and confirms your seats, usually within a few hours.', 'You receive a confirmation email with your pickup details.', 'The evening before the trip we send your exact pickup time.'])}
<tr><td align="center" style="padding:22px 24px 6px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="${ORANGE}" style="border-radius:10px;background:${ORANGE};"><a href="${esc(url)}" style="display:inline-block;padding:15px 34px;font:800 16px/1 ${FONT};color:#FFFFFF;text-decoration:none;border-radius:10px;">View your booking</a></td></tr></table>
<div style="font:400 12px/1.5 ${FONT};color:#5B6B7A;padding-top:8px;">Your private link. The voucher unlocks once we confirm. Please do not share it.</div></td></tr>
<tr><td style="padding:18px 24px 4px;"><div style="font:800 14px/1.4 ${FONT};color:${NAVY};">Cancellation</div><div style="font:400 14px/1.6 ${FONT};color:#334155;">${esc(CANCELLATION_SENTENCE)}</div></td></tr>
<tr><td style="padding:16px 24px 26px;"><div style="font:800 14px/1.4 ${FONT};color:${NAVY};">Questions? Contact us</div>
<div style="font:400 14px/1.8 ${FONT};color:#334155;">WhatsApp: <a href="${wa}" style="color:${ORANGE};font-weight:700;text-decoration:none;">${COMPANY.whatsappDisplay}</a><br>Email: <a href="mailto:${COMPANY.email}" style="color:${ORANGE};font-weight:700;text-decoration:none;">${COMPANY.email}</a></div></td></tr>`;
  const html = shell(o, `Booking ${d.id}: ${d.trip}, ${d.date}. Nothing to pay now, cash on pickup.`, inner);
  const text = [`Hello ${d.name || 'there'},`, '', `We received your booking request ${d.id}. Status: Pending, our team is confirming your seats and pickup.`, '',
    `Trip: ${d.trip}`, `Date: ${d.date}`, ...(d.start ? [`Start time: ${d.start}`] : []), ...(d.hotel ? [`Hotel: ${d.hotel}`] : []), `Pickup: ${d.pickup}`, ...(d.party ? [`Guests: ${d.party}`] : []),
    ...(d.total ? [`Total: ${d.total.replace(/&amp;/g, '&')}`] : []), '', 'Nothing to pay now. You pay in cash on pickup.', '', `Your private voucher: ${url}`, 'Keep this link private.', '',
    `Cancellation: ${CANCELLATION_SENTENCE}`, '', `Questions? WhatsApp ${COMPANY.whatsappDisplay} (${wa}) or ${COMPANY.email}`, '', `${COMPANY.name}, ${COMPANY.location}`]
    .join('\n');
  return { html, text };
}

export function opsEmail(booking: Data, ctx: EmailContext): { html: string; text: string } {
  const d = details(booking), o = ctx.origin;
  const inner = `<tr><td style="padding:24px 24px 6px;"><div style="font:800 22px/1.3 ${FONT};color:${NAVY};">New booking request to confirm</div>
<div style="font:400 14px/1.6 ${FONT};color:#334155;padding-top:6px;">Open the Operations Desk, check availability, and confirm with the guest.</div></td></tr>
<tr><td style="padding:10px 24px 4px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${row('Guest', esc(d.name))}${row('Guest email', esc(booking.guestEmail))}${row('WhatsApp', esc(booking.guestWhatsapp))}${rows(d)}</table></td></tr>
<tr><td align="center" style="padding:18px 24px 26px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="${ORANGE}" style="border-radius:10px;background:${ORANGE};"><a href="${esc(o)}" style="display:inline-block;padding:13px 28px;font:800 15px/1 ${FONT};color:#FFFFFF;text-decoration:none;border-radius:10px;">Open Operations Desk</a></td></tr></table></td></tr>`;
  const html = shell(o, `New booking ${d.id}: ${d.trip}`, inner);
  const text = `A new booking request needs review.\nReference: ${d.id}\nGuest: ${d.name}\nEmail: ${str(booking.guestEmail)}\nTrip: ${d.trip}\nDate: ${str(booking.date)}\nHotel: ${d.hotel}\nTotal: EUR ${str(booking.grossEur)}\n\nOpen the Operations Desk on ${o} and confirm availability.\nUse email_logs for manual follow-up if a message fails.`;
  return { html, text };
}

// ---------- Lifecycle emails (confirmed, reminder, follow-up, cancelled) ----------
export type LifecycleKind = 'confirmed' | 'reminder' | 'followup' | 'cancelled';
export interface LifecycleContext extends EmailContext { reviewUrl?: string }
const button = (href: string, label: string) => `<tr><td align="center" style="padding:20px 24px 6px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="${ORANGE}" style="border-radius:10px;background:${ORANGE};"><a href="${esc(href)}" style="display:inline-block;padding:15px 34px;font:800 16px/1 ${FONT};color:#FFFFFF;text-decoration:none;border-radius:10px;">${esc(label)}</a></td></tr></table></td></tr>`;
const para = (html: string, top = 12) => `<tr><td style="padding:${top}px 24px 0;font:400 15px/1.6 ${FONT};color:#334155;">${html}</td></tr>`;
const title = (t: string) => `<tr><td style="padding:26px 24px 0;font:800 24px/1.25 ${FONT};color:${NAVY};">${t}</td></tr>`;
const contact = () => `<tr><td style="padding:18px 24px 26px;"><div style="font:800 14px/1.4 ${FONT};color:${NAVY};">Need to reach us?</div><div style="font:400 14px/1.8 ${FONT};color:#334155;">WhatsApp: <a href="https://wa.me/${COMPANY.whatsappDigits}" style="color:${ORANGE};font-weight:700;text-decoration:none;">${COMPANY.whatsappDisplay}</a><br>Email: <a href="mailto:${COMPANY.email}" style="color:${ORANGE};font-weight:700;text-decoration:none;">${COMPANY.email}</a></div></td></tr>`;
const cancelBlock = () => `<tr><td style="padding:16px 24px 0;"><div style="font:800 14px/1.4 ${FONT};color:${NAVY};">Cancellation</div><div style="font:400 14px/1.6 ${FONT};color:#334155;">${esc(CANCELLATION_SENTENCE)}</div></td></tr>`;
const cashBlock = () => `<tr><td style="padding:14px 24px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="background:${CREAM};border-left:4px solid ${ORANGE};padding:12px 14px;font:700 15px/1.5 ${FONT};color:${NAVY};">Nothing to pay now. You pay in cash on pickup.</td></tr></table></td></tr>`;

function bringList(b: Data): string[] {
  const category = str(b.category).toLowerCase(), marsa = str(b.destination) === 'Marsa Alam';
  const items: string[] = [];
  if (marsa) items.push('Your passport. It is needed for the area permit. We only need to see it. Please do not send us a photo of it.');
  if (category === 'sea') items.push('Swimwear, a towel, sun cream and sunglasses.', 'A light jacket for the boat ride back.');
  else if (category === 'desert') items.push('Closed shoes, a scarf or shemagh against dust, and sun protection.', 'A warm layer for the evening.');
  else if (category === 'horse') items.push('Long trousers and closed shoes. A hat or cap.');
  else if (category === 'historical') items.push('Comfortable walking shoes, a hat, sun cream and water.');
  else items.push('Comfortable clothes and shoes, sun protection and a bottle of water.');
  items.push('Cash for the trip price and any extras you want to buy.', 'A phone with WhatsApp so our team can reach you.');
  return items;
}
const detailsTable = (d: ReturnType<typeof details>) => `<tr><td style="padding:12px 24px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows(d)}</table></td></tr>`;

export function lifecycleEmail(kind: LifecycleKind, booking: Data, ctx: LifecycleContext): { subject: string; html: string; text: string } {
  const d = details(booking), o = ctx.origin, url = ctx.voucherUrl || o, first = d.name ? esc(d.name.split(' ')[0]) : '';
  const heroRow = hero(o, d.tripId, d.trip);
  const pickupKnown = str(booking.pickupTime) && str(booking.pickupTime) !== 'TBD';
  let subject = '', pre = '', inner = '', lines: string[] = [];
  const base = [`Reference: ${d.id}`, `Trip: ${d.trip}`, `Date: ${d.date}`, d.start && `Start time: ${d.start}`, d.hotel && `Hotel: ${d.hotel}`, `Pickup: ${d.pickup}`, d.party && `Guests: ${d.party}`].filter(Boolean) as string[];
  if (kind === 'confirmed') {
    subject = `Your Wasla booking is confirmed: ${d.id}`; pre = `Confirmed: ${d.trip}, ${d.date}.`;
    inner = heroRow + title(`You are booked${first ? ', ' + first : ''}`) +
      para(`Good news. Your trip is <strong style="color:${ORANGE};">confirmed</strong> and your seats are reserved. Your voucher is now unlocked.`) + detailsTable(d) + cashBlock() +
      para(pickupKnown ? 'Please be ready at the pickup point a few minutes early.' : 'We will send your exact pickup time the evening before the trip, by WhatsApp or email. Please keep your phone with you.') +
      steps('What to bring', bringList(booking)) + button(url, 'Open your voucher') + cancelBlock() + contact();
    lines = ['Your trip is confirmed and your seats are reserved. Your voucher is unlocked.', '', ...base, '', 'Nothing to pay now. You pay in cash on pickup.', '', 'What to bring:', ...bringList(booking).map(x => '- ' + x), '', `Your voucher: ${url}`, '', `Cancellation: ${CANCELLATION_SENTENCE}`];
  } else if (kind === 'reminder') {
    subject = `Tomorrow: ${d.trip} (${d.id})`; pre = `Your trip is tomorrow. Pickup: ${d.pickup}`;
    inner = heroRow + title(`See you tomorrow${first ? ', ' + first : ''}`) +
      para('A quick reminder about your trip tomorrow. Here are your pickup details.') + detailsTable(d) +
      para(pickupKnown ? 'Please be at the pickup point 5 minutes early. If the driver cannot find you, they will call or message you on WhatsApp.' : 'Our team will message you on WhatsApp today with your exact pickup time. If you have not heard from us by this evening, please contact us.') +
      cashBlock() + steps('Do not forget', bringList(booking)) + button(url, 'Open your voucher') + contact();
    lines = ['A reminder: your trip is tomorrow.', '', ...base, '', 'Nothing to pay now. You pay in cash on pickup.', '', 'Do not forget:', ...bringList(booking).map(x => '- ' + x), '', `Your voucher: ${url}`];
  } else if (kind === 'followup') {
    subject = `How was your trip with Wasla?`; pre = `Thank you for travelling with ${COMPANY.name}.`;
    const review = ctx.reviewUrl ? button(ctx.reviewUrl, 'Share your experience') : '';
    inner = heroRow + title(`Thank you${first ? ', ' + first : ''}`) +
      para(`We hope you enjoyed <strong>${esc(d.trip)}</strong>. Your feedback helps other travellers and helps our small team improve.`) + review +
      para(ctx.reviewUrl ? 'It takes one minute.' : 'Just reply to this email or send us a WhatsApp message and tell us how it went.') +
      para('If something was not right, tell us directly. We want to fix it.') +
      para(`Planning more days in Egypt? See our trips at <a href="${esc(o)}" style="color:${ORANGE};font-weight:700;text-decoration:none;">${esc(o.replace(/^https?:\/\//, ''))}</a>.`) + contact();
    lines = [`Thank you for travelling with ${COMPANY.name}. We hope you enjoyed ${d.trip}.`, '', ctx.reviewUrl ? `Share your experience: ${ctx.reviewUrl}` : 'Reply to this email or message us on WhatsApp and tell us how it went.', 'If something was not right, tell us directly. We want to fix it.'];
  } else {
    subject = `Your Wasla booking ${d.id} is cancelled`; pre = `Booking ${d.id} has been cancelled.`;
    inner = title(`Your booking is cancelled`) +
      para(`${first ? 'Hello ' + first + ', ' : ''}your booking <strong>${esc(d.id)}</strong> for <strong>${esc(d.trip)}</strong> on ${esc(d.date)} has been cancelled.`) +
      para('If you did not ask for this, or you would like to rebook another date, message us and we will help.') + button(o, 'Browse trips') + contact();
    lines = [`Your booking ${d.id} for ${d.trip} on ${d.date} has been cancelled.`, 'If you did not ask for this, or you would like to rebook, message us and we will help.'];
  }
  const text = [`Hello ${d.name || 'there'},`, '', ...lines, '', `WhatsApp ${COMPANY.whatsappDisplay} (https://wa.me/${COMPANY.whatsappDigits}) or ${COMPANY.email}`, '', `${COMPANY.name}, ${COMPANY.location}`].join('\n');
  return { subject, html: shell(o, pre, inner), text };
}
