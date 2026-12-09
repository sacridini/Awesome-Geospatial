import { entries, plainText, primaryPlacement, sectionById } from '../lib/data';

export function GET() {
  const records = entries.map((e) => {
    const secs: string[] = [];
    const subs: string[] = [];
    for (const p of e.placements) {
      const s = sectionById.get(p.section);
      if (!s) continue;
      if (!secs.includes(s.title)) secs.push(s.title);
      const ss = p.subsection ? s.subsections.find((x) => x.id === p.subsection) : null;
      if (ss && !subs.includes(ss.title)) subs.push(ss.title);
    }
    const r: Record<string, unknown> = {
      i: e.id, n: e.name, u: e.url, d: plainText(e.description), s: secs, k: e.kind, p: primaryPlacement(e).section,
    };
    if (subs.length) r.ss = subs;
    if (e.languages.length) r.l = e.languages;
    if (e.meta) {
      r.st = e.meta.stars;
      r.pu = e.meta.pushedAt.slice(0, 10);
      if (e.meta.archived) r.a = 1;
    }
    return r;
  });
  return new Response(JSON.stringify(records), { headers: { 'Content-Type': 'application/json' } });
}
