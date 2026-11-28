import {
  collection,
  getDocsFromServer,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import {
  buildCatalogReconciliationPlan,
  summarizeCatalogApprovalStatuses,
  type CatalogApprovalSummary,
  type CatalogReconciliationEntry,
  type CatalogReconciliationRecord,
} from './catalogReconciliation';

export interface CatalogReconciliationResult {
  changed: number;
  summary: CatalogApprovalSummary;
}

type AssertOwner = () => void;

function resolveDisplayName(data: Record<string, unknown>, id: string): string {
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

async function readCatalog(database: Firestore, assertOwner: AssertOwner) {
  assertOwner();
  const snapshot = await getDocsFromServer(collection(database, 'trips'));
  assertOwner();
  const records: CatalogReconciliationRecord[] = snapshot.docs.map((document) => {
    const data = document.data();
    return {
      // Firestore's document ID is authoritative, never the stored data.id.
      id: document.id,
      displayName: resolveDisplayName(data, document.id),
      currentApprovalStatus: data.approvalStatus,
    };
  });
  return { records, entries: buildCatalogReconciliationPlan(records), documents: snapshot.docs };
}

function previewSignature(entries: readonly CatalogReconciliationEntry[]): string {
  return JSON.stringify(
    [...entries]
      .sort((left, right) => left.id < right.id ? -1 : left.id > right.id ? 1 : 0)
      .map((entry) => [entry.id, entry.displayName, entry.currentApprovalStatusFingerprint])
  );
}

export async function previewCatalogReconciliation(
  database: Firestore,
  assertOwner: AssertOwner
): Promise<CatalogReconciliationEntry[]> {
  return (await readCatalog(database, assertOwner)).entries;
}

export async function confirmCatalogReconciliation(
  database: Firestore,
  preview: readonly CatalogReconciliationEntry[],
  assertOwner: AssertOwner
): Promise<CatalogReconciliationResult> {
  const current = await readCatalog(database, assertOwner);
  if (previewSignature(preview) !== previewSignature(current.entries)) {
    throw new Error('The catalog changed after the dry run. Run a fresh dry run before confirming.');
  }

  // Recompute the policy from the current document IDs. Requested target values
  // in the preview are never accepted as publication authority.
  const changes = current.entries.filter((entry) => entry.changeGroup !== 'unchanged');
  if (changes.length > 500) {
    throw new Error(
      `This reconciliation needs ${changes.length} updates, exceeding one atomic Firestore batch (500). No changes were written.`
    );
  }

  if (changes.length > 0) {
    const references = new Map(current.documents.map((document) => [document.id, document.ref]));
    const batch = writeBatch(database);
    for (const entry of changes) {
      const reference = references.get(entry.id);
      if (!reference) throw new Error('A previewed document is missing. Run a fresh dry run.');
      batch.update(reference, { approvalStatus: entry.targetApprovalStatus });
    }
    assertOwner();
    try {
      await batch.commit();
    } catch (error) {
      console.error('[Catalog Reconciliation] Batch commit could not be confirmed.', error);
      throw new Error(
        'The reconciliation batch failed or its result could not be confirmed. Refresh the dry run before retrying. No documents were deleted.'
      );
    }
    console.info(`[Catalog Reconciliation] Committed ${changes.length} approval status changes.`);
    console.table(changes.map((entry) => ({
      id: entry.id,
      displayName: entry.displayName,
      previousApprovalStatus: entry.currentApprovalStatus,
      approvalStatus: entry.targetApprovalStatus,
    })));
  } else {
    console.info('[Catalog Reconciliation] No approval status changes were needed.');
  }

  try {
    const verified = await readCatalog(database, assertOwner);
    const summary = summarizeCatalogApprovalStatuses(verified.records);
    console.info('[Catalog Reconciliation] Re-read summary:', summary);
    if (verified.entries.some((entry) => entry.changeGroup !== 'unchanged')) {
      console.warn('[Catalog Reconciliation] The re-read includes new or changed catalog statuses. Run a fresh dry run to inspect them.');
    }
    return { changed: changes.length, summary };
  } catch (error) {
    console.error('[Catalog Reconciliation] Post-write verification failed.', error);
    throw new Error(changes.length > 0
      ? `The batch committed ${changes.length} approval status changes, but the verification read failed. Refresh the dry run to inspect the current catalog; do not assume the write failed.`
      : 'No changes were written, but the verification read failed. Refresh the dry run to inspect the current catalog.');
  }
}
