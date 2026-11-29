// Fast checks that the matrix itself is complete and honest. No browser.

import { describe, expect, it } from 'vitest';
import { pages } from '../src/routes';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { audience, expected, gapKey, knownGaps, knownSectionGaps, ownRecordsOnly, personas, sections, users, visits } from '../e2e/access-matrix';

const routes = pages.map((p) => p.path);
const all = visits();

describe('access matrix inventory', () => {
  it('every page has an audience', () => {
    expect(routes.filter((r) => !(r in audience)), 'new page(s): ask who should see them, then add them to audience').toEqual([]);
  });
  it('audience has no stale pages', () => {
    expect(Object.keys(audience).filter((r) => !routes.includes(r)), 'audience lists pages the app no longer has').toEqual([]);
  });
  it('every page has at least one visit', () => {
    expect(Object.keys(audience).filter((r) => !all.some((v) => v.route === r))).toEqual([]);
  });
  it('every visit has a concrete address and a unique label', () => {
    for (const v of all) expect(v.url, v.label).toMatch(/^\/[^:]*$/);
    expect(new Set(all.map((v) => v.label)).size).toBe(all.length);
  });
  it('every signed-in persona has a page only signed-in users see, and a user', () => {
    for (const p of personas.filter((x) => x !== 'anonymous')) {
      expect(Object.values(audience).some((a) => a.includes(p) && !a.includes('anonymous')), p).toBe(true);
      expect(users[p as keyof typeof users], p).toBeTruthy();
    }
  });
  it('own-record pages have a visit per customer', () => {
    for (const r of ownRecordsOnly) {
      const owners = all.filter((v) => v.route === r).map((v) => v.owner);
      expect(owners).toEqual(expect.arrayContaining(['customerA', 'customerB']));
    }
  });
  it('known gaps are real and explained', () => {
    for (const [key, gap] of knownGaps) {
      const [persona, label] = key.split('|');
      const v = all.find((x) => x.label === label);
      expect(v, `no visit labelled "${label}"`).toBeDefined();
      expect(gapKey(persona as never, v!)).toBe(key);
      expect(gap.actual, `${key} matches the spec, so it is not a gap`).not.toBe(expected(persona as never, v!));
      expect(gap.why.trim().length).toBeGreaterThan(10);
    }
  });
  it('sections are on pages their audience can open', () => {
    for (const s of sections) {
      expect(audience[s.route], `section '${s.id}' is on ${s.route}, which has no audience`).toBeDefined();
      expect(s.audience.filter((p) => !audience[s.route].includes(p)), `section '${s.id}' lists people who cannot open ${s.route}`).toEqual([]);
    }
    expect(new Set(sections.map((s) => s.id)).size).toBe(sections.length);
  });
  it('every data-e2e-section in the code is in the spec, and the other way round', () => {
    const src = join(import.meta.dirname, '..', 'src');
    const marked = new Set(
      readdirSync(src, { recursive: true, encoding: 'utf8' })
        .filter((f) => f.endsWith('.tsx'))
        .flatMap((f) => [...readFileSync(join(src, f), 'utf8').matchAll(/data-e2e-section="([^"]+)"/g)].map((m) => m[1])),
    );
    const spec = new Set(sections.map((s) => s.id));
    expect([...marked].filter((id) => !spec.has(id)), 'marked section(s) with no audience: ask who should see them').toEqual([]);
    expect([...spec].filter((id) => !marked.has(id)), 'sections no page marks any more').toEqual([]);
  });
  it('known section gaps are real and explained', () => {
    for (const [key, why] of knownSectionGaps) {
      expect(sections.some((s) => s.id === key.split('|')[1]), key).toBe(true);
      expect(why.trim().length).toBeGreaterThan(10);
    }
  });
});
