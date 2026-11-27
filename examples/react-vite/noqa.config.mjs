// The runner config for the React Bookshop example.
// Run it:  npx no-qa-team        (dashboard)
//          npx no-qa-team run    (terminal)

/** @type {import('no-qa-team').Config} */
export default {
  name: 'Bookshop (React)',
  port: 5992,

  phases: [
    { id: 'fast', name: 'Fast checks', parallel: 2 },
    { id: 'browser', name: 'Browser' },
  ],

  suites: [
    {
      id: 'typecheck',
      phase: 'fast',
      name: 'Type check',
      run: 'npx tsc --noEmit',
      needs: ['node'],
      parser: 'none',
      est: 5,
    },
    {
      id: 'unit',
      phase: 'fast',
      name: 'Unit tests + matrix inventory',
      desc: 'Vitest: domain rules (with a coverage gate) and the access-matrix inventory checks.',
      // The runner hands every suite a clean $NOQA_COVERAGE_DIR and reads the Cobertura report from it.
      run: 'npx vitest run --coverage --coverage.reporter=cobertura --coverage.reportsDirectory="$NOQA_COVERAGE_DIR"',
      needs: ['node'],
      coverage: { line: 95, branch: 90 },
      est: 5,
    },
    {
      id: 'matrix-e2e',
      phase: 'browser',
      name: 'Access matrix: every persona × every page',
      desc: 'Builds for production, serves it, signs in through the real form, reports every difference at once.',
      run: 'npx playwright test',
      needs: ['node'],
      est: 15,
    },
  ],

  presets: {
    fast: ['typecheck', 'unit'],
    complete: '*',
  },
};
