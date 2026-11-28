import test from 'node:test';
import assert from 'node:assert/strict';
import { APPROVED_CATALOG_TRIP_IDS } from '../src/lib/catalogReconciliation.ts';
import {
  buildCatalogRestorationPlan,
  type CatalogRestorationRecord,
} from '../src/lib/catalogRestoration.ts';

const starters = () => [
  ...APPROVED_CATALOG_TRIP_IDS.map((id) => ({ id, displayName: `Canonical ${id}` })),
  { id: 'luxor-sunrise-balloon', displayName: 'Frozen balloon' },
  { id: 'hurghada-artisan-shopping-tour', displayName: 'Cancelled shopping tour' },
  { id: 'unlisted-future-starter', displayName: 'Unapproved future trip' },
];

// This is the exact five-document shape seen in the owner's live server dry run.
const liveFiveRecords = (): CatalogRestorationRecord[] => [
  { id: 'cairo-khan-el-khalili-nile-evening', displayName: 'Cancelled Cairo evening', currentApprovalStatus: 'Rejected' },
  { id: 'hurghada-artisan-shopping-tour', displayName: 'Cancelled shopping tour', currentApprovalStatus: 'Rejected' },
  { id: 'hurghada-old-town-marina-walk', displayName: 'Current marina title', currentApprovalStatus: 'Approved' },
  { id: 'hurghada-private-airport-transfer', displayName: 'Current transfer title', currentApprovalStatus: 'Approved' },
  { id: 'marsa-alam-abu-dabbab-turtles', displayName: 'Cancelled Abu Dabbab', currentApprovalStatus: 'Rejected' },
];

test('the observed five-document catalog previews exactly 19 missing approved trips', () => {
  const records = liveFiveRecords();
  const source = starters();
  const beforeRecords = structuredClone(records);
  const beforeSource = structuredClone(source);
  const plan = buildCatalogRestorationPlan(records, source);
  assert.equal(plan.length, 21);
  assert.equal(plan.filter((entry) => entry.action === 'restore').length, 19);
  assert.equal(plan.filter((entry) => entry.action === 'unchanged').length, 2);
  assert.deepEqual(plan.map((entry) => entry.id), [...APPROVED_CATALOG_TRIP_IDS]);
  assert.deepEqual(records, beforeRecords);
  assert.deepEqual(source, beforeSource);
  const missing = plan.find((entry) => entry.id === 'orange-bay-small-group');
  assert.equal(missing?.displayName, 'Canonical orange-bay-small-group');
  assert.equal(missing?.exists, false);
  assert.equal(missing?.currentApprovalStatus, '(missing document)');
  assert.equal(missing?.currentApprovalStatusFingerprint, 'document:missing');
});

test('restoration never includes the balloon, cancelled listings or unapproved starters', () => {
  const records = [
    ...liveFiveRecords(),
    { id: 'luxor-sunrise-balloon', displayName: 'Frozen balloon', currentApprovalStatus: 'Paused' },
  ];
  const plan = buildCatalogRestorationPlan(records, starters());
  const ids = new Set(plan.map((entry) => entry.id));
  for (const id of [
    'luxor-sunrise-balloon',
    'cairo-khan-el-khalili-nile-evening',
    'hurghada-artisan-shopping-tour',
    'marsa-alam-abu-dabbab-turtles',
    'unlisted-future-starter',
  ]) assert.equal(ids.has(id), false, id);
});

test('existing documents are unchanged even when their names or statuses differ from starter data', () => {
  const records = [
    { id: 'orange-bay-small-group', displayName: 'Owner-edited Orange Bay', currentApprovalStatus: 'Paused' },
    { id: 'dolphin-house-snorkeling', displayName: 'Owner-edited Dolphin House', currentApprovalStatus: 'Rejected' },
  ];
  const before = structuredClone(records);
  const plan = buildCatalogRestorationPlan(records, starters());
  for (const record of records) {
    const entry = plan.find((candidate) => candidate.id === record.id);
    assert.equal(entry?.exists, true);
    assert.equal(entry?.action, 'unchanged');
    assert.equal(entry?.displayName, record.displayName);
    assert.equal(entry?.currentApprovalStatus, record.currentApprovalStatus);
  }
  assert.deepEqual(records, before);
});

test('missing or duplicate canonical starter data fails closed before restoration', () => {
  const missingSource = starters().filter((entry) => entry.id !== 'orange-bay-small-group');
  assert.throws(() => buildCatalogRestorationPlan(liveFiveRecords(), missingSource), /orange-bay-small-group|missing|exactly/i);
  const duplicateSource = [...starters(), { id: 'orange-bay-small-group', displayName: 'Wrong duplicate' }];
  assert.throws(() => buildCatalogRestorationPlan(liveFiveRecords(), duplicateSource), /orange-bay-small-group|duplicate|exactly/i);
});

test('missing documents cannot alias existing documents with missing or malformed statuses', () => {
  const cases = [undefined, null, '', '(missing document)', { state: 'Approved' }];
  const plans = cases.map((currentApprovalStatus) => buildCatalogRestorationPlan([
    { id: 'orange-bay-small-group', displayName: 'Existing record', currentApprovalStatus },
  ], starters()));
  const fingerprints = plans.map((plan) => plan[0].currentApprovalStatusFingerprint);
  assert.equal(new Set(fingerprints).size, cases.length);
  assert.ok(plans.every((plan) => plan[0].exists && plan[0].action === 'unchanged'));
  assert.ok(fingerprints.every((value) => value !== 'document:missing'));
});

test('a full canonical catalog is idempotent and source order cannot change the restoration IDs', () => {
  const records = APPROVED_CATALOG_TRIP_IDS.map((id) => ({ id, displayName: id, currentApprovalStatus: 'Approved' }));
  const plan = buildCatalogRestorationPlan(records, starters().reverse());
  assert.ok(plan.every((entry) => entry.exists && entry.action === 'unchanged'));
  assert.deepEqual(plan.map((entry) => entry.id), [...APPROVED_CATALOG_TRIP_IDS]);
  assert.equal(buildCatalogRestorationPlan([], starters()).filter((entry) => entry.action === 'restore').length, 21);
});
