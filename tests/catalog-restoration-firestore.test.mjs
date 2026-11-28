import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { transform } from 'esbuild';
import { APPROVED_CATALOG_TRIP_IDS } from '../src/lib/catalogReconciliation.ts';

// Run the production service against an isolated Firestore adapter. No Firebase
// app is initialized, and the test module cannot reach a live database.
const moduleUrl = (source) => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const compile = async (source) => (await transform(source, { loader: 'ts', format: 'esm' })).code;
const policyUrl = moduleUrl(await compile(await readFile(new URL('../src/lib/catalogReconciliation.ts', import.meta.url), 'utf8')));
const planSource = (await readFile(new URL('../src/lib/catalogRestoration.ts', import.meta.url), 'utf8'))
  .replace(/from (['"])\.\/catalogReconciliation(?:\.ts)?\1/g, `from '${policyUrl}'`);
const planUrl = moduleUrl(await compile(planSource));
const firestoreUrl = moduleUrl(`
  const state = () => globalThis.__waslaCatalogRestorationFixture;
  const clone = value => value === undefined ? undefined : structuredClone(value);
  const find = (documents, id) => documents.find(document => document.id === id);
  export function collection(database, name) {
    if (name !== 'trips') throw new Error('Unexpected collection');
    return { database, name };
  }
  export function doc(...args) {
    const id = args.at(-1);
    return { id, path: 'trips/' + id };
  }
  export function serverTimestamp() { return { __testServerTimestamp: true }; }
  export async function getDocsFromServer() {
    const current = state();
    current.serverReads += 1;
    current.beforeServerRead?.(current.serverReads);
    if (current.failServerReadAt === current.serverReads) throw new Error('Simulated server read failure');
    return { docs: current.documents.map(({ id, data }) => ({ id, data: () => clone(data), ref: { id } })) };
  }
  export async function runTransaction(database, callback) {
    const current = state();
    current.transactions += 1;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const snapshot = clone(current.documents);
      const reads = [];
      const pending = [];
      const transaction = {
        async get(ref) {
          if (pending.length) throw new Error('Firestore transaction read after write');
          reads.push(ref.id);
          current.events.push({ type: 'read', id: ref.id, attempt });
          current.onTransactionRead?.(ref.id, reads.length, attempt);
          const record = find(snapshot, ref.id);
          return { id: ref.id, exists: () => Boolean(record), data: () => clone(record?.data), ref };
        },
        set(ref, data) {
          current.events.push({ type: 'write', id: ref.id, attempt });
          pending.push({ id: ref.id, data: clone(data) });
        },
        update() { throw new Error('Restoration must not update an existing trip'); },
        delete() { throw new Error('Restoration must not delete a trip'); },
      };
      const result = await callback(transaction);
      current.beforeCommit?.(attempt);
      const conflict = reads.some(id => JSON.stringify(find(snapshot, id)) !== JSON.stringify(find(current.documents, id)));
      if (conflict) {
        if (attempt === 0) continue;
        throw new Error('Transaction conflict');
      }
      if (current.failCommit) throw new Error('Simulated transaction commit failure');
      for (const operation of pending) {
        const existing = find(current.documents, operation.id);
        if (existing) existing.data = clone(operation.data);
        else current.documents.push(clone(operation));
        current.writes.push(clone(operation));
      }
      return result;
    }
  }
`);
const serviceSource = (await readFile(new URL('../src/lib/catalogRestorationFirestore.ts', import.meta.url), 'utf8'))
  .replace(/from (['"])firebase\/firestore\1/g, `from '${firestoreUrl}'`)
  .replace(/from (['"])\.\/catalogRestoration(?:\.ts)?\1/g, `from '${planUrl}'`)
  .replace(/from (['"])\.\/catalogReconciliation(?:\.ts)?\1/g, `from '${policyUrl}'`);
assert.equal(serviceSource.includes("from 'firebase/firestore'"), false, 'Live Firebase imports must be replaced');
assert.equal(serviceSource.includes('from "firebase/firestore"'), false, 'Live Firebase imports must be replaced');
const service = await import(moduleUrl(await compile(serviceSource)));
const database = {};
const owner = () => {};

const starterData = () => APPROVED_CATALOG_TRIP_IDS.map((id, index) => ({
  id,
  displayName: `Canonical ${id}`,
  data: {
    id,
    name: { en: `Canonical ${id}`, ar: `رحلة ${index}` },
    price: 30 + index,
    images: [`/assets/${id}.webp`],
    description: { en: `Original copy ${id}` },
    approvalStatus: 'Approved',
  },
}));
const liveFive = () => [
  { id: 'cairo-khan-el-khalili-nile-evening', data: { name: 'Cancelled Cairo evening', approvalStatus: 'Rejected', price: 42 } },
  { id: 'hurghada-artisan-shopping-tour', data: { name: 'Cancelled shopping tour', approvalStatus: 'Rejected', images: ['keep-shopping.jpg'] } },
  { id: 'hurghada-old-town-marina-walk', data: { name: { en: 'Owner-edited marina' }, approvalStatus: 'Approved', price: 24, images: ['keep-marina.jpg'] } },
  { id: 'hurghada-private-airport-transfer', data: { name: 'Owner-edited transfer', approvalStatus: 'Approved', price: 18, extra: 'keep this' } },
  { id: 'marsa-alam-abu-dabbab-turtles', data: { name: 'Cancelled Abu Dabbab', approvalStatus: 'Rejected', price: 49 } },
];
function reset(context, documents = liveFive(), extra = {}) {
  const state = { documents: structuredClone(documents), serverReads: 0, transactions: 0, writes: [], events: [], logs: [], ...extra };
  globalThis.__waslaCatalogRestorationFixture = state;
  for (const level of ['info', 'table', 'warn', 'error']) {
    context.mock.method(console, level, (...args) => state.logs.push({ level, args }));
  }
  return state;
}

test('restoration preview reads all trips but queues no write and identifies the missing 19', async (context) => {
  const state = reset(context);
  const preview = await service.previewCatalogRestoration(database, starterData(), owner);
  assert.equal(preview.length, 21);
  assert.equal(preview.filter(entry => entry.action === 'restore').length, 19);
  assert.equal(state.serverReads, 1);
  assert.equal(state.transactions, 0);
  assert.equal(state.writes.length, 0);
});

test('confirmation restores exactly 19 canonical documents and preserves every existing field', async (context) => {
  const state = reset(context);
  const existing = structuredClone(state.documents);
  const seeds = starterData();
  const preview = await service.previewCatalogRestoration(database, seeds, owner);
  const result = await service.confirmCatalogRestoration(database, preview, seeds, owner);
  assert.deepEqual(result, { restored: 19, approved: 21, present: 21, missingIds: [] });
  assert.equal(state.writes.length, 19);
  assert.equal(state.documents.length, 24);
  for (const document of existing) assert.deepEqual(state.documents.find(entry => entry.id === document.id), document);
  for (const document of state.writes) {
    const seed = seeds.find(entry => entry.id === document.id);
    assert.ok(seed, document.id);
    const { createdAt, updatedAt, ...data } = document.data;
    assert.deepEqual(data, seed.data);
    assert.equal(data.approvalStatus, 'Approved');
  }
  assert.equal(state.documents.some(document => document.id === 'luxor-sunrise-balloon'), false);
  const firstWrite = state.events.findIndex(event => event.type === 'write');
  assert.equal(firstWrite, 21, 'Every canonical document must be read before any transaction write');
  assert.ok(state.events.slice(firstWrite).every(event => event.type === 'write'));
  assert.ok(state.serverReads >= 2, 'The collection must be re-read after committing');
  assert.ok(state.logs.some(log => log.level === 'table'));
});

test('a newly present trip invalidates an old preview and cannot be overwritten', async (context) => {
  const state = reset(context);
  const seeds = starterData();
  const preview = await service.previewCatalogRestoration(database, seeds, owner);
  const concurrent = { id: 'orange-bay-small-group', data: { name: 'Concurrent owner edit', approvalStatus: 'Paused', price: 999 } };
  state.documents.push(structuredClone(concurrent));
  await assert.rejects(() => service.confirmCatalogRestoration(database, preview, seeds, owner), /changed|fresh|preview/i);
  assert.equal(state.writes.length, 0);
  assert.deepEqual(state.documents.find(document => document.id === concurrent.id), concurrent);
});

test('a concurrent create between transaction reads and commit retries without clobbering it', async (context) => {
  const state = reset(context);
  const seeds = starterData();
  const preview = await service.previewCatalogRestoration(database, seeds, owner);
  const concurrent = { id: 'orange-bay-small-group', data: { name: 'Concurrent create', approvalStatus: 'Rejected', images: ['owner-original.jpg'] } };
  state.beforeCommit = attempt => { if (attempt === 0) state.documents.push(structuredClone(concurrent)); };
  await assert.rejects(() => service.confirmCatalogRestoration(database, preview, seeds, owner), /changed|fresh|preview/i);
  assert.equal(state.writes.length, 0);
  assert.deepEqual(state.documents.find(document => document.id === concurrent.id), concurrent);
});

test('owner access is required for preview and rechecked after transaction reads', async (context) => {
  const state = reset(context);
  const denied = () => { throw new Error('Owner access changed'); };
  await assert.rejects(() => service.previewCatalogRestoration(database, starterData(), denied), /Owner access changed/);
  assert.equal(state.serverReads, 0);
  const seeds = starterData();
  const preview = await service.previewCatalogRestoration(database, seeds, owner);
  let access = true;
  state.onTransactionRead = (_id, count) => { if (count === 21) access = false; };
  await assert.rejects(() => service.confirmCatalogRestoration(database, preview, seeds, () => {
    if (!access) throw new Error('Owner access changed');
  }), /Owner access changed/);
  assert.equal(state.writes.length, 0);
});

test('a complete approved catalog is a no-op while existing paused/rejected documents stay unchanged', async (context) => {
  const documents = starterData().map(seed => ({ id: seed.id, data: structuredClone(seed.data) }));
  documents[0].data.approvalStatus = 'Paused';
  documents[1].data.approvalStatus = 'Rejected';
  const state = reset(context, documents);
  const before = structuredClone(documents);
  const seeds = starterData();
  const preview = await service.previewCatalogRestoration(database, seeds, owner);
  const result = await service.confirmCatalogRestoration(database, preview, seeds, owner);
  assert.deepEqual(result, { restored: 0, approved: 19, present: 21, missingIds: [] });
  assert.equal(state.writes.length, 0);
  assert.deepEqual(state.documents, before);
});

test('verification reports actual canonical status totals rather than assuming all creations stayed approved', async (context) => {
  const state = reset(context);
  const seeds = starterData();
  const preview = await service.previewCatalogRestoration(database, seeds, owner);
  state.beforeServerRead = () => {
    if (state.writes.length) state.documents.find(document => document.id === 'orange-bay-small-group').data.approvalStatus = 'Paused';
  };
  const result = await service.confirmCatalogRestoration(database, preview, seeds, owner);
  assert.equal(result.restored, 19);
  assert.equal(result.approved, 20);
  assert.equal(result.present, 21);
  assert.deepEqual(result.missingIds, []);
});

test('a failed transaction cannot report a completed restoration or apply partial writes', async (context) => {
  const state = reset(context, liveFive(), { failCommit: true });
  const seeds = starterData();
  const before = structuredClone(state.documents);
  const preview = await service.previewCatalogRestoration(database, seeds, owner);
  await assert.rejects(() => service.confirmCatalogRestoration(database, preview, seeds, owner));
  assert.deepEqual(state.documents, before);
  assert.equal(state.writes.length, 0);
});

test('post-commit read failure clearly distinguishes a committed restoration from a failed write', async (context) => {
  const state = reset(context);
  const seeds = starterData();
  const preview = await service.previewCatalogRestoration(database, seeds, owner);
  state.beforeServerRead = () => { if (state.writes.length) throw new Error('Verification unavailable'); };
  await assert.rejects(() => service.confirmCatalogRestoration(database, preview, seeds, owner), /committed|restored|created/i);
  assert.equal(state.writes.length, 19);
});
