import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = path.join(root, 'dist');
const destination = path.join(root, 'cloudflare/pages/public');
await readFile(path.join(source, 'index.html'));
// Reuse requires a clean target to avoid shipping stale assets from a prior build.
try {
  if ((await readdir(destination)).length) throw new Error('Pages artifact exists. Remove only cloudflare/pages/public before preparing again.');
} catch (error) { if (error.code !== 'ENOENT') throw error; }
await mkdir(destination, { recursive: true });
await cp(source, destination, { recursive: true });
// Pages has a built-in SPA fallback when no top-level 404.html is present.
// API paths are owned by the separate Worker Routes, never a Pages rewrite.
const headersPath = path.join(destination, '_headers');
let existingHeaders = '';
try {
  existingHeaders = await readFile(headersPath, 'utf8');
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
const apiHeaders = '/api\n  Cache-Control: no-store\n/api/*\n  Cache-Control: no-store';
const combinedHeaders = [existingHeaders.trim(), apiHeaders].filter(Boolean).join('\n\n');
await writeFile(headersPath, `${combinedHeaders}\n`);
console.log('Prepared isolated Pages static artifact. No upload or deployment was performed.');
