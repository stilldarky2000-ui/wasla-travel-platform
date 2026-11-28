import {
  collection,
  doc,
  getDocsFromServer,
  runTransaction,
  serverTimestamp,
  type Firestore,
} from 'firebase/firestore';
import { APPROVED_CATALOG_TRIP_IDS } from './catalogReconciliation';
import {
  buildCatalogRestorationPlan,
  type CatalogRestorationEntry,
  type CatalogRestorationRecord,
  type CatalogRestorationStarter,
} from './catalogRestoration';

export interface CatalogRestorationSeed extends CatalogRestorationStarter {
  data: Record<string, unknown>;
}

export interface CatalogRestorationResult {
  restored: number;
  approved: number;
  present: number;
  missingIds: string[];
}

type AssertOwner = () => void;

function displayName(data: Record<string, unknown>, id: string): string {
  for (const candidate of [data.displayName, data.name]) {
    if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
    if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
      const localized = candidate as Record<string, unknown>;
      for (const value of [localized.en, localized.ar, localized.de, ...Object.values(localized)]) {
        if (typeof value === 'string' && value.trim()) return value.trim();
      }
    }
  }
  return id;
}

function validateSeeds(seeds: readonly CatalogRestorationSeed[]): Map<string, CatalogRestorationSeed> {
  // Validate the complete, fixed source catalog before any read or transaction.
  buildCatalogRestorationPlan([], seeds);
  const allowedIds = new Set<string>(APPROVED_CATALOG_TRIP_IDS);
  const byId = new Map(seeds.filter((seed) => allowedIds.has(seed.id)).map((seed) => [seed.id, seed]));
  for (const [id, seed] of byId) {
    if (!seed.data || seed.data.id !== id) {
      throw new Error(`Invalid canonical data for ${id}. No trips were restored.`);
    }
  }
  return byId;
}

function signature(entries: readonly CatalogRestorationEntry[]): string {
  return JSON.stringify([...entries]
    .sort((left, right) => left.id < right.id ? -1 : left.id > right.id ? 1 : 0)
    .map((entry) => [entry.id, entry.displayName, entry.exists, entry.currentApprovalStatusFingerprint]));
}

async function readCatalog(database: Firestore, assertOwner: AssertOwner): Promise<CatalogRestorationRecord[]> {
  assertOwner();
  const snapshot = await getDocsFromServer(collection(database, 'trips'));
  assertOwner();
  return snapshot.docs.map((document) => {
    const data = document.data();
    return {
      id: document.id,
      displayName: displayName(data, document.id),
      currentApprovalStatus: data.approvalStatus,
    };
  });
}

export async function previewCatalogRestoration(
  database: Firestore,
  seeds: readonly CatalogRestorationSeed[],
  assertOwner: AssertOwner
): Promise<CatalogRestorationEntry[]> {
  assertOwner();
  validateSeeds(seeds);
  return buildCatalogRestorationPlan(await readCatalog(database, assertOwner), seeds);
}

export async function confirmCatalogRestoration(
  database: Firestore,
  preview: readonly CatalogRestorationEntry[],
  seeds: readonly CatalogRestorationSeed[],
  assertOwner: AssertOwner
): Promise<CatalogRestorationResult> {
  assertOwner();
  const seedsById = validateSeeds(seeds);
  const references = APPROVED_CATALOG_TRIP_IDS.map((id) => doc(database, 'trips', id));
  let restoredIds: string[];
  try {
    restoredIds = await runTransaction(database, async (transaction) => {
      assertOwner();
      // Read every target before queuing any write. Firestore retries if a
      // missing document is concurrently created, so it cannot be overwritten.
      const snapshots = await Promise.all(references.map((reference) => transaction.get(reference)));
      assertOwner();
      const records: CatalogRestorationRecord[] = snapshots.filter((snapshot) => snapshot.exists()).map((snapshot) => {
        const data = snapshot.data()!;
        return {
          id: snapshot.id,
          displayName: displayName(data, snapshot.id),
          currentApprovalStatus: data.approvalStatus,
        };
      });
      const current = buildCatalogRestorationPlan(records, seeds);
      if (signature(preview) !== signature(current)) {
        throw new Error('The catalog changed after the restoration preview. Run a fresh preview before confirming.');
      }
      const missing = current.filter((entry) => !entry.exists);
      assertOwner();
      for (const entry of missing) {
        const seed = seedsById.get(entry.id)!;
        transaction.set(doc(database, 'trips', entry.id), {
          ...seed.data,
          id: entry.id,
          approvalStatus: 'Approved',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      return missing.map((entry) => entry.id);
    });
  } catch (error) {
    console.error('[Catalog Restoration] Transaction did not return a confirmed result.', error);
    const reason = error instanceof Error ? error.message : 'Restoration transaction failed.';
    throw new Error(`${reason} Refresh the restoration preview before retrying; do not assume an uncertain write failed.`);
  }
  console.info(`[Catalog Restoration] Restored ${restoredIds.length} missing catalog trips.`);
  console.table(restoredIds.map((id) => ({ id, displayName: seedsById.get(id)!.displayName, approvalStatus: 'Approved' })));
  try {
    const records = await readCatalog(database, assertOwner);
    const verified = buildCatalogRestorationPlan(records, seeds);
    const result: CatalogRestorationResult = {
      restored: restoredIds.length,
      approved: records.filter((record) => seedsById.has(record.id) && record.currentApprovalStatus === 'Approved').length,
      present: verified.filter((entry) => entry.exists).length,
      missingIds: verified.filter((entry) => !entry.exists).map((entry) => entry.id),
    };
    console.info('[Catalog Restoration] Server verification:', result);
    return result;
  } catch (error) {
    console.error('[Catalog Restoration] Post-write verification failed.', error);
    throw new Error(`The restoration transaction committed ${restoredIds.length} new trips, but the verification read failed. Refresh the preview to inspect the catalog; do not assume the write failed.`);
  }
}
