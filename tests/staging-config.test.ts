import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadEnv } from 'vite';
import { loadFirebaseConfig } from '../src/lib/firebaseConfig.ts';
import { createFirebaseServices } from '../workers/api/src/firebase.ts';
import { createBookingService } from '../workers/api/src/bookings.ts';

const database = 'ai-studio-waslatravelhurgh-3fa1bc37-c47f-4aef-af93-bd53d7bb71d1';
test('staging build, Worker and rules deployment target the approved named database', () => {
  const env = loadEnv('staging', process.cwd(), 'VITE_');
  const config = loadFirebaseConfig(env);
  assert.equal(config.projectId, 'platinum-rarity-67k72');
  assert.equal(config.firestoreDatabaseId, database);
  assert.equal(env.VITE_TURNSTILE_SITE_KEY, '0x4AAAAAAGfDvJXL3rNiM5MM');
  const worker = readFileSync('workers/api/wrangler.toml', 'utf8');
  assert.ok(worker.includes(`FIREBASE_PROJECT_ID = "${config.projectId}"`));
  assert.ok(worker.includes(`FIRESTORE_DATABASE_ID = "${database}"`));
  const firebase = JSON.parse(readFileSync('firebase.json', 'utf8'));
  assert.equal(firebase.firestore.database, database);
  assert.equal(firebase.functions, undefined);
});
test('missing browser or Worker database never falls back to default or the old fixed config', () => {
  assert.throws(() => loadFirebaseConfig({}), /Missing public build setting/);
  assert.throws(() => createFirebaseServices({ FIREBASE_PROJECT_ID: 'demo-test', FIRESTORE_DATABASE_ID: '' }, { bootstrapOwnerEmail: 'owner@example.test' }), /configuration unavailable/);
  assert.throws(() => createBookingService({ FIREBASE_PROJECT_ID: 'demo-test', FIRESTORE_DATABASE_ID: '', APP_URL: 'https://example.test', VOUCHER_LINK_SECRET: '' }, {} as never), /SERVICE_UNAVAILABLE/);
});
