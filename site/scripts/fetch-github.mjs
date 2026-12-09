import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { PARSED_PATH, GITHUB_CACHE_PATH } from './lib/paths.mjs';

const BATCH = 80;
const MAX_AGE_MS = 20 * 3600 * 1000;
const FORCE = process.env.FORCE === '1';

function getToken() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN;
  try {
    const t = execFileSync('gh', ['auth', 'token'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    return t || null;
  } catch { return null; }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function query(token, repos) {
  const fields = 'nameWithOwner stargazerCount pushedAt isArchived licenseInfo { spdxId } primaryLanguage { name }';
  const body = '{' + repos.map((r, i) => {
    const [o, n] = r.split('/');
    return `r${i}: repository(owner: ${JSON.stringify(o)}, name: ${JSON.stringify(n)}) { ${fields} }`;
  }).join('\n') + '}';
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const res = await fetch('https://api.github.com/graphql', {
        method: 'POST',
        headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'awesome-geospatial-data' },
        body: JSON.stringify({ query: body }),
      });
      if (res.status >= 500 || res.status === 403 || res.status === 429) throw new Error(`HTTP ${res.status}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
      const json = await res.json();
      if (json.errors && !json.data) throw new Error(JSON.stringify(json.errors).slice(0, 300));
      const rl = json.errors?.find((e) => e.type === 'RATE_LIMITED');
      if (rl) throw new Error('rate limited');
      return json.data;
    } catch (e) {
      if (attempt === 4) throw e;
      const wait = 2000 * 2 ** attempt;
      console.error(`  retry in ${wait}ms (${e.message})`);
      await sleep(wait);
    }
  }
}

async function main() {
  const parsed = JSON.parse(readFileSync(PARSED_PATH, 'utf8'));
  const repos = [...new Set(parsed.entries.map((e) => e.github).filter(Boolean))];
  const cache = existsSync(GITHUB_CACHE_PATH) ? JSON.parse(readFileSync(GITHUB_CACHE_PATH, 'utf8')) : {};
  const now = Date.now();
  const stale = repos.filter((r) => FORCE || !cache[r] || now - Date.parse(cache[r].fetchedAt) > MAX_AGE_MS);
  const token = stale.length ? getToken() : null;
  let fetched = 0;
  if (stale.length && !token) {
    console.error('WARNING: no GITHUB_TOKEN and `gh auth token` failed; skipping GitHub fetch, keeping existing cache.');
  } else if (stale.length) {
    console.error(`fetching ${stale.length} repos in ${Math.ceil(stale.length / BATCH)} batches`);
    for (let i = 0; i < stale.length; i += BATCH) {
      const chunk = stale.slice(i, i + BATCH);
      const data = await query(token, chunk);
      const fetchedAt = new Date().toISOString();
      chunk.forEach((repo, j) => {
        const d = data[`r${j}`];
        cache[repo] = d ? {
          stars: d.stargazerCount, pushedAt: d.pushedAt, archived: d.isArchived,
          license: d.licenseInfo?.spdxId ?? null, language: d.primaryLanguage?.name ?? null,
          canonical: d.nameWithOwner, fetchedAt,
        } : { missing: true, fetchedAt };
        fetched++;
      });
      mkdirSync(dirname(GITHUB_CACHE_PATH), { recursive: true });
      writeFileSync(GITHUB_CACHE_PATH, JSON.stringify(cache, null, 1));
      await sleep(500);
    }
  }
  const have = repos.filter((r) => cache[r]);
  const missing = have.filter((r) => cache[r].missing);
  const archived = have.filter((r) => cache[r].archived);
  console.error(`github: repos ${repos.length}, fetched ${fetched}, from cache ${have.length - fetched}, missing ${missing.length}, archived ${archived.length}`);
  if (missing.length) console.error('missing: ' + missing.join(', '));
}
main().catch((e) => { console.error('fetch-github failed:', e.message); process.exit(1); });
