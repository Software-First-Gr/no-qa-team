---
name: access-matrix
description: Add a role × page access matrix to a web app (Blazor, Razor Pages, MVC, React Router, Next.js and similar). Lists every page, asks who should see each one, writes the spec as data, inventory tests that keep it complete, and one Playwright test per role that signs in for real and reports every difference at once. Use when the user asks for an access matrix, authorization tests, role tests, or "can X see Y" coverage.
---

# Add an access matrix

The pattern, with full examples in .NET (xunit) and React (Playwright Test): https://github.com/Software-First-Gr/no-qa-team/blob/main/docs/access-matrix.md. Follow the shape of the example closest to this project's stack.

## The rule that makes it work

**The spec comes from the user, never from the code.** Do not read the audience off `[Authorize]` attributes, route guards or middleware. A matrix generated from the code agrees with the code by construction and can never catch a mistake. You may read the code to LIST the pages; you must ASK who should see them.

## Steps

1. **Inventory the pages.** Find every routable page: `@page` directives / `RouteAttribute` (Blazor), Razor Pages folders, controller routes (MVC), the route config (React Router), the `app/` or `pages/` tree (Next.js). Plan an inventory test that discovers them the same way (reflection in .NET, importing the route list in JS), so a new page without an audience fails a test.

2. **Agree the personas.** Usually: Anonymous, one signed-in user per role, and a SECOND user of any role that owns records (customer A and customer B, tenant A and tenant B). The second one is what catches "I can open someone else's record by changing the id".

3. **Ask for the spec.** Show the user a table: pages down the side, personas across, your best guess in each cell marked as a guess, and ask them to correct it. For pages that hold one owner's record, ask: should someone else's record say *not found* (recommended: does not confirm it exists) or *denied*?

4. **Write the matrix as data:**
   - `Audience`: page → personas who should see it open;
   - `OwnRecordsOnly`: pages where a customer only sees their own records;
   - `Visits`: every page as a concrete address; pages with ids get one visit per owner (the "foreign" visits), with ids taken from the seed data, never hard-coded;
   - `Expected(persona, visit)`: Opens / ToLogin / Denied / NotFound;
   - `Sections`: parts of a page with their own audience (a staff panel on a public page, an admin-only total). Ask the user about each role-dependent part of a page; mark it with `data-e2e-section="id"`;
   - `KnownGaps`: (persona, visit) → (what actually happens, why it is not fixed yet). It starts empty.

5. **Inventory tests (no browser, fast):** every page has an audience; no stale audience entries; every page has a visit; every visit is a concrete address with a unique label; every persona is needed and has a user; every known gap points at a real visit, differs from the spec, and gives a reason; every `data-e2e-section` in the code is in `Sections` and back. In Blazor, also fail on any component with `[Authorize]` but no `@page`: the attribute does nothing there, so the component shows to everyone; the fix is `<AuthorizeView>`.

6. **The browser test:** one test per persona. Sign in through the real form with the real password (not a test-only shortcut). Visit every address and judge it: HTTP 5xx, script errors or an error banner = Broken; landed on the login page = ToLogin; on the denied page = Denied; a not-found marker (add a `.e2e-not-found` class to the app's not-found view) = NotFound; redirected anywhere else = Broken; else Opens. On every page that opened, check each of its sections is present for its audience and absent for everyone else. Collect EVERY difference and fail once at the end with the whole list. Label each line NEW (differs, not known), FIXED (a known gap now matches the spec, so delete its line), or CHANGED.

7. **Run it.** Differences are findings, not test bugs. For each one, show the user and ask: bug (fix it, or pin it in `KnownGaps` with a reason and fix later) or spec mistake (fix the spec)? Never change `Audience` to match the app without the user saying the spec was wrong.

8. **Wire it into the runner** (`noqa.config.mjs`): inventory in the fast phase, the browser test in the browser phase, both `after` the build.

9. **Offer the after-deploy run.** Read the base URL from `MATRIX_BASE_URL` and the password from `MATRIX_PASSWORD` (as the examples do), so the same test can run against staging after each deploy. The deployed app must hold the same seed records. Against production, only read-only visits with dedicated test accounts.

Made by Software First (https://softwarefirst.gr).
