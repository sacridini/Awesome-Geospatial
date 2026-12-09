// Walks dist/**/*.html and checks internal links: every href/src under the base must resolve to a file in dist,
// fragments must exist in the target page, and nothing may start with "/" without the base.
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = '/Awesome-Geospatial/';
const DIST = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'dist');

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)]);
}

const htmlFiles = walk(DIST).filter((f) => f.endsWith('.html'));
const idCache = new Map();
function idsOf(file) {
  if (!idCache.has(file)) {
    const html = readFileSync(file, 'utf8');
    idCache.set(file, new Set([...html.matchAll(/\sid="([^"]*)"/g)].map((m) => m[1])));
  }
  return idCache.get(file);
}

function resolveTarget(path) {
  const rel = decodeURIComponent(path.slice(BASE.length));
  const p = join(DIST, rel);
  if (rel === '' || rel.endsWith('/')) return existsSync(join(p, 'index.html')) ? join(p, 'index.html') : null;
  if (existsSync(p) && statSync(p).isFile()) return p;
  if (existsSync(join(p, 'index.html'))) return join(p, 'index.html');
  return null;
}

let checked = 0;
const problems = [];
for (const file of htmlFiles) {
  const html = readFileSync(file, 'utf8');
  const where = file.slice(DIST.length + 1).replaceAll('\\', '/');
  for (const m of html.matchAll(/\s(href|src)="([^"]*)"/g)) {
    const url = m[2].replaceAll('&amp;', '&');
    if (/^(https?:|mailto:|data:|tel:)/.test(url) || url.startsWith('#') || url === '') continue;
    if (url.startsWith('//')) { problems.push(`${where}: protocol-relative URL ${url}`); continue; }
    if (url.startsWith('/') && !url.startsWith(BASE)) { problems.push(`${where}: missing base: ${url}`); continue; }
    if (!url.startsWith('/')) { problems.push(`${where}: relative URL ${url}`); continue; }
    checked++;
    const [pathAndQuery, frag] = url.split('#');
    const path = pathAndQuery.split('?')[0];
    const target = resolveTarget(path);
    if (!target) { problems.push(`${where}: broken link ${url}`); continue; }
    if (frag && target.endsWith('.html') && !idsOf(target).has(decodeURIComponent(frag))) {
      problems.push(`${where}: missing fragment #${frag} in ${path}`);
    }
  }
}

console.log(`${htmlFiles.length} HTML files, ${checked} internal links checked`);
if (problems.length) {
  const uniq = [...new Set(problems)];
  console.error(`${uniq.length} problem(s):`);
  for (const p of uniq.slice(0, 50)) console.error('  ' + p);
  process.exit(1);
}
console.log('0 broken links');
