// One test per persona. Each signs in through the real form with the real
// password, walks EVERY visit, and reports ALL mismatches at once.

import { test, expect, type Page } from '@playwright/test';
import { DEMO_PASSWORD } from '../server/seed.mjs';

/** MATRIX_PASSWORD: when a deployed app's test accounts use another password. */
const password = process.env.MATRIX_PASSWORD || DEMO_PASSWORD;
import { personas, visits, expected, knownGaps, gapKey, users, sections, knownSectionGaps, type Outcome, type Persona, type Visit } from './access-matrix';

/** Pages that ARE the login/denied screens: opening them directly is "opens". */
const statusPages = new Set(['/login', '/denied']);

async function judge(page: Page, visit: Visit, problems: string[]): Promise<[Outcome, string?]> {
  problems.length = 0;
  await page.goto(visit.url);
  // SPAs answer 200 for everything, so wait until the app has decided what to show.
  await page.locator('[data-settled]').first().waitFor({ timeout: 10_000 });
  const path = new URL(page.url()).pathname;
  if (problems.length) return ['broken', problems[0]];
  if (await page.locator('.e2e-error').count()) return ['broken', 'error banner'];
  if (statusPages.has(visit.url) && path === visit.url) return ['opens'];
  if (path === '/login') return ['toLogin'];
  if (path === '/denied') return ['denied'];
  if (await page.locator('.e2e-not-found').count()) return ['notFound'];
  if (path !== visit.url) return ['broken', `redirected to ${path}`];
  return ['opens'];
}

/** On a page that opened: is every section there for its audience, and absent for everyone else? */
async function checkSections(page: Page, persona: Persona, visit: Visit, differences: string[]) {
  for (const section of sections.filter((s) => s.route === visit.route)) {
    const visible = (await page.locator(`[data-e2e-section="${section.id}"]`).count()) > 0;
    const want = section.audience.includes(persona);
    const said = `${visit.url} section '${section.id}': ${visible ? 'visible' : 'hidden'}, spec says ${want ? 'visible' : 'hidden'} (audience: ${section.audience.join(', ')})`;
    if (knownSectionGaps.has(`${persona}|${section.id}`)) {
      if (visible === want) differences.push(`FIXED   ${visit.url} section '${section.id}' now matches the spec. Delete its knownSectionGaps line.`);
    } else if (visible !== want) {
      differences.push(`NEW     ${said}`);
    }
  }
}

for (const persona of personas) {
  test(`${persona}: every page matches the spec`, async ({ page }) => {
    const problems: string[] = [];
    page.on('pageerror', (e) => problems.push(`script error: ${e.message}`));
    page.on('response', (r) => { if (r.status() >= 500) problems.push(`HTTP ${r.status()} from ${new URL(r.url()).pathname}`); });

    if (persona !== 'anonymous') {
      await page.goto('/login');
      await page.fill('#username', users[persona]);
      await page.fill('#password', password);
      await page.click('main button[type=submit]');
      await expect(page, `sign-in as ${users[persona]} failed`).not.toHaveURL(/\/login/);
    }

    const differences: string[] = [];
    for (const visit of visits()) {
      const [actual, detail] = await judge(page, visit, problems);
      const want = expected(persona, visit);
      const said = `${visit.url} (${visit.label}): expected ${want}, got ${actual}${detail ? ` (${detail})` : ''}`;
      const gap = knownGaps.get(gapKey(persona, visit));
      if (gap) {
        if (actual === want) differences.push(`FIXED   ${visit.url} now matches the spec (${actual}). Delete its knownGaps line.`);
        else if (actual !== gap.actual) differences.push(`CHANGED ${said}; the known gap said ${gap.actual}`);
      } else if (actual !== want) {
        differences.push(`NEW     ${said}`);
      }
      if (actual === 'opens') await checkSections(page, persona, visit, differences);
    }
    expect(differences, `${persona}: ${differences.length} difference(s) from the spec\n  ${differences.join('\n  ')}`).toEqual([]);
  });
}
