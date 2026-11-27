// The whole repo in one dashboard: the runner's own tests and both examples.
// This is also the demo: .NET and React side by side, one runner.
//
//   node runner/bin/cli.mjs          dashboard
//   node runner/bin/cli.mjs run      terminal (exit code 0 = all good)

/** @type {import('no-qa-team').Config} */
export default {
  name: 'no-qa-team',
  port: 5990,

  phases: [
    { id: 'build', name: 'Build' },
    { id: 'fast', name: 'Fast checks', parallel: 4 },
    { id: 'browser', name: 'Browser', parallel: 2 },
  ],

  suites: [
    // --- the runner itself
    {
      id: 'runner',
      phase: 'fast',
      name: 'Runner self-tests',
      desc: 'Parsers, coverage gate, planning, locking, and cancel killing whole process trees.',
      cwd: 'runner',
      run: 'node --test test/',
      needs: ['node'],
      est: 6,
    },

    // --- .NET example
    {
      id: 'dotnet-build',
      phase: 'build',
      name: '.NET: build (Release)',
      desc: 'Once, in Release. The .NET suites below run --no-build against it.',
      cwd: 'examples/dotnet-blazor',
      run: 'dotnet build Bookshop.slnx -c Release',
      needs: ['dotnet'],
      parser: 'none',
      est: 25,
    },
    {
      id: 'dotnet-unit',
      phase: 'fast',
      name: '.NET: unit tests',
      cwd: 'examples/dotnet-blazor',
      run: 'dotnet test tests/Bookshop.Core.Tests -c Release --no-build',
      after: ['dotnet-build'],
      needs: ['dotnet'],
      coverage: { dotnet: 'Bookshop.Core', line: 90, branch: 80 },
      est: 8,
    },
    {
      id: 'dotnet-inventory',
      phase: 'fast',
      name: '.NET: access matrix inventory',
      cwd: 'examples/dotnet-blazor',
      run: 'dotnet test tests/Bookshop.E2E -c Release --no-build --filter Category=Inventory',
      after: ['dotnet-build'],
      needs: ['dotnet'],
      est: 5,
    },
    {
      id: 'dotnet-matrix',
      phase: 'browser',
      name: '.NET: access matrix in the browser',
      desc: 'Blazor. 5 personas × 12 visits. One planted bug, pinned as known gaps.',
      cwd: 'examples/dotnet-blazor',
      run: 'dotnet test tests/Bookshop.E2E -c Release --no-build --filter Category=E2E',
      after: ['dotnet-build'],
      needs: ['dotnet'],
      est: 15,
    },

    // --- React example
    {
      id: 'react-install',
      phase: 'build',
      name: 'React: install',
      cwd: 'examples/react-vite',
      run: 'npm ci --no-fund --no-audit',
      needs: ['npm'],
      parser: 'none',
      est: 15,
    },
    {
      id: 'react-typecheck',
      phase: 'fast',
      name: 'React: type check',
      cwd: 'examples/react-vite',
      run: 'npx tsc --noEmit',
      after: ['react-install'],
      parser: 'none',
      est: 4,
    },
    {
      id: 'react-unit',
      phase: 'fast',
      name: 'React: unit tests + matrix inventory',
      cwd: 'examples/react-vite',
      run: 'npx vitest run --coverage --coverage.reporter=cobertura --coverage.reportsDirectory="$NOQA_COVERAGE_DIR"',
      after: ['react-install'],
      coverage: { line: 95, branch: 90 },
      est: 5,
    },
    {
      id: 'react-matrix',
      phase: 'browser',
      name: 'React: access matrix in the browser',
      desc: 'Vite + React Router. Production build, real sign-in, 5 personas × 11 visits.',
      cwd: 'examples/react-vite',
      run: 'npx playwright test',
      after: ['react-install'],
      est: 15,
    },
  ],

  presets: {
    fast: ['runner', 'dotnet-unit', 'dotnet-inventory', 'react-typecheck', 'react-unit'],
    dotnet: ['dotnet-unit', 'dotnet-inventory', 'dotnet-matrix'],
    react: ['react-typecheck', 'react-unit', 'react-matrix'],
    complete: '*',
  },
};
