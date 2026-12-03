const encoder = new TextEncoder();

export function validBookingId(value: string): boolean {
  return /^[A-Z0-9_-]{3,64}$/.test(value);
}

async function signingKey(secret: string): Promise<CryptoKey> {
  if (encoder.encode(secret || '').byteLength < 32) throw new Error('Signing configuration unavailable');
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

/** Keep the existing purpose-separated voucher format so saved links remain usable. */
export async function voucherToken(id: string, secret: string): Promise<string> {
  if (!validBookingId(id)) throw new Error('Invalid reference');
  const signature = await crypto.subtle.sign('HMAC', await signingKey(secret), encoder.encode('voucher:v1:' + id));
  return Array.from(new Uint8Array(signature), byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function validVoucherToken(id: string, token: string, secret: string): Promise<boolean> {
  if (!validBookingId(id) || !/^[a-f0-9]{64}$/.test(token)) return false;
  try {
    const signature = Uint8Array.from(token.match(/../g)!, part => parseInt(part, 16));
    return crypto.subtle.verify('HMAC', await signingKey(secret), signature, encoder.encode('voucher:v1:' + id));
  } catch { return false; }
}

export async function privateRateKey(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

const guestFields = ['id', 'tripId', 'tripTitle', 'destination', 'date', 'tripStartTime', 'pickupTime', 'pickupSpot', 'assignedDriverOrGuide', 'guestName', 'guestCountry', 'guestLang', 'hotel', 'roomNumber', 'adults', 'children', 'infants', 'grossEur', 'paymentStatus', 'status'] as const;

export function guestVoucher(booking: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(guestFields.filter(key => key in booking && ['string', 'number', 'boolean'].includes(typeof booking[key])).map(key => [key, booking[key]]));
}
