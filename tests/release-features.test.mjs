import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { access, readFile } from 'node:fs/promises';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Run the real providers and their effects with isolated browser/React adapters.
// Firebase is never initialized and any attempted request is captured locally.
async function loadReleaseComponents() {
  const runtime = { effects: [], requests: [], intervals: [] };
  const result = await build({
    absWorkingDir: root,
    tsconfigRaw: { compilerOptions: { jsx: 'react' } },
    stdin: {
      contents: `
        export { WaslaMapsProvider } from './src/components/WaslaMapsProvider';
        export { ConversationPanel, ConversationWorkspace, OperationsInbox } from './src/components/conversations/ConversationPanel';
        export { RELEASE_FEATURES, assertReleaseFeatureEnabled } from './src/lib/releaseFeatures';
      `,
      resolveDir: root,
      loader: 'tsx',
    },
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'browser',
    jsx: 'transform',
    define: {
      'process.env.GOOGLE_MAPS_PLATFORM_KEY': '"configured-test-public-key"',
      'import.meta.env.VITE_GOOGLE_MAPS_API_KEY': '"configured-test-public-key"',
    },
    plugins: [{
      name: 'isolated-release-adapters',
      setup(builder) {
        builder.onResolve({ filter: /^react$/ }, () => ({ path: 'react', namespace: 'release-test' }));
        builder.onResolve({ filter: /\/apiAuth$/ }, () => ({ path: 'apiAuth', namespace: 'release-test' }));
        builder.onResolve({ filter: /WaslaMapsApiShell$/ }, () => ({ path: 'maps', namespace: 'release-test' }));
        builder.onResolve({ filter: /^\./ }, async args => {
          const base = path.isAbsolute(args.importer) ? path.dirname(args.importer) : root;
          const candidate = path.resolve(base, args.path);
          if (!candidate.startsWith(root + path.sep)) throw new Error('Test import outside project');
          const files = path.extname(candidate) ? [candidate] : [candidate + '.tsx', candidate + '.ts'];
          for (const filename of files) {
            try { await access(filename); return { path: filename, namespace: 'release-source' }; } catch {}
          }
          throw new Error('Missing release test source');
        });
        builder.onLoad({ filter: /.*/, namespace: 'release-source' }, async args => ({ contents: await readFile(args.path, 'utf8'), loader: args.path.endsWith('.tsx') ? 'tsx' : 'ts' }));
        builder.onLoad({ filter: /.*/, namespace: 'release-test' }, ({ path: modulePath }) => ({
          contents: modulePath === 'react' ? `
            export const useState = initial => [typeof initial === 'function' ? initial() : initial, () => {}];
            export const useEffect = effect => { __runtime.effects.push(effect); };
            export const useCallback = callback => callback;
            export const useRef = current => ({ current });
            export default {
              Fragment: 'Fragment',
              createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
              lazy: loader => ({ lazyLoader: loader }),
            };
          ` : modulePath === 'apiAuth'
            ? 'export const authFetch = (...args) => fetch(...args);'
            : 'export default function MapsShell() { throw new Error("Maps SDK must stay unmounted"); }',
          loader: 'js',
        }));
      },
    }],
  });
  const window = {
    location: { hash: '#conversationToken=test-only', search: '' },
    addEventListener() {},
    removeEventListener() {},
    setInterval(...args) { runtime.intervals.push(args); return 1; },
    clearInterval() {},
  };
  const request = async (...args) => {
    runtime.requests.push(args);
    throw new Error('Unexpected request from a disabled release feature');
  };
  const module = { exports: {} };
  new Function('__runtime', 'window', 'fetch', 'module', 'exports', result.outputFiles[0].text)(runtime, window, request, module, module.exports);
  return { ...module.exports, runtime, flushEffects() { runtime.effects.splice(0).forEach(effect => effect()); } };
}

test('hotel entry stays available without loading Maps or requesting config even when a key exists', async () => {
  const app = await loadReleaseComponents();
  const manualInput = { type: 'input', props: { name: 'hotel' } };
  const output = app.WaslaMapsProvider({ lang: 'en', children: manualInput });
  app.flushEffects();
  assert.equal(output.type, 'Fragment');
  assert.deepEqual(output.props.children, [manualInput]);
  assert.deepEqual(app.runtime.requests, []);
});

test('disabled website messages expose no launcher, API requests, or polling timers', async () => {
  const app = await loadReleaseComponents();
  assert.equal(app.ConversationWorkspace({ bookings: [], ar: false }), null);
  assert.equal(app.OperationsInbox({ bookings: [], ar: false }), null);
  const guest = app.ConversationPanel({ bookingId: 'WTTESTONLY', ar: false });
  app.flushEffects();
  assert.equal(guest.props.role, 'status');
  assert.match(guest.props.children.join(''), /unavailable in this release/);
  assert.deepEqual(app.runtime.requests, []);
  assert.deepEqual(app.runtime.intervals, []);
});
