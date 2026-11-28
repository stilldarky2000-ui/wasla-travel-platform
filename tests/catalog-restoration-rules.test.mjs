import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { transformSync } from 'esbuild';
import { initializeApp } from 'firebase/app';
import {
  collection, connectFirestoreEmulator, doc, getDocsFromServer, getFirestore,
  serverTimestamp, setDoc, setLogLevel, terminate,
} from 'firebase/firestore';
import { APPROVED_CATALOG_TRIP_IDS } from '../src/lib/catalogReconciliation.ts';
import {
  previewCatalogRestoration, confirmCatalogRestoration,
} from '../src/lib/catalogRestorationFirestore.ts';

// This suite can only reach a dedicated local emulator, never production.
if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8093') {
  throw new Error('Use the dedicated catalog-restoration emulator at 127.0.0.1:8093.');
}
const origin = 'http://127.0.0.1:8093';
const project = 'demo-wasla-catalog-restoration';
const database = `projects/${project}/databases/(default)`;
const documents = `${database}/documents`;
const root = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);

// Load the actual canonical catalog, stubbing only static image imports. Apply
// the production sanitizer verbatim so rich optional fields exercise Rules;
// hand-written minimal fixtures missed the 1000-expression regression.
const modules = new Map();
function loadCatalogModule(filename) {
  if (!path.extname(filename)) filename += '.ts';
  if (modules.has(filename)) return modules.get(filename).exports;
  if (/\.(?:jpe?g|png|webp|svg)$/.test(filename)) {
    return { __esModule: true, default: filename.replaceAll('\\', '/') };
  }
  const module = { exports: {} };
  modules.set(filename, module);
  const source = transformSync(readFileSync(filename, 'utf8'), { loader: 'ts', format: 'cjs' }).code;
  new Function('require', 'module', 'exports', source)(
    (id) => id.startsWith('.') ? loadCatalogModule(path.resolve(path.dirname(filename), id)) : require(id),
    module, module.exports,
  );
  return module.exports;
}
const catalog = loadCatalogModule(path.join(root, 'src/data/marketplaceData.ts'));
const hook = readFileSync(path.join(root, 'src/hooks/useWaslaFirebase.ts'), 'utf8');
const sanitizerStart = hook.indexOf('function stripUndefined');
const sanitizerEnd = hook.indexOf('function normalizeRemoteTripImages');
assert.ok(sanitizerStart >= 0 && sanitizerEnd > sanitizerStart, 'Production sanitizer must be located');
const sanitizerSource = transformSync(hook.slice(sanitizerStart, sanitizerEnd), { loader: 'ts', format: 'cjs' }).code;
const sanitizeTrip = new Function('catalog', `
  const { CATEGORY_FALLBACK_IMAGE, SITE_CONFIG, resolveBundledMediaUrl } = catalog;
  ${sanitizerSource}
  return sanitizeTripForFirestore;
`)(catalog);
const seeds = catalog.TRIPS.filter((trip) => APPROVED_CATALOG_TRIP_IDS.includes(trip.id)).map((trip) => ({
  id: trip.id, displayName: trip.name.en, data: sanitizeTrip({ ...trip, approvalStatus: 'Approved' }),
}));
assert.equal(seeds.length, 21);

const clients = [];
setLogLevel('silent');
function client(name, claims) {
  const app = initializeApp({ projectId: project, apiKey: 'emulator' }, name);
  const db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8093, claims ? { mockUserToken: claims } : undefined);
  clients.push(db);
  return db;
}
const owner = client('catalog-owner', { sub: 'owner-test', email: 'stilldarky2000@gmail.com', email_verified: true });
const visitor = client('catalog-visitor');
const unverified = client('catalog-unverified', { sub: 'unverified-test', email: 'stilldarky2000@gmail.com', email_verified: false });
const supplier = client('catalog-supplier', { sub: 'supplier-test', email: 'supplier@example.invalid', email_verified: true });
const assertOwner = () => {};

const existing = [
  { id: 'cairo-khan-el-khalili-nile-evening', approvalStatus: 'Rejected', ownerNotes: 'Keep rejected Cairo' },
  { id: 'hurghada-artisan-shopping-tour', approvalStatus: 'Rejected', ownerNotes: 'Keep rejected shopping' },
  { id: 'hurghada-old-town-marina-walk', approvalStatus: 'Approved', ownerNotes: 'Keep edited marina' },
  { id: 'hurghada-private-airport-transfer', approvalStatus: 'Approved', ownerNotes: 'Keep edited transfer' },
  { id: 'marsa-alam-abu-dabbab-turtles', approvalStatus: 'Rejected', ownerNotes: 'Keep rejected Abu Dabbab' },
];
const dataFor = (id, changes = {}) => ({
  ...structuredClone(seeds[0].data), id, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...changes,
});
const minimalDataFor = (id, changes = {}) => {
  const required = new Set([
    'id', 'name', 'category', 'destination', 'images', 'rating', 'reviewCount', 'duration', 'price',
    'shortDescription', 'highlights', 'included', 'pickup', 'supplierName', 'approvalStatus',
    'familyFriendly', 'womenFriendly', 'featured', 'createdAt', 'updatedAt',
  ]);
  return { ...Object.fromEntries(Object.entries(dataFor(id)).filter(([key]) => required.has(key))), ...changes };
};
const denied = (promise) => assert.rejects(promise, (error) => error.code === 'permission-denied');

