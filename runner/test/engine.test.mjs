import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { normalize } from '../src/config.mjs';
import { Runner } from '../src/engine.mjs';

const node = (code) => [process.execPath, '-e', code];

function make(raw) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'noqa-engine-'));
  return new Runner(normalize(raw, root));
}

test('phases run in order; a failed dependency skips what depends on it', async () => {
  const r = make({
    phases: [{ id: 'build' }, { id: 'tests', parallel: 2 }],
    suites: [
      { id: 'build', phase: 'build', run: node('process.exit(1)'), parser: 'none' },
      { id: 'unit', phase: 'tests', run: node('console.log("ℹ pass 1")'), after: ['build'] },
      { id: 'lint', phase: 'tests', run: node('console.log("ℹ pass 3")') },
    ],
  });
  const res = await r.run('all');
  assert.equal(res.suites.build.status, 'failed');
  assert.equal(res.suites.unit.status, 'skipped');
  assert.match(res.suites.unit.reason, /build did not pass/);
  assert.equal(res.suites.lint.status, 'passed');
  assert.deepEqual(res.suites.lint.counts, { passed: 3, failed: 0, skipped: 0 });
  assert.equal(res.ok, false);
});

test('a missing need skips the suite with the probe hint instead of failing it', async () => {
  const r = make({
    suites: [{ id: 'db', run: node(''), needs: ['postgres'] }],
    probes: { postgres: async () => 'Start Postgres first' },
  });
  const res = await r.run('all');
  assert.equal(res.suites.db.status, 'skipped');
  assert.equal(res.suites.db.reason, 'Start Postgres first');
  assert.equal(res.ok, true);
});

test('exit 0 with failed tests in the summary, or with zero tests, still fails', async () => {
  const r = make({
    suites: [
      { id: 'liar', run: node('console.log("Passed!  - Failed: 2, Passed: 1, Skipped: 0")') },
      { id: 'empty', run: node('console.log("ℹ pass 0\\nℹ fail 0")') },
    ],
  });
  const res = await r.run('all');
  assert.match(res.suites.liar.reason, /2 test\(s\) failed/);
  assert.match(res.suites.empty.reason, /no tests ran/);
});

test('coverage gate fails when the report never appears', async () => {
  const r = make({ suites: [{ id: 'cov', run: node('console.log("ℹ pass 1")'), coverage: { line: 80 } }] });
  const res = await r.run('all');
  assert.equal(res.suites.cov.status, 'failed');
  assert.match(res.suites.cov.reason, /no Cobertura report/);
});

test('coverage gate reads the report the suite wrote into NOQA_COVERAGE_DIR', async () => {
  const xml = '<coverage line-rate="0.9" branch-rate="0.75"><packages></packages></coverage>';
  const write = `require("fs").writeFileSync(require("path").join(process.env.NOQA_COVERAGE_DIR,"cobertura-coverage.xml"),${JSON.stringify(xml)});console.log("ℹ pass 1")`;
  const r = make({ suites: [{ id: 'cov', run: node(write), coverage: { line: 85, branch: 80 } }] });
  const res = await r.run('all');
  assert.equal(res.suites.cov.status, 'failed');
  assert.equal(res.suites.cov.reason, 'coverage: branch 75% < 80%');
  assert.equal(res.suites.cov.coverage.line, 90);
});

test('plan pulls in dependencies, keeps phase order, honours opt-in and presets', () => {
  const r = make({
    phases: [{ id: 'a' }, { id: 'b' }],
    suites: [
      { id: 'build', phase: 'a', run: 'true' },
      { id: 'e2e', phase: 'b', run: 'true', after: ['build'], optIn: true },
      { id: 'unit', phase: 'b', run: 'true', after: ['build'] },
    ],
    presets: { browser: ['e2e'] },
  });
  assert.deepEqual(r.plan('all'), ['build', 'unit']);
  assert.deepEqual(r.plan({ preset: 'browser' }), ['build', 'e2e']);
  assert.deepEqual(r.plan(['unit']), ['build', 'unit']);
  assert.throws(() => r.plan(['ghost']), /Unknown suite/);
});

test('history drives --failed and the lock blocks a second run', async () => {
  const r = make({ suites: [{ id: 'ok', run: node('console.log("ℹ pass 1")') }, { id: 'bad', run: node('process.exit(3)') }] });
  await r.run('all');
  assert.deepEqual(r.lastFailed(), ['bad']);
  assert.match(r.failedLogs(), /### bad \(bad\): exit code 3/);
  fs.writeFileSync(r.lockFile, JSON.stringify({ pid: process.pid, label: 'other' }));
  await assert.rejects(r.run('all'), /Another run is in progress/);
  fs.unlinkSync(r.lockFile);
  // a lock left by a dead process does not block
  fs.writeFileSync(r.lockFile, JSON.stringify({ pid: 999999, label: 'stale' }));
  assert.equal(r.lockHolder(), null);
});

test('cancel kills the whole process tree, grandchildren included', { skip: process.platform === 'win32' }, async () => {
  const marker = path.join(os.tmpdir(), `noqa-grandchild-${process.pid}`);
  // the suite starts a grandchild that would write a file after 3 s
  const grandchild = `setTimeout(()=>require("fs").writeFileSync(${JSON.stringify(marker)},"alive"),3000)`;
  const suite = `require("child_process").spawn(process.execPath,["-e",${JSON.stringify(grandchild)}],{stdio:"inherit"});setTimeout(()=>{},10000)`;
  const r = make({ suites: [{ id: 'slow', run: node(suite) }, { id: 'later', run: node('') }] });
  const p = r.run('all');
  await new Promise((res) => setTimeout(res, 700));
  assert.equal(r.cancel(), true);
  const res = await p;
  assert.equal(res.suites.slow.status, 'cancelled');
  assert.equal(res.suites.later.status, 'cancelled');
  await new Promise((res) => setTimeout(res, 3200));
  assert.equal(fs.existsSync(marker), false, 'grandchild survived the cancel');
});
