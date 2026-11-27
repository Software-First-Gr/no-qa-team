import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalize } from '../src/config.mjs';

const ok = { phases: [{ id: 'a' }, { id: 'b', parallel: 3 }], suites: [{ id: 'build', phase: 'a', run: 'true' }, { id: 'unit', phase: 'b', run: ['node', '-v'], after: 'build' }], presets: { all: '*' } };

test('fills defaults', () => {
  const c = normalize(ok, '/proj');
  assert.equal(c.suites[1].after[0], 'build');
  assert.equal(c.suites[0].parser, 'auto');
  assert.equal(c.phases[1].parallel, 3);
  assert.deepEqual(c.presets.all, ['build', 'unit']);
  assert.equal(c.stateDir, '/proj/.noqa');
});

test('reports every problem at once', () => {
  const bad = {
    phases: [{ id: 'a' }, { id: 'b' }],
    suites: [
      { id: 'x', phase: 'b', run: 'true' },
      { id: 'x', phase: 'a', run: 'true' },
      { id: 'y', phase: 'zzz' },
      { id: 'z', phase: 'a', run: 'true', after: ['x', 'ghost'], parser: 'magic', coverage: {} },
    ],
    presets: { fast: ['nope'] },
  };
  const msg = assert.throws(() => normalize(bad, '/p'), (e) => {
    for (const bit of ['declared twice', 'phase "zzz"', 'no run command', '"ghost" is not a suite', 'later phase', 'unknown parser "magic"', 'line and/or branch', 'preset "fast"']) {
      assert.match(e.message, new RegExp(bit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    }
    return true;
  });
});
