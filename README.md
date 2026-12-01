# no-qa-team

**Your test suite, in one dashboard, before you push. And a test that checks every role against every page.**

For small teams that ship real software with no QA department: the developers *are* the QA team. This repo holds the two tools that did that job for us on client projects, rebuilt from scratch as open source:

1. **A local test runner** with a live dashboard. One config file, any stack: `dotnet test`, Vitest, Jest, Playwright, `node --test`. Zero dependencies.
2. **The access matrix**: a pattern (not a library) that signs in as every kind of user and opens every page, then reports *all* the places where the app disagrees with the spec, in one run.

![The dashboard running all nine suites of this repo: .NET and React, unit tests, coverage gates and both access matrices, green in about 9 seconds](docs/demo.gif)

```
✓ .NET: build (Release) · 0.4s
✓ React: install · 0.8s
✓ React: type check · 0.7s
✓ .NET: access matrix inventory 12 passed · 0.9s
✓ .NET: unit tests 25 passed · cov 90.8/92.1 · 1.1s
✓ React: unit tests + matrix inventory 19 passed · cov 100/100 · 1.1s
✓ Runner self-tests 20 passed · 4.9s
✓ React: access matrix in the browser 5 passed · 2.7s
✓ .NET: access matrix in the browser 5 passed · 3.6s

All good: 9 passed in 9.9s
```

## The runner

```bash
npx no-qa-team init     # writes a starter noqa.config.mjs
npx no-qa-team          # opens the dashboard
npx no-qa-team run      # same suites in the terminal, exit code 0 = all good
```

A suite is one command. Suites go in phases that run in order (build → fast checks → browser); inside a phase they run side by side.

```js
// noqa.config.mjs
export default {
  phases: [{ id: 'build' }, { id: 'fast', parallel: 4 }, { id: 'browser' }],
  suites: [
    { id: 'build', phase: 'build', run: 'dotnet build -c Release', parser: 'none' },
    { id: 'unit', phase: 'fast', after: ['build'],
      run: 'dotnet test tests/Shop.Tests -c Release --no-build',
      coverage: { dotnet: 'Shop.Core', line: 90, branch: 80 } },
    { id: 'e2e', phase: 'browser', after: ['build'], needs: ['docker'],
      run: 'dotnet test tests/Shop.E2E -c Release --no-build' },
  ],
  presets: { fast: ['unit'], complete: '*' },
};
```

What it does for you:

- **Build once, in Release, test that.** `after` makes suites wait for the build; if the build fails, they are skipped, not run against stale binaries.
- **Skipped is not failed.** `needs: ['docker']` checks first. Docker not running? That suite is skipped with "Docker is installed but not running" and everything else still runs.
- **Coverage floors that cannot quietly switch off.** Below the floor fails the suite. So does a *missing* report.
- **Honest results.** Exit code 0 with failed tests in the summary still fails. So does a filter that matched zero tests.
- **Cancel means cancel.** Each suite runs in its own process group; cancel kills browsers, servers and test hosts too.
- **History, re-run what failed, one run at a time** (a lock file stops a second terminal starting a clashing run), and a **Copy failed logs** button that gives you every failure's reason and log tail in one paste. For a colleague, an issue or an AI assistant.

Full reference: [docs/runner.md](docs/runner.md).

## The access matrix

Unit tests prove your rules. They do not prove your pages *use* them.

The .NET example in this repo has a planted bug: `OrderAccess.CanView` is correct, its unit tests pass, and the order page never calls it. Any signed-in customer can read any other customer's order by changing the number in the address. Every unit test is green. The matrix catches it:

```
                 Anonymous  CustomerA  CustomerB  Staff   Admin
/account/orders  ToLogin    Opens      Opens      Denied  Denied
/admin/users     ToLogin    Denied     Denied     Denied  Opens
ana's order      ToLogin    Opens      NotFound   Opens   Opens
ben's order      ToLogin    NotFound   Opens      Opens   Opens
/staff/orders    ToLogin    Denied     Denied     Opens   Opens
…
```

That table is the **spec**, written as data. One test per persona signs in through the real login form, visits every address, and compares:

```
CustomerB: 1 difference(s) from the spec
  NEW    /orders/1001 (ana's order): expected NotFound, got Opens
```

Known problems you cannot fix today go in `KnownGaps` with a reason, so the run stays green while they are open. When someone fixes one, the run fails again until the line is deleted, so the list only ever holds open questions:

```
  FIXED  /orders/1001 (ana's order) now matches the spec (NotFound). Delete its line from KnownGaps.
```

A page that opens can still leak: a staff panel on the public home page passes the page check. So parts of pages with their own audience are **sections**, checked on every page that opens. And in Blazor, the inventory refuses `[Authorize]` on a component without `@page`, where it silently does nothing ([why](docs/access-matrix.md#rule-6-a-page-that-opens-can-still-leak)).

The same tests run after deploy too: set `MATRIX_BASE_URL` (and `MATRIX_PASSWORD`) and they test your staging app instead of starting a local one ([how](docs/access-matrix.md#after-deploy)).

The pattern, the rules that make it work, and how to add it to your app: [docs/access-matrix.md](docs/access-matrix.md). Step-by-step with the planted bug: [docs/walkthrough.md](docs/walkthrough.md).

## Examples

| | Stack | Matrix |
|---|---|---|
| [examples/dotnet-blazor](examples/dotnet-blazor) | .NET 10, Blazor (static SSR), cookie auth, xunit, Shouldly, Playwright for .NET | 5 personas × 12 visits, pages found by reflection, one known gap on purpose |
| [examples/react-vite](examples/react-vite) | React 19, React Router, Vite, a zero-dependency Node API, Vitest, Playwright Test | 5 personas × 11 visits, pages read from the route list |

Run everything from the repo root: `node runner/bin/cli.mjs` (dashboard) or `node runner/bin/cli.mjs run`. On macOS you can double-click `RunTests.command`. Needs Node 18+, the .NET 10 SDK, and a first run that downloads Chromium.

## Claude Code plugin

If you use [Claude Code](https://claude.com/claude-code), the repo is also a plugin with two skills:

```
/plugin marketplace add Software-First-Gr/no-qa-team
/plugin install no-qa-team@software-first
```

- `/no-qa-team:setup` finds your test projects and writes `noqa.config.mjs`.
- `/no-qa-team:access-matrix` lists your pages, **asks you** who should see each one (it never copies the answer from your `[Authorize]` attributes; that is the whole point), and writes the matrix and its tests.

## Lessons behind it

Short, from real projects: [docs/lessons.md](docs/lessons.md). The headline: *Debug builds tend to collect shortcuts, such as a sign-in that accepts any password*, so a test run against Debug proves nothing about sign-in. Hence: build once, in Release, test that.

## About

Made by [Software First](https://softwarefirst.gr), a small software company in Greece. We build and look after business software in .NET and React, and we test it like this. If your team wants this kind of safety net on your project, [talk to us](https://softwarefirst.gr).

MIT licence. Issues and pull requests welcome.
