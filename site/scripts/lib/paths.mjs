import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SITE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const README_PATH = process.env.README_PATH
  ? resolve(process.env.README_PATH)
  : resolve(SITE_ROOT, '..', 'README.md');
export const PARSED_PATH = resolve(SITE_ROOT, '.cache', 'parsed.json');
export const GITHUB_CACHE_PATH = resolve(SITE_ROOT, '.cache', 'github.json');
export const ENTRIES_PATH = resolve(SITE_ROOT, 'src', 'data', 'entries.json');
