# The access matrix

*Who may open which page*, written down as data and checked in a real browser for every kind of user.

It is a **pattern**, not a library: the pieces are small, and they differ per stack (how you list pages, how you sign in). This page explains the pattern; the two examples show it complete:

- .NET / Blazor / xunit: [examples/dotnet-blazor/tests/Bookshop.E2E/Access](../examples/dotnet-blazor/tests/Bookshop.E2E/Access)
- React / React Router / Playwright Test: [examples/react-vite/e2e](../examples/react-vite/e2e) and [tests/access-inventory.test.ts](../examples/react-vite/tests/access-inventory.test.ts)

## Why

Authorization bugs are rarely in the rule. They are in the page that forgot to apply it, the new page nobody gave an `[Authorize]`, the API that checks "signed in" but not "yours". Unit tests do not see those, because they test the rule, not its use. Manual checks do not scale: 5 roles × 40 pages is 200 visits, every release.

The matrix makes those 200 visits a test that runs in seconds.

## The pieces

**Personas.** Anonymous, one signed-in user per role, and a *second* user of every role that owns records (customer A and B, tenant A and B). The second one is the one that catches "change the id in the address, read someone else's data".

**Outcomes.** What a visit can end in: `Opens`, `ToLogin` (bounced to sign-in), `Denied` (signed in, wrong role), `NotFound`, and `Broken` (5xx, script error, error banner, or redirected somewhere unexpected).

**Audience.** Every routable page → the personas who should see it open. This is the spec.

**Own records only.** Pages that show one owner's record. A customer opens their own; anyone else's must be `NotFound`. Not `Denied`: "denied" confirms the record exists, and that already leaks something.

**Visits.** Every page as a concrete address. Pages with parameters get one visit per interesting record; for owned records, one per owner (the "foreign" visits). Ids come from the seed data, never hard-coded in the test.

**Expected(persona, visit).** Derived from the audience in a few lines.

**Sections.** Parts of a page with their own audience: a staff panel on the public home page, a revenue line only admins see. Mark each in the markup with `data-e2e-section="id"` and list it with its page and audience. See Rule 6.

**Known gaps.** `(persona, visit) → (what really happens, why it is not fixed yet)`. Starts empty. See below.

## Rule 1: the spec comes from people, not from the code

Write the audience from what the product owner said. Never generate it from `[Authorize]` attributes, route guards or middleware. A matrix read back from the code agrees with the code by construction, so it can never find a mistake. Reading the code to *list* the pages is fine (and the inventory tests do exactly that). Reading it to decide *who* sees them is not.

## Rule 2: report everything, once

One test per persona, not one per visit. The test walks every visit, collects every difference, and fails once at the end with the whole list:

```
Staff: 2 difference(s) from the spec
  NEW    /admin/users: expected Denied, got Opens
  NEW    /admin/settings: expected Denied, got Opens
```

You see the whole picture in one run (the two lines above are one missing attribute on a shared layout, not two bugs), and the run takes seconds instead of a browser start per cell.

## Rule 3: sign in for real

Through the real login form, with the real password, in a build like the one you ship. Not a test-only endpoint, not a quick-login button, not a cookie you forge. If sign-in is broken, the matrix should be the first thing to say so.

## Rule 4: known gaps must stay true

Sometimes the matrix finds something you cannot fix this week. Pin it:

```csharp
[(Persona.CustomerB, "ana's order")] = (Outcome.Opens, "Order page checks sign-in, not ownership (ticket 123)"),
```

The run is green again, and the gap is visible in code review. Then two things fail the run:

- a **new** difference (anything not pinned), and
- a **fixed** gap: when the app starts matching the spec, the test says `FIXED … Delete its line from KnownGaps.`

So the list cannot rot: it only ever holds open problems, each with its reason.

## Rule 5: the inventory keeps the matrix honest

Fast tests, no browser, run with your unit tests:

- every page in the app has an audience (a new page without one fails: *ask who should see it*);
- the audience has no pages the app no longer has;
- every page has at least one visit;
- every visit is a concrete address with a unique label;
- every persona is needed (sees at least one signed-in-only page) and has a user to sign in as;
- every own-record page has a visit per owner;
- every known gap points at a real visit, differs from the spec, and gives a reason;
- every `data-e2e-section` in the code is in the spec, and every section in the spec is still in the code;
- in Blazor: no component has `[Authorize]` without `@page` (see Rule 6).

