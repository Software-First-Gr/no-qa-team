#!/usr/bin/env node
// no-qa-team: the local test runner.
//
//   npx no-qa-team                  open the dashboard
//   npx no-qa-team run              run every suite (except opt-in ones)
//   npx no-qa-team run fast         run a preset
//   npx no-qa-team run unit e2e     run suites by id (dependencies are pulled in)
//   npx no-qa-team run --failed     re-run what failed last time
//   npx no-qa-team list             show phases, suites and presets
//   npx no-qa-team init             write a starter noqa.config.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findConfig, loadConfig } from '../src/config.mjs';
import { Runner } from '../src/engine.mjs';
import { startServer } from '../src/server.mjs';

const argv = process.argv.slice(2);
const flag = (n) => { const i = argv.indexOf(n); if (i < 0) return false; argv.splice(i, 1); return true; };
const option = (n) => { const i = argv.indexOf(n); if (i < 0) return null; const v = argv[i + 1]; argv.splice(i, 2); return v; };

const help = flag('--help') || flag('-h');
const verbose = flag('--verbose') || flag('-v');
const strict = flag('--strict');
const failedOnly = flag('--failed');
const noOpen = flag('--no-open');
const configPath = option('--config');
const portArg = option('--port');
const rel = (p) => { const r = path.relative(process.cwd(), p); return !r ? p : r.startsWith('..') ? p : r; };
const command = ['run', 'list', 'init', 'ui', 'help'].includes(argv[0]) ? argv.shift() : 'ui';

const c = process.stdout.isTTY && !process.env.NO_COLOR
  ? { g: (s) => `\x1b[32m${s}\x1b[0m`, r: (s) => `\x1b[31m${s}\x1b[0m`, y: (s) => `\x1b[33m${s}\x1b[0m`, d: (s) => `\x1b[2m${s}\x1b[0m`, b: (s) => `\x1b[1m${s}\x1b[0m` }
  : { g: String, r: String, y: String, d: String, b: String };

if (help || command === 'help') {
  const src = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8');
  console.log(src.split('\n').filter((l) => l.startsWith('//')).map((l) => l.slice(3)).join('\n'));
  console.log('\nFlags: --config <file>  --port <n>  --no-open  --verbose  --strict (skipped counts as failure)');
  process.exit(0);
}

if (command === 'init') {
  const target = path.resolve('noqa.config.mjs');
  if (fs.existsSync(target)) { console.error(c.r(`${target} already exists`)); process.exit(1); }
  const tpl = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'templates', 'noqa.config.mjs');
  fs.copyFileSync(tpl, target);
  console.log(`${c.g('✓')} wrote ${target}\n  Edit the suites, then run ${c.b('npx no-qa-team')}.\n  Add ${c.b('.noqa/')} to .gitignore.`);
  process.exit(0);
}

const file = configPath ? path.resolve(configPath) : findConfig();
if (!file) {
  console.error(c.r('No noqa.config.mjs found here or in any parent folder.') + `\nRun ${c.b('npx no-qa-team init')} to create one.`);
  process.exit(2);
}

let config;
try {
  config = await loadConfig(file);
} catch (e) {
  console.error(c.r(e.message));
  process.exit(2);
}
const runner = new Runner(config);

if (command === 'list') {
  console.log(c.b(config.name) + c.d(`  (${rel(file)})`));
  for (const p of config.phases) {
    console.log(`\n${c.b(p.name)} ${c.d(`· up to ${p.parallel} at once`)}`);
    for (const s of config.suites.filter((x) => x.phase === p.id)) {
      const meta = [s.needs.length && `needs ${s.needs.join(', ')}`, s.after.length && `after ${s.after.join(', ')}`, s.coverage && 'coverage gate', s.optIn && 'opt-in'].filter(Boolean).join(' · ');
      console.log(`  ${s.id.padEnd(20)} ${s.name}${meta ? c.d('  ' + meta) : ''}`);
    }
  }
  const presets = Object.entries(config.presets);
  if (presets.length) {
    console.log(`\n${c.b('Presets')}`);
    for (const [n, ids] of presets) console.log(`  ${n.padEnd(20)} ${ids.join(', ')}`);
  }
  process.exit(0);
}

if (command === 'ui') {
  try {
    const { address } = await startServer(runner, { port: portArg ? +portArg : config.port, open: !noOpen });
    console.log(`${c.b('no-qa-team')} · ${config.name}\n  dashboard ${c.g(address)}\n  ${c.d('Ctrl+C to stop')}`);
  } catch (e) {
    console.error(c.r(e.message));
    process.exit(1);
  }
  process.on('SIGINT', () => { runner.cancel(); setTimeout(() => process.exit(130), 300); });
} else {
  // run
  let selection = 'all';
  if (failedOnly) selection = { failed: true };
  else if (argv.length === 1 && config.presets[argv[0]] && !runner.suite(argv[0])) selection = { preset: argv[0] };
  else if (argv.length) selection = { ids: argv };

  let ids;
  try {
    ids = runner.plan(selection);
  } catch (e) {
    console.error(c.r(e.message));
    process.exit(2);
  }
  if (!ids.length) { console.log('Nothing to run.'); process.exit(0); }

  const icon = { passed: c.g('✓'), failed: c.r('✗'), skipped: c.y('–'), cancelled: c.y('■') };
  const printed = new Set();
  runner.on('state', (st) => {
    for (const [id, r] of Object.entries(st.suites)) {
      if (r.status === 'running' && !printed.has(id + ':start')) {
        printed.add(id + ':start');
        console.log(c.d(`… ${runner.suite(id).name}`));
      }
      if (['passed', 'failed', 'skipped', 'cancelled'].includes(r.status) && !printed.has(id)) {
        printed.add(id);
        const counts = r.counts ? c.d(` ${r.counts.passed} passed${r.counts.failed ? `, ${r.counts.failed} failed` : ''}${r.counts.skipped ? `, ${r.counts.skipped} skipped` : ''}`) : '';
        const cov = r.coverage?.line != null ? c.d(` · cov ${r.coverage.line}/${r.coverage.branch}`) : '';
        const time = r.durationMs ? c.d(` · ${(r.durationMs / 1000).toFixed(1)}s`) : '';
        const why = r.reason ? `  ${r.status === 'failed' ? c.r(r.reason) : c.y(r.reason)}` : '';
        console.log(`${icon[r.status]} ${runner.suite(id).name}${counts}${cov}${time}${why}`);
      }
    }
  });
  if (verbose) runner.on('log', ({ id, line }) => console.log(c.d(`  [${id}] `) + line));
  process.on('SIGINT', () => { console.log(c.y('\ncancelling…')); runner.cancel(); });

  try {
    const r = await runner.run(selection);
    const parts = [c.g(`${r.passed} passed`), r.failed && c.r(`${r.failed} failed`), r.skipped && c.y(`${r.skipped} skipped`), r.cancelled && c.y(`${r.cancelled} cancelled`)].filter(Boolean);
    console.log(`\n${c.b(r.ok ? 'All good' : 'Not good')}: ${parts.join(', ')} in ${(r.durationMs / 1000).toFixed(1)}s`);
    if (r.failed) console.log(c.d(`Logs: ${rel(runner.logDir)}/<suite>.log`));
    process.exit(r.ok && !(strict && r.skipped) ? 0 : 1);
  } catch (e) {
    console.error(c.r(e.message));
    process.exit(2);
  }
}
