import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ROOTS = ['inputs', 'reference/assets', 'reference/dist', 'reference/src', 'scripts', 'tests'];
const EXTRA = ['index.html', 'reference/index.html', 'package.json', 'package-lock.json'];
const OUT = resolve(ROOT, 'docs/asset-manifest.json');

function licenseFor(path) {
  if (path.startsWith('reference/assets/fonts/') && /\.(woff2|ttf|otf)$/i.test(path)) return 'OFL-1.1 (third party; not relicensed)';
  if (path.startsWith('reference/assets/fonts/') && /LICENSE|OFL/i.test(path)) return 'OFL-1.1 licence text';
  if (path.startsWith('inputs/audio/') || path.startsWith('reference/dist/')) return 'CC-BY-4.0';
  if (path.startsWith('inputs/')) return 'CC-BY-4.0';
  if (path.startsWith('reference/assets/')) return 'CC-BY-4.0';
  if (path.startsWith('scripts/') || path.startsWith('tests/') || path.startsWith('reference/src/') || path === 'reference/index.html') return 'MIT';
  if (path === 'package.json' || path === 'package-lock.json') return 'MIT (metadata; dependency licences separate)';
  return 'see LICENSE files';
}

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const result = [];
  for (const entry of entries) {
    if (entry.name === '.DS_Store' || entry.name === 'node_modules') continue;
    const full = resolve(dir, entry.name);
    if (entry.isDirectory()) result.push(...await walk(full));
    else if (entry.isFile()) result.push(full);
  }
  return result;
}

const files = [];
for (const root of ROOTS) files.push(...await walk(resolve(ROOT, root)));
for (const file of EXTRA) files.push(resolve(ROOT, file));

const records = [];
for (const file of [...new Set(files)].sort()) {
  const data = await readFile(file);
  const path = relative(ROOT, file).replaceAll('\\', '/');
  records.push({
    path,
    bytes: data.length,
    sha256: createHash('sha256').update(data).digest('hex'),
    license: licenseFor(path),
  });
}

await mkdir(dirname(OUT), { recursive: true });
await writeFile(OUT, `${JSON.stringify({
  generator: 'scripts/build-manifest.mjs',
  note: 'SHA-256 of package files. node_modules and generated out/ are intentionally excluded; inputs/styleframes/ includes the 8 target frames.',
  roots: [...ROOTS, ...EXTRA],
  files: records,
}, null, 2)}\n`);
console.log(`Wrote ${relative(ROOT, OUT)} with ${records.length} files.`);
