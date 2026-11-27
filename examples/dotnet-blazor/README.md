# Bookshop (.NET)

A small Blazor app (static server rendering, cookie sign-in) that exists to be tested, with one authorization bug planted on purpose.

| | |
|---|---|
| `src/Bookshop.Core` | domain: orders, discounts, `OrderAccess` (who may see an order), seed data |
| `src/Bookshop.Web` | the app: 11 pages, 4 roles |
| `tests/Bookshop.Core.Tests` | unit tests (xunit + Shouldly), coverage-gated |
| `tests/Bookshop.E2E/Access` | the access matrix: spec, inventory tests, one Playwright test per persona |
| `noqa.config.mjs` | the runner config |

```bash
node ../../runner/bin/cli.mjs          # dashboard
node ../../runner/bin/cli.mjs run      # terminal
dotnet run --project src/Bookshop.Web  # the app, on http://localhost:5180
```

Users: `ana` and `ben` (customers), `sam` (staff), `ada` (admin). Password for all: `bookshop-demo`.

Start with the [walkthrough](../../docs/walkthrough.md).
