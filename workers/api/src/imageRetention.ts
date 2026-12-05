import { cairoDate, type LifecycleFirebase } from './lifecycleEmails';

/** Days after the trip date that a stored passport/booking image is deleted. */
export const IMAGE_RETENTION_DAYS = 3;

/**
 * Deletes passport images (bookings.locationImageUrl) once the trip is IMAGE_RETENTION_DAYS or more days in the past.
 * Counted from the trip date, not the upload, so the image is still there when the permit needs it.
 * Bookings without a valid trip date are left alone. Runs with the Worker's own access, so locked (Completed/Refunded) bookings are cleaned too.
 */
export async function runImageRetention(firebase: Pick<LifecycleFirebase, 'firestoreRequest'>, dependencies: { now?: () => number; root?: string } = {}): Promise<{ imagesDeleted: number; failed: number }> {
  const now = (dependencies.now || Date.now)();
  const cutoff = cairoDate(now, -IMAGE_RETENTION_DAYS);
  const summary = { imagesDeleted: 0, failed: 0 };
  const response = await firebase.firestoreRequest(':runQuery', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ structuredQuery: {
    from: [{ collectionId: 'bookings' }], where: { fieldFilter: { field: { fieldPath: 'locationImageUrl' }, op: 'GREATER_THAN', value: { stringValue: '' } } }, limit: 500,
  } }) });
  if (!response.ok) { summary.failed++; return summary; }
  const rows: unknown = await response.json();
  if (!Array.isArray(rows)) { summary.failed++; return summary; }
  for (const row of rows) {
    const doc = row && typeof row === 'object' && 'document' in row && row.document && typeof row.document === 'object' ? row.document as { name?: unknown; fields?: Record<string, { stringValue?: string }> } : null;
    if (!doc || typeof doc.name !== 'string') continue;
    const date = doc.fields?.date?.stringValue || '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > cutoff) continue;
    const commit = await firebase.firestoreRequest(':commit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ writes: [{
      update: { name: doc.name, fields: { locationImageUrl: { stringValue: '' } } },
      updateMask: { fieldPaths: ['locationImageUrl'] }, currentDocument: { exists: true },
      updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
    }] }) });
    if (commit.ok) summary.imagesDeleted++; else summary.failed++;
  }
  return summary;
}
