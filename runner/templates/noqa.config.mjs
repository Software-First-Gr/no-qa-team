// noqa.config.mjs: what your project's tests are and how to run them.
// Docs: https://github.com/Software-First-Gr/no-qa-team/blob/main/docs/config.md

/** @type {import('no-qa-team').Config} */
export default {
  name: 'My project',

  // Phases run in order. Suites inside a phase run side by side, up to `parallel`.
  phases: [
    { id: 'build', name: 'Build' },
    { id: 'fast', name: 'Fast checks', parallel: 4 },
    { id: 'slow', name: 'Browser & integration', parallel: 2 },
  ],

  suites: [
    {
      id: 'build',
      phase: 'build',
      name: 'Build (Release)',
      desc: 'Build once in Release. Every test suite below runs --no-build against this output.',
      run: 'dotnet build -c Release',
      needs: ['dotnet'],
      parser: 'none',
      est: 40,
    },
    {
      id: 'unit',
      phase: 'fast',
      name: 'Unit tests',
      run: 'dotnet test tests/MyApp.Tests -c Release --no-build',
      after: ['build'],
      needs: ['dotnet'],
      // Fails the suite when coverage of this assembly drops under the floor,
      // and when the report goes missing.
      coverage: { dotnet: 'MyApp.Core', line: 80, branch: 70 },
      est: 15,
    },
    // {
    //   id: 'web-unit',
    //   phase: 'fast',
    //   name: 'Web unit tests',
    //   cwd: 'web',
    //   run: 'npx vitest run --coverage --coverage.reporter=cobertura --coverage.reportsDirectory="$NOQA_COVERAGE_DIR"',
    //   needs: ['node'],
    //   // no `report` given: the runner looks in $NOQA_COVERAGE_DIR, a clean folder per run
    //   coverage: { line: 80, branch: 70 },
    // },
    // {
    //   id: 'e2e',
    //   phase: 'slow',
    //   name: 'Access matrix (browser)',
    //   run: 'dotnet test tests/MyApp.E2E -c Release --no-build --filter Category=E2E',
    //   after: ['build'],
    //   needs: ['dotnet', 'docker'],
    //   est: 90,
    // },
  ],

  // Buttons on the dashboard, and `npx no-qa-team run <preset>` on the command line.
  presets: {
    fast: ['unit'],
    complete: '*',
  },

  // Custom preflight checks. A suite that `needs` a missing one is skipped, with this hint.
  probes: {
    // postgres: { cmd: 'pg_isready', args: ['-h', 'localhost'], hint: 'Start Postgres: docker compose up -d db' },
  },
};
