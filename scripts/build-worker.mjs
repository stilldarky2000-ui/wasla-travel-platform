import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = path.join(root, 'workers/api/src');
const destination = path.join(root, 'workers/api/dist');
// Load only this Worker's relative source imports. Besides rejecting accidental
// Node/server dependencies, this avoids walking inaccessible parent directories
// when bundling inside a restricted Windows workspace.
const result = await build({
  absWorkingDir: root,
  entryPoints: ['wasla-api-entry'],
  outfile: 'worker.js',
  bundle: true,
  platform: 'browser',
  format: 'esm',
  target: 'es2022',
  tsconfigRaw: { compilerOptions: { target: 'ES2022', useDefineForClassFields: true } },
  sourcemap: false,
  write: false,
  plugins: [{
    name: 'worker-local-source',
    setup(builder) {
      builder.onResolve({ filter: /.*/ }, args => {
        const filename = args.path === 'wasla-api-entry'
          ? path.join(source, 'index.ts')
          : path.resolve(path.dirname(args.importer), args.path + (path.extname(args.path) ? '' : '.ts'));
        if ((args.path !== 'wasla-api-entry' && !args.path.startsWith('.')) || !filename.startsWith(source + path.sep)) {
          throw new Error('Worker bundles may import only relative modules inside workers/api/src');
        }
        return { path: filename, namespace: 'wasla-worker' };
      });
      builder.onLoad({ filter: /.*/, namespace: 'wasla-worker' }, async args => ({ contents: await readFile(args.path, 'utf8'), loader: 'ts' }));
    },
  }],
  logLevel: 'info',
});
await mkdir(destination, { recursive: true });
await writeFile(path.join(destination, 'worker.js'), result.outputFiles[0].contents);
console.log('Built browser-only Worker bundle. No deploy command was run.');