How pages are listed: reflection over `RouteAttribute` in Blazor, the route config in React Router, the folder tree in Next.js or Razor Pages, endpoint data sources in MVC or minimal APIs.

## Rule 6: a page that opens can still leak

The page-level matrix asks "may this persona open this page?". A staff-only panel on a page everyone may open passes that check while showing staff data to everyone. So parts with their own audience are sections, and on every page that opened, the test checks each section is there for its audience and absent for everyone else:

```
NEW    / section 'open-orders': visible, spec says hidden (audience: Staff, Admin)
```

**The Blazor trap.** `[Authorize]` is only checked on components the router reaches through `@page`. On a child component it compiles, reads like a check, and does nothing: drop that component on an open page and everyone sees it. `<AuthorizeView>` is the check that works inside a page. The .NET example's inventory fails on any `[Authorize]` component without a route, before a browser starts:

```
[Authorize] on component(s) without @page does nothing, so they show to everyone: OpenOrdersPanel.
Wrap their content in <AuthorizeView> instead, and add it to AccessMatrix.Sections.
```

**Hiding is the screen's half.** If a section's data comes from an API, the API must refuse it too, or anyone can call it directly. Sections check what the screen shows; check the API with the same table one level down (see Beyond pages).

## Judging a visit

In order:

1. HTTP 5xx, a script error, or an element with class `e2e-error` → `Broken`
2. landed on the login page → `ToLogin`
3. landed on the denied page → `Denied`
4. HTTP 404, or an element with class `e2e-not-found` → `NotFound`
5. landed anywhere other than the address visited → `Broken` ("redirected to …")
6. otherwise → `Opens`

The login, denied, error and not-found pages themselves "open" when visited directly. Add the two marker classes to your app's error and not-found views; they cost nothing and make the judging exact.

**Single-page apps** answer 200 for every address, so wait until the app has decided what to show before judging. The React example marks every finished view with `data-settled` and waits for it.

## Adding it to your app

1. List the pages and agree the personas.
2. Fill the audience *with* the product owner. A table with pages down the side and personas across is easy to review in a meeting.
3. Seed one user per persona and at least one owned record per owner.
4. Copy the shape of the closest example; replace the page listing and the sign-in steps.
5. Run it. Every difference is a finding: a bug (fix it, or pin it with a reason) or a spec mistake (fix the spec, with the person who owns it). Never edit the audience to match the app on your own.
6. Put the inventory in your fast suite and the browser test in your pre-push run.

Or let the Claude Code plugin draft it: `/no-qa-team:access-matrix` lists the pages and asks you who should see each one.

## After deploy

The matrix is plain HTTP with real sign-ins, so the same tests can run against a deployed app. Both examples read two settings:

- `MATRIX_BASE_URL`: the app to test. When it is set, the tests use that app instead of starting their own.
- `MATRIX_PASSWORD`: the test accounts' password, when it is not the local demo one.

```bash
# .NET
MATRIX_BASE_URL=https://staging.example.com MATRIX_PASSWORD=... dotnet test tests/Bookshop.E2E --filter Category=E2E
# React
MATRIX_BASE_URL=https://staging.example.com MATRIX_PASSWORD=... npx playwright test
```

Three things to know:

- **The deployed app needs the same seed records.** The visits name records by id ("ana's order" is order 1001), so seed staging with the same users and records the tests expect. Keep the password in your secret store, not in the repository.
- **Staging, every deploy.** Run it as a step after each staging deploy: it catches what differs from your machine (a proxy that strips a header, a config that turns on a debug route, an auth setting per environment).
- **Production: read-only, if at all.** Page visits only read, so they are safe against production with dedicated test accounts. A matrix over API endpoints that book, cancel or delete must leave those visits out against production, or point at a tenant that exists for testing.

## Beyond pages

The same table works one level down. Swap pages for API endpoints and judge on status codes (200 / 401 / 403 / 404), or for actions (who may ship an order, who may refund). Keep the rules: spec from people, report everything, real sign-in, known gaps that must stay true.
