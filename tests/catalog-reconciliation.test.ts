import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APPROVED_CATALOG_TRIP_IDS,
  buildCatalogReconciliationPlan,
  getCatalogApprovalStatus,
  summarizeCatalogApprovalStatuses,
} from '../src/lib/catalogReconciliation.ts';

const expectedApprovedIds = [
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
];

test('the fixed approved catalog contains exactly the 21 owner-specified IDs', () => {
  assert.equal(APPROVED_CATALOG_TRIP_IDS.length, 21);
  assert.equal(new Set(APPROVED_CATALOG_TRIP_IDS).size, 21);
  assert.deepEqual([...APPROVED_CATALOG_TRIP_IDS].sort(), expectedApprovedIds.sort());
  for (const id of expectedApprovedIds) {
    assert.equal(getCatalogApprovalStatus(id), 'Approved', id);
  }
});

test('the frozen balloon stays paused and all other IDs are rejected without name guessing', () => {
  assert.equal(getCatalogApprovalStatus('luxor-sunrise-balloon'), 'Paused');
  for (const id of [
    'shopping-tour-demo',
    'abu-dabbab-turtles',
    'khan-el-khalili-evening',
    'private-guide-listing',
    'supplier-submission-123',
    'unlisted-future-starter',
    'Orange-Bay-Small-Group',
    ' orange-bay-small-group',
    '__proto__',
    '',
  ]) {
    assert.equal(getCatalogApprovalStatus(id), 'Rejected', id);
  }
});

test('preview includes every input document and groups all changes before any mutation', () => {
  const input = [
    { id: 'orange-bay-small-group', displayName: 'Orange Bay', currentApprovalStatus: 'Pending' },
    { id: 'shopping-tour-demo', displayName: 'Stale Shopping', currentApprovalStatus: 'Approved' },
    { id: 'luxor-sunrise-balloon', displayName: 'Frozen Balloon', currentApprovalStatus: 'Approved' },
    { id: 'cairo-pyramids-gem-day', displayName: 'Cairo', currentApprovalStatus: 'Approved' },
    { id: 'previously-hidden', displayName: 'Hidden Demo', currentApprovalStatus: 'Rejected' },
  ];
  const original = structuredClone(input);
  const plan = buildCatalogReconciliationPlan(input);
  assert.equal(plan.length, input.length);
  assert.deepEqual(plan.map((entry) => [entry.id, entry.targetApprovalStatus, entry.changeGroup]), [
    ['orange-bay-small-group', 'Approved', 'willApprove'],
    ['shopping-tour-demo', 'Rejected', 'willHide'],
    ['luxor-sunrise-balloon', 'Paused', 'willHide'],
    ['cairo-pyramids-gem-day', 'Approved', 'unchanged'],
    ['previously-hidden', 'Rejected', 'unchanged'],
  ]);
  assert.deepEqual(plan.map((entry) => entry.displayName), input.map((entry) => entry.displayName));
  assert.deepEqual(plan.map((entry) => entry.currentApprovalStatus), input.map((entry) => entry.currentApprovalStatus));
  assert.deepEqual(input, original);
});

test('missing and malformed statuses are visible in preview and cannot count as approved', () => {
  const input = [
    { id: 'orange-bay-small-group', displayName: 'Real trip', currentApprovalStatus: undefined },
    { id: 'luxor-sunrise-balloon', displayName: 'Balloon', currentApprovalStatus: null },
    { id: 'empty-status', displayName: 'Empty', currentApprovalStatus: '' },
    { id: 'bad-number', displayName: 'Number', currentApprovalStatus: 7 },
    { id: 'bad-map', displayName: 'Map', currentApprovalStatus: { status: 'Approved' } },
    { id: 'bad-case', displayName: 'Case', currentApprovalStatus: 'approved' },
  ];
  const plan = buildCatalogReconciliationPlan(input);
  assert.deepEqual(plan.map((entry) => entry.currentApprovalStatus), [
    '(missing)', '(missing)', '(empty)', '7 (invalid)', '{"status":"Approved"} (invalid)', 'approved',
  ]);
  assert.deepEqual(plan.map((entry) => entry.changeGroup), [
    'willApprove', 'willHide', 'willHide', 'willHide', 'willHide', 'willHide',
  ]);
  assert.deepEqual(summarizeCatalogApprovalStatuses(input), {
    Approved: 0, Paused: 0, Rejected: 0, other: 6, total: 6,
  });
});

test('reapplying a completed reconciliation is unchanged and reports actual status totals', () => {
  const ids = [...APPROVED_CATALOG_TRIP_IDS, 'luxor-sunrise-balloon', 'cancelled-shopping', 'supplier-demo'];
  const reconciled = ids.map((id) => ({ id, displayName: id, currentApprovalStatus: getCatalogApprovalStatus(id) }));
  assert.ok(buildCatalogReconciliationPlan(reconciled).every((entry) => entry.changeGroup === 'unchanged'));
  assert.deepEqual(summarizeCatalogApprovalStatuses(reconciled), {
    Approved: 21, Paused: 1, Rejected: 2, other: 0, total: 24,
  });
  assert.deepEqual(buildCatalogReconciliationPlan([]), []);
  assert.deepEqual(summarizeCatalogApprovalStatuses([]), {
    Approved: 0, Paused: 0, Rejected: 0, other: 0, total: 0,
  });
});

test('preview fingerprints preserve raw status identity without display-label aliases', () => {
  const statuses = [undefined, null, '', '(missing)', '(empty)', 7, '7 (invalid)', { status: 'Approved' }];
  const plan = buildCatalogReconciliationPlan(statuses.map((currentApprovalStatus, index) => ({
    id: `invalid-${index}`,
    displayName: `Invalid ${index}`,
    currentApprovalStatus,
  })));
  assert.equal(new Set(plan.map((entry) => entry.currentApprovalStatusFingerprint)).size, statuses.length);
  const [first, second] = buildCatalogReconciliationPlan([
    { id: 'first', displayName: 'First', currentApprovalStatus: { a: 'Approved', b: ['Paused', null] } },
    { id: 'second', displayName: 'Second', currentApprovalStatus: { b: ['Paused', null], a: 'Approved' } },
  ]);
  assert.equal(first.currentApprovalStatusFingerprint, second.currentApprovalStatusFingerprint);
});
