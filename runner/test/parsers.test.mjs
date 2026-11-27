import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarize, dotnetVstest, dotnetMtp, playwright, vitest, jest, nodeTest } from '../src/parsers.mjs';

test('dotnet VSTest one-liners are summed across projects', () => {
  const log = `Passed!  - Failed:     0, Passed:    12, Skipped:     1, Total:    13, Duration: 1 s - A.Tests.dll (net10.0)
Failed!  - Failed:     2, Passed:     5, Skipped:     0, Total:     7, Duration: 2 s - B.Tests.dll (net10.0)`;
  assert.deepEqual(dotnetVstest(log), { passed: 17, failed: 2, skipped: 1 });
});

test('dotnet Microsoft.Testing.Platform summary block', () => {
  const log = `Test run summary: Failed! - bin/Release/net10.0/App.Tests.dll (net10.0|arm64)
  total: 10
  failed: 1
  succeeded: 8
  skipped: 1
  duration: 3s 120ms`;
  assert.deepEqual(dotnetMtp(log), { passed: 8, failed: 1, skipped: 1 });
});

test('playwright counts flaky as passed', () => {
  const log = `Running 9 tests using 3 workers\n\n  1 failed\n    [chromium] › a.spec.ts:3:1 › x\n  1 flaky\n  6 passed (4.2s)\n  1 skipped`;
  assert.deepEqual(playwright(log), { passed: 7, failed: 1, skipped: 1 });
});

test('vitest and jest summaries', () => {
  assert.deepEqual(vitest(' Test Files  2 passed (2)\n      Tests  3 failed | 9 passed | 1 skipped (13)'), { passed: 9, failed: 3, skipped: 1 });
  assert.deepEqual(jest('Tests:       1 failed, 1 skipped, 10 passed, 12 total'), { passed: 10, failed: 1, skipped: 1 });
});

test('node --test spec reporter', () => {
  assert.deepEqual(nodeTest('ℹ tests 6\nℹ pass 5\nℹ fail 1\nℹ skipped 0'), { passed: 5, failed: 1, skipped: 0 });
});

test('auto picks the right parser, strips colour, and returns null on unknown logs', () => {
  assert.deepEqual(summarize('\x1b[32m      Tests  4 passed (4)\x1b[0m'), { passed: 4, failed: 0, skipped: 0 });
  assert.equal(summarize('Build succeeded.\n    0 Warning(s)'), null);
  assert.equal(summarize('Passed!  - Failed: 0, Passed: 1, Skipped: 0', 'none'), null);
  assert.throws(() => summarize('', 'nope'), /Unknown parser/);
});
