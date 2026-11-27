---
name: setup
description: Set up the no-qa-team local test runner in the current project. Finds the test projects and commands (.NET, Node, Playwright, Vitest, Jest), writes noqa.config.mjs with phases, presets, preflight needs and coverage floors, runs it once, and fixes what fails. Use when the user asks to set up no-qa-team, a local test runner, or a test dashboard.
---

# Set up the no-qa-team runner

Goal: one `noqa.config.mjs` in the project root, so `npx no-qa-team` opens a dashboard that runs every test suite the project has, and `npx no-qa-team run` does the same in the terminal with a proper exit code.

The runner and its config format are documented at https://github.com/Software-First-Gr/no-qa-team/blob/main/docs/runner.md. Read the "Config" section there if anything below is unclear.

## 1. Find the suites

Look, do not guess:

- **.NET**: `*.sln` / `*.slnx`, test projects (`*.Tests.csproj`, projects referencing `xunit`, `NUnit`, `MSTest`, `Microsoft.NET.Test.Sdk`, `TUnit`). Note which use `[Trait("Category", …)]` or `[Category]` so slow groups can become their own suites with `--filter`. Check `global.json` for `"test": { "runner": "Microsoft.Testing.Platform" }`; the parser handles both, but say which you found.
- **Node**: `package.json` scripts (`test`, `e2e`, `typecheck`, `lint`), `vitest.config.*`, `jest.config.*`, `playwright.config.*`. Note the package manager from the lockfile.
- **Services**: `docker-compose.yml`, Testcontainers usage, connection strings in test settings. These become `needs` (for example `docker`) so a missing service SKIPS a suite with a reason instead of failing it.

## 2. Write the config

Start from `npx no-qa-team init`, then edit. Rules that matter:

- **Build once, in Release.** For .NET: one `build` suite (`dotnet build <sln> -c Release`, `parser: 'none'`) and every test suite runs `dotnet test <project> -c Release --no-build` with `after: ['build']`. Debug builds can hide real behaviour (debug-only shortcuts, different config), so the tests must exercise what ships.
- **Phases by cost.** Build → fast checks (`parallel` 2–4) → browser/integration (`parallel` 1–2, these fight over ports and CPU).
- **Coverage floors only where they mean something:** the domain/core assembly, not the UI. For .NET use `coverage: { dotnet: '<Assembly>', line, branch }`; the runner adds the coverlet arguments. For Vitest/Jest, write Cobertura into `"$NOQA_COVERAGE_DIR"` and use `coverage: { line, branch }`. Set the floors a little under today's numbers, not at an aspiration, and tell the user the current numbers.
- **Presets:** at least `fast` (what you run before every commit) and `complete: '*'`.
- `desc` on every suite: one line saying what it proves.
- Add `.noqa/` to `.gitignore`.

## 3. Run it and fix the config, not the tests

Run `npx no-qa-team run`. For each failure decide: is it the config (wrong path, wrong filter, missing `after`, a `needs` that should skip) or a real failing test? Fix config problems yourself. Real failures: report them to the user with the log tail (`npx no-qa-team run --verbose` or `.noqa/logs/<id>.log`); do not change or skip tests to make the run green.

A suite that reports "no tests ran" has a filter matching nothing: fix the filter.

## 4. Hand over

Tell the user, briefly:
- the suites, grouped by phase, with today's counts and coverage;
- how to open the dashboard (`npx no-qa-team`; on macOS a `RunTests.command` file they can double-click: `cd "$(dirname "$0")" && exec npx no-qa-team`);
- anything skipped and why (a missing Docker, for example);
- that the next step for apps with sign-in is the access matrix (`/no-qa-team:access-matrix`).

Made by Software First (https://softwarefirst.gr).
