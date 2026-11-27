// The runner config for the Bookshop example.
// Run it:  npx no-qa-team        (dashboard)
//          npx no-qa-team run    (terminal)

/** @type {import('no-qa-team').Config} */
export default {
  name: 'Bookshop (.NET)',
  port: 5990,

  phases: [
    { id: 'build', name: 'Build' },
    { id: 'fast', name: 'Fast checks', parallel: 2 },
    { id: 'browser', name: 'Browser' },
  ],

  suites: [
    {
      id: 'build',
      phase: 'build',
      name: 'Build (Release)',
      desc: 'Once, in Release. Every suite below runs --no-build against it, so you test what you ship.',
      run: 'dotnet build Bookshop.slnx -c Release',
      needs: ['dotnet'],
      parser: 'none',
      est: 25,
    },
    {
      id: 'unit',
      phase: 'fast',
      name: 'Unit tests',
      desc: 'Domain rules: totals, discounts, order states, who may see an order.',
      run: 'dotnet test tests/Bookshop.Core.Tests -c Release --no-build',
      after: ['build'],
      needs: ['dotnet'],
      coverage: { dotnet: 'Bookshop.Core', line: 90, branch: 80 },
      est: 8,
    },
    {
      id: 'matrix-inventory',
      phase: 'fast',
      name: 'Access matrix: inventory',
      desc: 'No browser. Every page has an audience, no stale entries, every known gap is real and explained.',
      run: 'dotnet test tests/Bookshop.E2E -c Release --no-build --filter Category=Inventory',
      after: ['build'],
      needs: ['dotnet'],
      est: 5,
    },
    {
      id: 'matrix-e2e',
      phase: 'browser',
      name: 'Access matrix: every persona × every page',
      desc: 'Real sign-in, real browser. Reports every difference from the spec at once.',
      run: 'dotnet test tests/Bookshop.E2E -c Release --no-build --filter Category=E2E',
      after: ['build'],
      needs: ['dotnet'],
      est: 15,
    },
  ],

  presets: {
    fast: ['unit', 'matrix-inventory'],
    complete: '*',
  },
};
