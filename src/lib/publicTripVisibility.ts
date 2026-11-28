export interface ApprovalAwareTrip {
  id: string;
  approvalStatus?: string | null;
}

export function isTripApprovedForStorefront(trip: ApprovalAwareTrip): boolean {
  return Boolean(trip.id) && trip.approvalStatus === 'Approved';
}

/**
 * Keep catalog enrichment separate from publication authority: starter data may
 * fill in approved Firestore records, but it must never add a listing of its own.
 */
export function keepOnlyFirestoreApprovedTrips<T extends ApprovalAwareTrip>(
  approvedRemoteTrips: readonly ApprovalAwareTrip[],
  mergedTrips: readonly T[]
): T[] {
  const approvedRemoteIds = new Set(
    approvedRemoteTrips.filter(isTripApprovedForStorefront).map((trip) => trip.id)
  );

  return mergedTrips.filter(
    (trip) => isTripApprovedForStorefront(trip) && approvedRemoteIds.has(trip.id)
  );
}
