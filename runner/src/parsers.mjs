// Summary parsers: turn a suite's log into { passed, failed, skipped }.
// Each parser returns null when the log holds nothing it recognises, so
// "auto" can try them in turn. Counts are summed when a log holds several
// summaries (one per test project, for example).

const ANSI = /\x1b\[[0-9;?]*[ -\/]*[@-~]/g;
export const stripAnsi = (s) => s.replace(ANSI, '');

const sum = (list) =>
  list.length === 0
    ? null
    : list.reduce(
        (a, b) => ({ passed: a.passed + b.passed, failed: a.failed + b.failed, skipped: a.skipped + b.skipped }),
        { passed: 0, failed: 0, skipped: 0 },
      );

// dotnet test (VSTest): "Passed!  - Failed:     0, Passed:    12, Skipped:     0, Total:    12"
export function dotnetVstest(text) {
  const out = [];
  const re = /(?:Passed|Failed)!\s+-\s+Failed:\s+(\d+),\s+Passed:\s+(\d+),\s+Skipped:\s+(\d+)/g;
  for (const m of text.matchAll(re)) out.push({ failed: +m[1], passed: +m[2], skipped: +m[3] });
  return sum(out);
}

// dotnet test (Microsoft.Testing.Platform):
//   Test run summary: Passed! - bin/Release/net10.0/App.Tests.dll (net10.0|arm64)
//     total: 12
//     failed: 0
//     succeeded: 12
//     skipped: 0
export function dotnetMtp(text) {
  const out = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (!/Test run summary:/.test(lines[i])) continue;
    const r = { passed: 0, failed: 0, skipped: 0 };
    let seen = false;
    for (let j = i + 1; j < Math.min(lines.length, i + 12); j++) {
      const m = lines[j].match(/^\s*(failed|succeeded|skipped):\s*(\d+)/);
      if (!m) continue;
      seen = true;
      if (m[1] === 'failed') r.failed = +m[2];
      if (m[1] === 'succeeded') r.passed = +m[2];
      if (m[1] === 'skipped') { r.skipped = +m[2]; break; }
    }
    if (seen) out.push(r);
  }
  return sum(out);
}

// Playwright Test list/line reporter: "  12 passed (3.4s)", "  2 failed", "  1 skipped", "  1 flaky"
export function playwright(text) {
  const r = { passed: 0, failed: 0, skipped: 0 };
  let seen = false;
  for (const m of text.matchAll(/^\s+(\d+) (passed|failed|skipped|flaky|did not run)\b/gm)) {
    seen = true;
    const n = +m[1];
    if (m[2] === 'passed' || m[2] === 'flaky') r.passed += n;
    else if (m[2] === 'failed') r.failed += n;
    else r.skipped += n;
  }
  return seen ? r : null;
}

// Vitest: "      Tests  3 failed | 9 passed | 1 skipped (13)"
export function vitest(text) {
  const out = [];
  for (const m of text.matchAll(/^\s*Tests\s{2,}(.+?)\s*\(\d+\)\s*$/gm)) {
    const r = { passed: 0, failed: 0, skipped: 0 };
    for (const p of m[1].matchAll(/(\d+) (passed|failed|skipped|todo)/g)) {
      if (p[2] === 'passed') r.passed += +p[1];
      else if (p[2] === 'failed') r.failed += +p[1];
      else r.skipped += +p[1];
    }
    out.push(r);
  }
  return sum(out);
}

// Jest: "Tests:       1 failed, 1 skipped, 10 passed, 12 total"
export function jest(text) {
  const out = [];
  for (const m of text.matchAll(/^Tests:\s+(.+?\d+ total)\s*$/gm)) {
    const r = { passed: 0, failed: 0, skipped: 0 };
    for (const p of m[1].matchAll(/(\d+) (passed|failed|skipped|todo)/g)) {
      if (p[2] === 'passed') r.passed += +p[1];
      else if (p[2] === 'failed') r.failed += +p[1];
      else r.skipped += +p[1];
    }
    out.push(r);
  }
  return sum(out);
}

// node --test (spec or TAP reporter): "ℹ pass 5" / "# pass 5"
export function nodeTest(text) {
  const r = { passed: 0, failed: 0, skipped: 0 };
  let seen = false;
  for (const m of text.matchAll(/^[#ℹ] (pass|fail|skipped|todo) (\d+)\s*$/gm)) {
    seen = true;
    if (m[1] === 'pass') r.passed += +m[2];
    else if (m[1] === 'fail') r.failed += +m[2];
    else r.skipped += +m[2];
  }
  return seen ? r : null;
}

export const PARSERS = {
  'dotnet-vstest': dotnetVstest,
  'dotnet-mtp': dotnetMtp,
  dotnet: (t) => dotnetVstest(t) ?? dotnetMtp(t),
  playwright,
  vitest,
  jest,
  'node-test': nodeTest,
};

/**
 * @param {string} text   the suite's log
 * @param {string|Function|false} parser  a PARSERS key, "auto", a function, or false for none
 */
export function summarize(text, parser = 'auto') {
  if (parser === false || parser === 'none') return null;
  const clean = stripAnsi(text);
  if (typeof parser === 'function') return parser(clean) ?? null;
  if (parser !== 'auto') {
    const fn = PARSERS[parser];
    if (!fn) throw new Error(`Unknown parser "${parser}". Known: auto, none, ${Object.keys(PARSERS).join(', ')}`);
    return fn(clean);
  }
  for (const key of ['dotnet-vstest', 'dotnet-mtp', 'vitest', 'jest', 'playwright', 'node-test']) {
    const r = PARSERS[key](clean);
    if (r) return r;
  }
  return null;
}