test.before(async () => {
  const rules = readFileSync(path.join(root, 'firestore.rules'), 'utf8');
  const uploaded = await fetch(`${origin}/emulator/v1/projects/${project}:securityRules`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rules: { files: [{ name: 'firestore.rules', content: rules }] } }),
  });
  assert.equal(uploaded.status, 200, await uploaded.text());
  const cleared = await fetch(`${origin}/emulator/v1/${database}/documents`, { method: 'DELETE' });
  assert.equal(cleared.status, 200, await cleared.text());
  const writes = existing.map((record) => ({
    update: {
      name: `${documents}/trips/${record.id}`,
      fields: Object.fromEntries(Object.entries(record).map(([key, value]) => [key, { stringValue: value }])),
    },
  }));
  writes.push({ update: {
    name: `${documents}/staff_roles/supplier-test`,
    fields: { uid: { stringValue: 'supplier-test' }, role: { stringValue: 'supplier' }, status: { stringValue: 'Active' } },
  } });
  const seeded = await fetch(`${origin}/v1/${documents}:commit`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify({ writes }),
  });
  assert.equal(seeded.status, 200, await seeded.text());
});
test.after(async () => { await Promise.all(clients.map((db) => terminate(db))); });

test('real SDK atomically restores all 19 rich canonical trips and preserves existing documents', async (context) => {
  for (const level of ['info', 'table']) context.mock.method(console, level, () => {});
  const preview = await previewCatalogRestoration(owner, seeds, assertOwner);
  assert.equal(preview.filter((entry) => !entry.exists).length, 19);
  assert.equal((await getDocsFromServer(collection(owner, 'trips'))).size, 5, 'Preview must never create trips');
  const result = await confirmCatalogRestoration(owner, preview, seeds, assertOwner);
  assert.deepEqual(result, { restored: 19, approved: 21, present: 21, missingIds: [] });
  const snapshot = await getDocsFromServer(collection(owner, 'trips'));
  assert.equal(snapshot.size, 24);
  for (const record of existing) assert.deepEqual(snapshot.docs.find((document) => document.id === record.id).data(), record);
  for (const seed of seeds.filter((entry) => !existing.some((record) => record.id === entry.id))) {
    const { createdAt, updatedAt, ...data } = snapshot.docs.find((document) => document.id === seed.id).data();
    assert.deepEqual(data, seed.data, `Canonical content must be preserved: ${seed.id}`);
    assert.ok(createdAt.toMillis() > 0 && updatedAt.toMillis() > 0);
  }
  const nextPreview = await previewCatalogRestoration(owner, seeds, assertOwner);
  assert.deepEqual(await confirmCatalogRestoration(owner, nextPreview, seeds, assertOwner), {
    restored: 0, approved: 21, present: 21, missingIds: [],
  });
});

test('rich trip validation still rejects invalid fields, missing data, and unknown keys', async () => {
  const mutations = [
    (data) => { delete data.name; },
    (data) => { delete data.updatedAt; },
    (data) => { data.name.en = ''; },
    (data) => { data.name = 'invalid'; },
    (data) => { data.displayName = { en: 'English only' }; },
    (data) => { data.price = 0; },
    (data) => { data.rating = 6; },
    (data) => { data.minChildAge = 19; },
    (data) => { data.category = 'custom'; },
    (data) => { data.destination = 'invalid'; },
    (data) => { data.approvalStatus = 'invalid'; },
    (data) => { data.familyFriendly = 'true'; },
    (data) => { data.highlights = []; },
    (data) => { data.images = Array(21).fill('test.webp'); },
    (data) => { data.seoTitle = { en: '', de: '', fr: '' }; },
    (data) => { data.unknown = true; },
  ];
  for (const [index, mutate] of mutations.entries()) {
    const id = `invalid-rich-${index}`, data = dataFor(id);
    mutate(data);
    await denied(setDoc(doc(owner, 'trips', id), data));
  }
});

test('bounded text keeps UTF-16 limits, multiline text, and type checks', async () => {
  const cases = [
    ['ascii-boundary', 'a'.repeat(160), true],
    ['ascii-over', 'a'.repeat(161), false],
    ['emoji-boundary', '🌊'.repeat(80), true],
    ['emoji-over', '🌊'.repeat(81), false],
    ['mixed-boundary', '🌊'.repeat(79) + 'ab', true],
    ['newlines', 'Sea\nDesert\r\nCity', true],
    ['null', null, false],
    ['number', 8, false],
    ['list', ['text'], false],
    ['map', { text: 'text' }, false],
  ];
  for (const [label, value, allowed] of cases) {
    const id = `text-${label}`, data = dataFor(id);
    data.name.en = value;
    const write = setDoc(doc(owner, 'trips', id), data);
    if (allowed) await write;
    else await denied(write);
  }
});

test('public, unverified owner, and supplier cannot publish approved trips', async () => {
  for (const [index, db] of [visitor, unverified, supplier].entries()) {
    const id = `unauthorized-${index}`;
    await denied(setDoc(doc(db, 'trips', id), minimalDataFor(id, { supplierUid: 'supplier-test' })));
  }
  const id = 'supplier-pending';
  await setDoc(doc(supplier, 'trips', id), minimalDataFor(id, { approvalStatus: 'Pending', supplierUid: 'supplier-test' }));
});
