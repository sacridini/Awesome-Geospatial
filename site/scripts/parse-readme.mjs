import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { README_PATH, PARSED_PATH } from './lib/paths.mjs';

const LANGUAGES = ['C', 'C++', 'C Sharp', 'Clojure', 'Crystal', 'CSS', 'Dart', 'Delphi', 'Elixir',
  'Fortran', 'Go', 'Groovy', 'Haskell', 'IDL', 'Java', 'JavaScript', 'Julia', 'Kotlin', 'Lisp', 'Lua',
  'MATLAB', 'Nim', 'Perl', 'Python', 'PHP', 'R', 'Ruby', 'Rust', 'Scala', 'Swift'];
const RESOURCES = ['Cheat sheets', 'Resources', 'Free and Open Source Books', 'Conferences', 'Podcasts',
  'References and other awesome lists'];
const SERVICES = ['PaaS - Platform as a Service', 'SaaS - Software as a Service', 'DaaS - Data as a Service'];
const DATA = ['Data Sources'];

// GitHub heading anchor, with GitHub's -1, -2 de-duplication (global over the document).
const anchorCounts = new Map();
function githubAnchor(title) {
  const base = title.toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu, '').replace(/ /g, '-');
  const n = anchorCounts.get(base) ?? 0;
  anchorCounts.set(base, n + 1);
  return n === 0 ? base : `${base}-${n}`;
}

export function normalizeUrl(raw) {
  try {
    const u = new URL(raw.trim());
    let host = u.hostname.toLowerCase().replace(/^www\./, '');
    let path = u.pathname.replace(/\/+$/, '').replace(/\.git$/i, '').replace(/\/+$/, '');
    return host + path + u.search;
  } catch {
    return raw.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/#.*$/, '').replace(/\/+$/, '');
  }
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export function renderInline(md) {
  // escape everything first, then render only [t](u) links and `code`.
  const e = esc(md);
  const parts = e.split(/(`[^`]+`)/g).map((p) => {
    if (p.length > 1 && p.startsWith('`') && p.endsWith('`')) return `<code>${p.slice(1, -1)}</code>`;
    return p.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, t, u) => `<a href="${u}" rel="noopener">${t}</a>`);
  });
  return parts.join('');
}

function slugify(name) {
  const s = name.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return s || 'entry';
}

function githubRepo(url) {
  const m = /^https?:\/\/(?:www\.)?github\.com\/([^/?#]+)\/([^/?#]+)/i.exec(url);
  if (!m) return null;
  return `${m[1]}/${m[2].replace(/\.git$/i, '')}`;
}

const ENTRY_RE = /^\* \[((?:[^\[\]]|\[[^\]]*\])+)\]\((\S+?)\)(?=\s+-\s|\s*$)(?:\s+-\s+(.*))?\s*$/;

function main() {
  const lines = readFileSync(README_PATH, 'utf8').split(/\r?\n/);
  const sections = [];
  const warnings = [];
  const raw = [];
  let cur = null, sub = null, seenFirst = false;
  let inFence = false;

  lines.forEach((line, i) => {
    if (/^```/.test(line)) inFence = !inFence;
    if (inFence) return;
    let m;
    if ((m = /^## (.+?)\s*$/.exec(line))) {
      seenFirst = true;
      const title = m[1];
      cur = { id: githubAnchor(title), title, group: 'thematic', subsections: [], count: 0 };
      sections.push(cur); sub = null; return;
    }
    if ((m = /^### (.+?)\s*$/.exec(line))) {
      if (!cur) return;
      const title = m[1];
      sub = { id: githubAnchor(title), title, count: 0 };
      cur.subsections.push(sub); return;
    }
    if (!seenFirst || !line.startsWith('* ')) return;
    const em = ENTRY_RE.exec(line);
    if (!em) { warnings.push(`line ${i + 1}: cannot parse: ${line.slice(0, 120)}`); return; }
    raw.push({ line: i + 1, name: em[1].trim(), url: em[2], description: (em[3] ?? '').trim(), section: cur, sub });
  });

  // groups + language assertion
  const titles = sections.map((s) => s.title);
  const a = titles.indexOf('C'), b = titles.indexOf('Swift');
  const langTitles = titles.slice(a, b + 1);
  if (a < 0 || b < 0 || JSON.stringify(langTitles) !== JSON.stringify(LANGUAGES)) {
    console.error('Language sections mismatch:', langTitles.join(', '));
    process.exit(1);
  }
  for (const s of sections) {
    if (langTitles.includes(s.title)) s.group = 'language';
    else if (RESOURCES.includes(s.title)) s.group = 'resource';
    else if (SERVICES.includes(s.title)) s.group = 'service';
    else if (DATA.includes(s.title)) s.group = 'data';
  }
  for (const t of [...RESOURCES, ...SERVICES, ...DATA]) {
    if (!titles.includes(t)) { console.error(`Missing expected section: ${t}`); process.exit(1); }
  }
  const kindOf = { thematic: 'software', service: 'service', data: 'data', resource: 'resource' };

  // merge
  const byUrl = new Map();
  let conflicts = 0;
  for (const r of raw) {
    r.section.count++; if (r.sub) r.sub.count++;
    const key = normalizeUrl(r.url);
    const placement = { section: r.section.id, subsection: r.sub ? r.sub.id : null };
    const isLang = r.section.group === 'language';
    let e = byUrl.get(key);
    if (!e) {
      e = { name: r.name, url: r.url, description: r.description, placements: [], languages: [],
        kind: null, _nameLang: isLang, _key: key, _line: r.line };
      byUrl.set(key, e);
    } else {
      if (e.name !== r.name || e.description !== r.description) {
        conflicts++;
        if (e._nameLang && !isLang) {
          e.name = r.name; e.url = r.url; e.description = r.description; e._nameLang = false;
        }
      }
    }
    e.placements.push(placement);
    if (isLang) { if (!e.languages.includes(r.section.title)) e.languages.push(r.section.title); }
    else if (!e.kind) e.kind = kindOf[r.section.group];
  }

  const used = new Set();
  const entries = [];
  for (const e of byUrl.values()) {
    let base = slugify(e.name), id = base, n = 2;
    while (used.has(id)) id = `${base}-${n++}`;
    used.add(id);
    entries.push({
      id, name: e.name, url: e.url, description: e.description,
      descriptionHtml: renderInline(e.description),
      placements: e.placements, languages: e.languages,
      kind: e.kind ?? 'software', github: githubRepo(e.url),
    });
  }

  mkdirSync(dirname(PARSED_PATH), { recursive: true });
  writeFileSync(PARSED_PATH, JSON.stringify({ sections, entries, stats: { rawLines: raw.length, conflicts, warnings } }));

  const subCount = sections.reduce((n, s) => n + s.subsections.length, 0);
  console.error(`sections: ${sections.length}, subsections: ${subCount}`);
  console.error(`raw entry lines: ${raw.length}, merged entries: ${entries.length}`);
  console.error(`entries with github repo: ${entries.filter((e) => e.github).length}`);
  console.error(`name/description conflicts: ${conflicts}`);
  console.error(`parse warnings: ${warnings.length}`);
  for (const w of warnings) console.error('  WARN ' + w);
}
main();
