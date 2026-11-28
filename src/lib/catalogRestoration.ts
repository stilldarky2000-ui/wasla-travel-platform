import {
  APPROVED_CATALOG_TRIP_IDS,
  buildCatalogReconciliationPlan,
} from './catalogReconciliation';

export interface CatalogRestorationRecord {
  id: string;
  displayName: string;
  currentApprovalStatus: unknown;
}

export interface CatalogRestorationStarter {
  id: string;
  displayName: string;
}

export interface CatalogRestorationEntry {
  id: string;
  displayName: string;
  exists: boolean;
  currentApprovalStatus: string;
  currentApprovalStatusFingerprint: string;
  action: 'restore' | 'unchanged';
}

/** A separate, explicit recovery plan; status reconciliation never creates trips. */
export function buildCatalogRestorationPlan(
  records: readonly CatalogRestorationRecord[],
  starters: readonly CatalogRestorationStarter[]
): CatalogRestorationEntry[] {
  const allowedIds = new Set<string>(APPROVED_CATALOG_TRIP_IDS);
  const startersById = new Map<string, CatalogRestorationStarter>();
  for (const starter of starters) {
    if (!allowedIds.has(starter.id)) continue;
    if (startersById.has(starter.id)) {
      throw new Error(`Duplicate canonical catalog trip: ${starter.id}. No trips were restored.`);
    }
    startersById.set(starter.id, starter);
  }
  for (const id of APPROVED_CATALOG_TRIP_IDS) {
    if (!startersById.has(id)) {
      throw new Error(`Missing canonical catalog trip: ${id}. No trips were restored.`);
    }
  }

  const existingById = new Map(
    buildCatalogReconciliationPlan(records).map((entry) => [entry.id, entry])
  );
  return APPROVED_CATALOG_TRIP_IDS.map((id) => {
    const existing = existingById.get(id);
    return {
      id,
      displayName: existing?.displayName || startersById.get(id)!.displayName || id,
      exists: Boolean(existing),
      currentApprovalStatus: existing?.currentApprovalStatus ?? '(missing document)',
      currentApprovalStatusFingerprint: existing
        ? `document:exists:${existing.currentApprovalStatusFingerprint}`
        : 'document:missing',
      action: existing ? 'unchanged' : 'restore',
    };
  });
}
