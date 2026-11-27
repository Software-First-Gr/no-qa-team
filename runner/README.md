# no-qa-team

A zero-dependency local test runner with a live dashboard. One `noqa.config.mjs`, any stack: `dotnet test`, Vitest, Jest, Playwright, `node --test`.

```bash
npx no-qa-team init     # starter config
npx no-qa-team          # dashboard
npx no-qa-team run      # terminal, exit code 0 = all good
```

Phases with parallel limits, build-once-then-test, preflight checks that skip (not fail) when Docker or a database is missing, coverage floors that fail when the report goes missing, history, re-run failed, cancel that kills whole process trees, and a "copy failed logs" button.

Docs, the access-matrix pattern, and full .NET and React examples: https://github.com/Software-First-Gr/no-qa-team

Made by [Software First](https://softwarefirst.gr). MIT.
