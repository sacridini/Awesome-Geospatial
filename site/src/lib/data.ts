import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export type Group = 'thematic' | 'language' | 'service' | 'data' | 'resource';
export type Kind = 'software' | 'service' | 'data' | 'resource';

export interface Subsection { id: string; title: string; count: number }
export interface Section { id: string; title: string; group: Group; count: number; subsections: Subsection[] }
export interface Placement { section: string; subsection: string | null }
export interface Meta { stars: number; pushedAt: string; archived: boolean; license: string | null }
export interface Entry {
  id: string; name: string; url: string; description: string; descriptionHtml: string;
  placements: Placement[]; languages: string[]; kind: Kind; github: string | null;
  meta: Meta | null; related: string[];
}
export interface Task {
  id: string; title: string; keywords: string[];
  targets: { section: string; subsection?: string }[]; tools: string[];
}

const ENTRIES_PATH = resolve(process.cwd(), 'src/data/entries.json');
const TASKS_PATH = resolve(process.cwd(), 'src/data/tasks.json');

if (!existsSync(ENTRIES_PATH)) {
  throw new Error('src/data/entries.json is missing. Run `npm run data` first (or `npm run site` to do data and build in one go).');
}

const raw = JSON.parse(readFileSync(ENTRIES_PATH, 'utf8')) as {
  generatedAt: string; sections: Section[]; entries: Entry[];
};

export const generatedAt: string = raw.generatedAt;
export const sections: Section[] = raw.sections;
export const entries: Entry[] = raw.entries;
export const tasks: Task[] = JSON.parse(readFileSync(TASKS_PATH, 'utf8'));

export const sectionById = new Map(sections.map((s) => [s.id, s]));
export const entryById = new Map(entries.map((e) => [e.id, e]));
const entryByName = new Map(entries.map((e) => [e.name.toLowerCase(), e]));

export const byName = (a: Entry, b: Entry) =>
  a.name.localeCompare(b.name, 'en', { sensitivity: 'base', numeric: true });

/** The section an entry is linked to from elsewhere: the first non-language placement, else the first placement. */
export function primaryPlacement(e: Entry): Placement {
  return e.placements.find((p) => sectionById.get(p.section)?.group !== 'language') ?? e.placements[0];
}

export function entryHref(e: Entry): string {
  return `${href(primaryPlacement(e).section + '/')}#${e.id}`;
}

export function findEntryByName(name: string): Entry | undefined {
  return entryByName.get(name.toLowerCase());
}

/** Entries in a section (optionally one subsection; `null` means entries outside any subsection), A-Z. */
export function entriesIn(sectionId: string, subsectionId?: string | null): Entry[] {
  return entries
    .filter((e) => e.placements.some((p) => p.section === sectionId && (subsectionId === undefined || p.subsection === subsectionId)))
    .sort(byName);
}

export const groupLabels: { key: string; label: string; groups: Group[] }[] = [
  { key: 'topics', label: 'Topics', groups: ['thematic'] },
  { key: 'services', label: 'Services and data', groups: ['service', 'data'] },
  { key: 'languages', label: 'Languages', groups: ['language'] },
  { key: 'learning', label: 'Learning', groups: ['resource'] },
];

export const sectionGroups = groupLabels.map((g) => ({
  ...g,
  sections: sections.filter((s) => g.groups.includes(s.group)),
}));

export const kindLabel: Record<Kind, string> = {
  software: 'Software', service: 'Service', data: 'Dataset', resource: 'Resource',
};

// ---------- URLs ----------

const BASE = (import.meta.env.BASE_URL as string).replace(/\/+$/, '');

/** Build a URL under the site base. `href('lidar/')` gives `/Awesome-Geospatial/lidar/`. */
export function href(path = ''): string {
  return `${BASE}/${path.replace(/^\/+/, '')}`;
}

// ---------- formatting ----------

export function compact(n: number): string {
  if (n < 1000) return String(n);
  if (n < 10000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  if (n < 1_000_000) return `${Math.round(n / 1000)}k`;
  return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
}

export const buildTime = new Date();

export function monthsSince(iso: string, now = buildTime): number {
  const d = new Date(iso);
  return (now.getTime() - d.getTime()) / (30.44 * 86400000);
}

export function ago(iso: string, now = buildTime): string {
  const days = Math.floor((now.getTime() - new Date(iso).getTime()) / 86400000);
  if (days < 1) return 'today';
  if (days < 30) return days === 1 ? 'yesterday' : `${days} days ago`;
  const months = Math.floor(monthsSince(iso, now));
  if (months < 24) return months <= 1 ? '1 month ago' : `${months} months ago`;
  return `${Math.floor(months / 12)} years ago`;
}

export function plainText(md: string): string {
  return md
    .replace(/\[([^\]]+)\]\((?:https?:\/\/)[^\s)]+\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}
