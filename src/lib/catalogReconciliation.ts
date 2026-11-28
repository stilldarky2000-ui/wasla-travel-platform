// This is the owner's fixed reconciliation list, not the full starter catalog.
// New or leftover document IDs must remain hidden until deliberately approved.
export const APPROVED_CATALOG_TRIP_IDS = [
  'orange-bay-small-group',
  'dolphin-house-snorkeling',
  'paradise-island-premium',
  'hula-hula-island',
  'hurghada-private-speed-boat',
  'sahl-hasheesh-beach-dive',
  'hurghada-diving-snorkeling-boat',
  'luxor-valley-small-van',
  'eastern-desert-sunset-safari',
  'hurghada-super-safari',
  'hurghada-star-gazing-jeep',
  'sahl-hasheesh-horse-swim',
  'hurghada-horse-photoshoot-session',
  'hurghada-flying-dress-photoshoot',
  'hurghada-horse-carriage-sea-ride',
  'hurghada-camel-ride-beach',
  'marsa-alam-samadai-dolphin-house',
  'marsa-alam-mubarak-turtles',
  'hurghada-old-town-marina-walk',
  'cairo-pyramids-gem-day',
  'hurghada-private-airport-transfer',
] as const;

export type CatalogApprovalStatus = 'Approved' | 'Paused' | 'Rejected';
export type CatalogReconciliationGroup = 'willApprove' | 'willHide' | 'unchanged';

export interface CatalogReconciliationRecord {
  id: string;
  displayName: string;
  currentApprovalStatus: unknown;
}

export interface CatalogReconciliationEntry {
  id: string;
  displayName: string;
  currentApprovalStatus: string;
  currentApprovalStatusFingerprint: string;
  targetApprovalStatus: CatalogApprovalStatus;
  changeGroup: CatalogReconciliationGroup;
}

export interface CatalogApprovalSummary {
  Approved: number;
  Paused: number;
  Rejected: number;
  other: number;
  total: number;
}

const approvedTripIds = new Set<string>(APPROVED_CATALOG_TRIP_IDS);

export function getCatalogApprovalStatus(id: string): CatalogApprovalStatus {
  if (approvedTripIds.has(id)) return 'Approved';
  if (id === 'luxor-sunrise-balloon') return 'Paused';
  return 'Rejected';
}

function formatCurrentApprovalStatus(value: unknown): string {
  if (value === undefined || value === null) return '(missing)';
  if (typeof value === 'string') return value || '(empty)';
  try {
    return `${JSON.stringify(value) ?? String(value)} (invalid)`;
  } catch {
    return '(invalid)';
  }
}

function fingerprintCurrentApprovalStatus(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) {
    return `array:[${value.map(fingerprintCurrentApprovalStatus).join(',')}]`;
  }
  if (typeof value === 'object') {
    const fields = Object.entries(value)
      .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
      .map(([key, entry]) => `${JSON.stringify(key)}:${fingerprintCurrentApprovalStatus(entry)}`);
    return `object:{${fields.join(',')}}`;
  }
  if (typeof value === 'string') return `string:${JSON.stringify(value)}`;
  if (typeof value === 'number' && Object.is(value, -0)) return 'number:-0';
  return `${typeof value}:${String(value)}`;
}

export function buildCatalogReconciliationPlan(
  records: readonly CatalogReconciliationRecord[]
): CatalogReconciliationEntry[] {
  return records.map((record) => {
    const targetApprovalStatus = getCatalogApprovalStatus(record.id);
    const changeGroup: CatalogReconciliationGroup =
      record.currentApprovalStatus === targetApprovalStatus
        ? 'unchanged'
        : targetApprovalStatus === 'Approved'
          ? 'willApprove'
          : 'willHide';
    return {
      id: record.id,
      displayName: record.displayName,
      currentApprovalStatus: formatCurrentApprovalStatus(record.currentApprovalStatus),
      currentApprovalStatusFingerprint: fingerprintCurrentApprovalStatus(record.currentApprovalStatus),
      targetApprovalStatus,
      changeGroup,
    };
  });
}

export function summarizeCatalogApprovalStatuses(
  records: readonly { currentApprovalStatus: unknown }[]
): CatalogApprovalSummary {
  const summary: CatalogApprovalSummary = {
    Approved: 0,
    Paused: 0,
    Rejected: 0,
    other: 0,
    total: records.length,
  };
  for (const record of records) {
    const status = record.currentApprovalStatus;
    if (status === 'Approved' || status === 'Paused' || status === 'Rejected') {
      summary[status] += 1;
    } else {
      summary.other += 1;
    }
  }
  return summary;
}
