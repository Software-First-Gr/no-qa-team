// The spec, as data: who may open which page.
//
// Written from the SPEC (what the product owner said), never read back from the
// `access` field in src/routes.tsx. If you generate it from the code, it agrees
// with the code by construction and can never catch a mistake.

import { ANAS_ORDER, BENS_ORDER, FIRST_BOOK } from '../server/seed.mjs';

export const personas = ['anonymous', 'customerA', 'customerB', 'staff', 'admin'] as const;
export type Persona = (typeof personas)[number];

export type Outcome = 'opens' | 'toLogin' | 'denied' | 'notFound' | 'broken';

export interface Visit { route: string; label: string; url: string; owner?: Persona }

const everyone: Persona[] = [...personas];
const customers: Persona[] = ['customerA', 'customerB'];
const staffAndAdmin: Persona[] = ['staff', 'admin'];

/** Every routable page → who should see it open. */
export const audience: Record<string, Persona[]> = {
  '/': everyone,
  '/books': everyone,
  '/books/:id': everyone,
  '/login': everyone,
  '/denied': everyone,
  '/account/orders': customers,
  '/orders/:id': [...customers, ...staffAndAdmin],
  '/staff/orders': staffAndAdmin,
  '/admin/users': ['admin'],
  '*': everyone,
};

/** A customer sees their own record; anyone else's must be "not found" (not "denied", which would confirm it exists). */
export const ownRecordsOnly = new Set(['/orders/:id']);

/** The catch-all route: every address it serves should say "not found". */
export const notFoundRoutes = new Set(['*']);

/**
 * Parts of pages with their own audience. Opening the page is one check; seeing a staff panel on a public page is
 * another, and the page-level matrix cannot tell. Mark the part with data-e2e-section="id" and list it here; the
 * matrix checks it is there for its audience and absent for everyone else who can open the page.
 */
export interface Section { route: string; id: string; audience: Persona[] }
export const sections: Section[] = [
  { route: '/', id: 'open-orders', audience: staffAndAdmin },
  { route: '/staff/orders', id: 'revenue', audience: ['admin'] },
];

/** Known section differences: "persona|section id" → why. Same rules as knownGaps. */
export const knownSectionGaps = new Map<string, string>([]);

/**
 * Known differences between the spec and the app, each with the reason it is
 * not fixed yet. A NEW difference fails the run. So does a FIXED one: delete its
 * line, so this list only ever holds open questions. Empty: this app matches its spec.
 */
export const knownGaps = new Map<string, { actual: Outcome; why: string }>([
  // ['customerB|ana\'s order', { actual: 'opens', why: 'Order API checks sign-in, not ownership (ticket 123)' }],
]);
export const gapKey = (p: Persona, v: Visit) => `${p}|${v.label}`;

/** Which seeded user signs in as each persona. */
export const users: Record<Exclude<Persona, 'anonymous'>, string> = {
  customerA: 'ana',
  customerB: 'ben',
  staff: 'sam',
  admin: 'ada',
};

/** Fills ":id" style parameters in order. */
export function urlOf(route: string, ...values: (string | number)[]) {
  let i = 0;
  return route.replace(/:[A-Za-z]+/g, () => (i < values.length ? String(values[i++]) : ':missing'));
}

/** Every address to try. Routes with parameters get one visit per interesting record. */
export function visits(): Visit[] {
  return Object.keys(audience).sort().flatMap((route): Visit[] => {
    switch (route) {
      case '/books/:id':
        return [{ route, label: 'first book', url: urlOf(route, FIRST_BOOK) }];
      case '/orders/:id':
        // The "foreign" visits: each customer's order, tried by every persona.
        return [
          { route, label: "ana's order", url: urlOf(route, ANAS_ORDER), owner: 'customerA' },
          { route, label: "ben's order", url: urlOf(route, BENS_ORDER), owner: 'customerB' },
        ];
      case '*':
        return [{ route, label: 'unknown address', url: '/no-such-page' }];
      default:
        return [{ route, label: route, url: route }];
    }
  });
}

/** What the spec says should happen when `persona` opens `visit`. */
export function expected(persona: Persona, visit: Visit): Outcome {
  if (notFoundRoutes.has(visit.route)) return 'notFound';
  if (ownRecordsOnly.has(visit.route) && visit.owner && customers.includes(persona)) {
    return persona === visit.owner ? 'opens' : 'notFound';
  }
  if (audience[visit.route].includes(persona)) return 'opens';
  return persona === 'anonymous' ? 'toLogin' : 'denied';
}
