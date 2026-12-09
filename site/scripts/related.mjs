import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname } from 'node:path';
import { PARSED_PATH, GITHUB_CACHE_PATH, ENTRIES_PATH } from './lib/paths.mjs';

const STOP = new Set(('a an and are as at be by for from has have in into is it its of on or that the this to with was were will '
  + 'can using use used uses based via not no but also etc their they than then these those such more most other any all each '
  + 'your you our we which who whose what when where how new one two simple easy fast tool tools library libraries package '
  + 'software application applications project framework api written implementation implementations provides provide allows '
  + 'allow support supports open source free set collection set').split(/\s+/));

function tokens(e) {
  const text = `${e.name} ${e.description}`.toLowerCase()
    .replace(/\]\([^)]*\)/g, ' ').replace(/https?:\/\/\S+/g, ' ').replace(/[`*_\[\]()]/g, ' ');
  return (text.match(/[a-z0-9][a-z0-9+#.-]*[a-z0-9+#]|[a-z0-9]/g) ?? [])
    .map((t) => t.replace(/^[.-]+|[.-]+$/g, ''))
    .filter((t) => t.length >= 2 && !STOP.has(t) && !/^\d+$/.test(t));
}

const THRESHOLD = 0.12;
const MAX_RELATED = 6;

const t0 = performance.now();
const parsed = JSON.parse(readFileSync(PARSED_PATH, 'utf8'));
const cache = existsSync(GITHUB_CACHE_PATH) ? JSON.parse(readFileSync(GITHUB_CACHE_PATH, 'utf8')) : {};
const { entries, sections } = parsed;
const n = entries.length;

// TF-IDF
const docs = entries.map(tokens);
const df = new Map();
for (const d of docs) for (const t of new Set(d)) df.set(t, (df.get(t) ?? 0) + 1);
const vecs = docs.map((d) => {
  const tf = new Map();
  for (const t of d) tf.set(t, (tf.get(t) ?? 0) + 1);
  const v = new Map();
  let norm = 0;
  for (const [t, c] of tf) {
    const w = (1 + Math.log(c)) * Math.log((n + 1) / (df.get(t) + 1) + 1);
    v.set(t, w); norm += w * w;
  }
  norm = Math.sqrt(norm) || 1;
  for (const [t, w] of v) v.set(t, w / norm);
  return v;
});
function cosine(a, b) {
  if (a.size > b.size) [a, b] = [b, a];
  let s = 0;
  for (const [t, w] of a) { const x = b.get(t); if (x) s += w * x; }
  return s;
}
const groups = entries.map((e) => new Set(e.placements.map((p) => p.subsection ?? `sec:${p.section}`)));
const sectionGroups = entries.map((e) => new Set(e.placements.map((p) => p.section)));
const hasSub = entries.map((e) => new Set(e.placements.filter((p) => p.subsection).map((p) => p.section)));

function shares(i, j) {
  for (const g of groups[i]) if (groups[j].has(g)) return true;
  return false;
}
const related = entries.map(() => []);
for (let i = 0; i < n; i++) {
  const scored = [];
  for (let j = 0; j < n; j++) {
    if (i === j) continue;
    let s = cosine(vecs[i], vecs[j]);
    if (s <= 0) continue;
    if (shares(i, j)) s += 0.15;
    if (entries[i].languages.some((l) => entries[j].languages.includes(l))) s += 0.05;
    if (s > THRESHOLD) scored.push([s, j]);
  }
  scored.sort((a, b) => b[0] - a[0]);
  related[i] = scored.slice(0, MAX_RELATED).map(([, j]) => entries[j].id);
}

const out = entries.map((e, i) => {
  const c = e.github ? cache[e.github] : null;
  const meta = c && !c.missing ? { stars: c.stars, pushedAt: c.pushedAt, archived: c.archived, license: c.license } : null;
  return { ...e, meta, related: related[i] };
});
mkdirSync(dirname(ENTRIES_PATH), { recursive: true });
writeFileSync(ENTRIES_PATH, JSON.stringify({ generatedAt: new Date().toISOString(), sections, entries: out }));
const kb = (statSync(ENTRIES_PATH).size / 1024).toFixed(1);
console.error(`related: ${n} entries, ${(performance.now() - t0).toFixed(0)} ms, entries.json ${kb} KB, `
  + `with meta ${out.filter((e) => e.meta).length}, with 0 related ${out.filter((e) => !e.related.length).length}`);
