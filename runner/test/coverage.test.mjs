import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { checkCoverage, readPackages, dotnetCoverageArgs } from '../src/coverage.mjs';

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');

test('reads every package plus the total', () => {
  const pkgs = readPackages(fs.readFileSync(path.join(fixtures, 'coverage.cobertura.xml'), 'utf8'));
  assert.deepEqual(pkgs.find((p) => p.name === 'Shop.Core'), { name: 'Shop.Core', line: 92.5, branch: 81 });
  assert.deepEqual(pkgs.find((p) => p.name === '*'), { name: '*', line: 80, branch: 60 });
});

test('passes above the floor, fails below it with both misses named', () => {
  assert.equal(checkCoverage({ package: 'Shop.Core', line: 90, branch: 80 }, fixtures).ok, true);
  const r = checkCoverage({ package: 'Shop.Web', line: 50, branch: 30 }, fixtures);
  assert.equal(r.ok, false);
  assert.match(r.reason, /line 40% < 50%.*branch 20% < 30%/);
});

test('a missing report or package fails: a gate that stops measuring is no gate', () => {
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'noqa-'));
  assert.match(checkCoverage({ line: 1 }, empty).reason, /no Cobertura report/);
  assert.match(checkCoverage({ package: 'Nope', line: 1 }, fixtures).reason, /"Nope" is not in the report/);
});

test('coverlet args include only the gated assembly', () => {
  const a = dotnetCoverageArgs('Shop.Core', '/tmp/x');
  assert.ok(a.includes('XPlat Code Coverage'));
  assert.ok(a.some((x) => x.endsWith('Include=[Shop.Core]*')));
});
