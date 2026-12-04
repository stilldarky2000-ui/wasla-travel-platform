import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createApi, type Env } from '../workers/api/src/index.ts';

test('prepared same-domain API routes are owned by Worker before Pages SPA fallback', async () => {
  const worker = readFileSync('workers/api/wrangler.toml', 'utf8');
  for (const route of ['staging.waslatravel.com/api/*', 'staging.waslatravel.com/api']) assert.ok(worker.includes(`pattern = "${route}"`));
  assert.ok(worker.includes('APP_URL = "https://staging.waslatravel.com"'));
  assert.ok(worker.includes('workers_dev = false'));
  const api = createApi();
  const limiter = { async limit() { return { success: true }; } };
  const env: Env = { API_RATE_LIMITER: limiter, BOOKING_RATE_LIMITER: limiter,
    APP_URL: 'https://staging.waslatravel.com', VOUCHER_LINK_SECRET: 'local-test-only'.repeat(4),
    FIREBASE_PROJECT_ID: 'demo-cloudflare-config', FIRESTORE_DATABASE_ID: 'named-db', BOOTSTRAPPED_OWNER_EMAIL: 'owner@example.test' };
  for (const pathname of ['/api', '/api/missing', '/api/bookings/unknown']) {
    const response = await api.fetch(new Request('https://staging.waslatravel.com' + pathname), env);
    assert.equal(response.status, 404);
    assert.ok(response.headers.get('Content-Type')?.includes('application/json'));
  }
});
test('Pages artifact is static and isolated from the retained Firebase Functions directory', () => {
  const config = readFileSync('cloudflare/pages/wrangler.toml', 'utf8');
  assert.ok(config.includes('pages_build_output_dir = "./public"'));
  assert.equal(existsSync('cloudflare/pages/functions'), false);
  assert.equal(existsSync('cloudflare/pages/public/functions'), false);
  assert.equal(existsSync('cloudflare/pages/public/_worker.js'), false);
  const firebase = JSON.parse(readFileSync('firebase.json', 'utf8'));
  assert.equal(firebase.functions, undefined);
  assert.ok(!JSON.stringify(firebase).includes('run.app'));
});
