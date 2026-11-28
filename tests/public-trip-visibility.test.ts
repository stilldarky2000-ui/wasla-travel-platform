import test from 'node:test';
import assert from 'node:assert/strict';
import { keepOnlyFirestoreApprovedTrips, isTripApprovedForStorefront } from '../src/lib/publicTripVisibility.ts';

test('storefront requires an explicit Approved status', () => {
  assert.equal(isTripApprovedForStorefront({ id: 'approved', approvalStatus: 'Approved' }), true);
  assert.equal(isTripApprovedForStorefront({ id: 'missing' }), false);
  assert.equal(isTripApprovedForStorefront({ id: 'pending', approvalStatus: 'Pending' }), false);
  assert.equal(isTripApprovedForStorefront({ id: '', approvalStatus: 'Approved' }), false);
  assert.equal(isTripApprovedForStorefront({ id: 'paused', approvalStatus: 'Paused' }), false);
  assert.equal(isTripApprovedForStorefront({ id: 'rejected', approvalStatus: 'Rejected' }), false);
});

test('starter catalog enrichment cannot republish absent, paused, or rejected trips', () => {
  const remoteTrips = [
    { id: 'approved', approvalStatus: 'Approved' },
    { id: 'paused', approvalStatus: 'Paused' },
    { id: 'rejected', approvalStatus: 'Rejected' },
  ];
  const mergedTrips = [
    { id: 'approved', approvalStatus: 'Approved', name: 'Enriched approved starter' },
    { id: 'paused', approvalStatus: 'Paused', name: 'Paused starter' },
    { id: 'rejected', approvalStatus: 'Rejected', name: 'Rejected starter' },
    { id: 'absent', name: 'Bundled starter with no Firestore record' },
    { id: 'custom', approvalStatus: 'Approved', name: 'Not present in approved query' },
  ];

  assert.deepEqual(keepOnlyFirestoreApprovedTrips(remoteTrips, mergedTrips), [mergedTrips[0]]);
  assert.deepEqual(keepOnlyFirestoreApprovedTrips([], mergedTrips), []);
});

test('remote approval wins over stale or misclassified enriched content', () => {
  const remoteTrips = [
    { id: 'paused', approvalStatus: 'Paused' },
    { id: 'pending', approvalStatus: 'Pending' },
    { id: 'legacy' },
    { id: 'approved', approvalStatus: 'Approved' },
  ];
  const staleEnrichment = remoteTrips.map((trip) => ({ ...trip, approvalStatus: 'Approved' }));
  assert.deepEqual(keepOnlyFirestoreApprovedTrips(remoteTrips, staleEnrichment), [staleEnrichment[3]]);
});

test('a subsequent empty/deleted catalog cannot reuse a previous approved listing', () => {
  const previous = [{ id: 'removed', approvalStatus: 'Approved' }];
  assert.deepEqual(keepOnlyFirestoreApprovedTrips(previous, previous), previous);
  assert.deepEqual(keepOnlyFirestoreApprovedTrips([], previous), []);
  assert.deepEqual(
    keepOnlyFirestoreApprovedTrips([{ id: 'removed', approvalStatus: 'Rejected' }], previous),
    []
  );
});
