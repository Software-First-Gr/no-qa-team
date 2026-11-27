// Loads and checks noqa.config.mjs. Every mistake is reported at once, with
// the suite it belongs to, so a typo never turns into a silently skipped suite.

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { PARSERS } from './parsers.mjs';

export const CONFIG_NAMES = ['noqa.config.mjs', 'noqa.config.js'];

/** Walk up from start until a config file is found. */
export function findConfig(start = process.cwd()) {
  let dir = path.resolve(start);
  for (;;) {
    for (const n of CONFIG_NAMES) {
      const p = path.join(dir, n);
      if (fs.existsSync(p)) return p;
    }
    const up = path.dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}

export async function loadConfig(file) {
  const mod = await import(pathToFileURL(file).href + `?t=${Date.now()}`);
  const raw = typeof mod.default === 'function' ? await mod.default() : mod.default;
  return normalize(raw, path.dirname(file));
}

/** Validate and fill defaults. Throws one Error listing every problem. */
export function normalize(raw, root) {
  const errors = [];
  if (!raw || typeof raw !== 'object') throw new Error('noqa.config.mjs must `export default { ... }`');

  const phases = (raw.phases ?? [{ id: 'tests', name: 'Tests' }]).map((p, i) => {
    if (!p.id) errors.push(`phases[${i}] has no id`);
    return { id: p.id, name: p.name ?? p.id, parallel: Math.max(1, p.parallel ?? 1) };
  });
  const phaseIds = new Set(phases.map((p) => p.id));

  const ids = new Set();
  const suites = (raw.suites ?? []).map((s, i) => {
    const at = s.id ? `suite "${s.id}"` : `suites[${i}]`;
    if (!s.id) errors.push(`${at} has no id`);
    else if (!/^[a-z0-9][a-z0-9-_.]*$/i.test(s.id)) errors.push(`${at}: id may only use letters, digits, - _ .`);
    else if (ids.has(s.id)) errors.push(`${at} is declared twice`);
    ids.add(s.id);
    const phase = s.phase ?? phases[0]?.id;
    if (!phaseIds.has(phase)) errors.push(`${at}: phase "${phase}" is not in phases`);
    if (!s.run || (Array.isArray(s.run) && s.run.length === 0)) errors.push(`${at} has no run command`);
    if (typeof s.parser === 'string' && !['auto', 'none'].includes(s.parser) && !PARSERS[s.parser]) {
      errors.push(`${at}: unknown parser "${s.parser}" (known: auto, none, ${Object.keys(PARSERS).join(', ')})`);
    }
    if (s.coverage) {
      const c = s.coverage;
      if (c.line == null && c.branch == null) errors.push(`${at}: coverage needs a line and/or branch floor`);
    }
    return {
      id: s.id,
      phase,
      name: s.name ?? s.id,
      desc: s.desc ?? '',
      run: s.run,
      cwd: path.resolve(root, s.cwd ?? '.'),
      env: s.env ?? {},
      after: [].concat(s.after ?? []),
      needs: [].concat(s.needs ?? []),
      parser: s.parser ?? 'auto',
      coverage: s.coverage ?? null,
      est: s.est ?? 30,
      timeout: s.timeout ?? null,
      optIn: !!s.optIn,
    };
  });

  for (const s of suites) {
    for (const a of s.after) {
      if (!ids.has(a)) errors.push(`suite "${s.id}": after "${a}" is not a suite`);
      const dep = suites.find((x) => x.id === a);
      if (dep && phases.findIndex((p) => p.id === dep.phase) > phases.findIndex((p) => p.id === s.phase)) {
        errors.push(`suite "${s.id}" runs after "${a}", but "${a}" is in a later phase`);
      }
    }
  }

  const presets = {};
  for (const [name, list] of Object.entries(raw.presets ?? {})) {
    presets[name] = list === '*' ? suites.map((s) => s.id) : list;
    for (const id of presets[name]) if (!ids.has(id)) errors.push(`preset "${name}": "${id}" is not a suite`);
  }

  if (suites.length === 0) errors.push('no suites declared');
  if (errors.length) throw new Error('noqa.config.mjs has problems:\n  - ' + errors.join('\n  - '));

  return {
    root,
    name: raw.name ?? path.basename(root),
    port: raw.port ?? 5990,
    stateDir: path.resolve(root, raw.stateDir ?? '.noqa'),
    logLines: raw.logLines ?? 6000,
    history: raw.history ?? 30,
    phases,
    suites,
    presets,
    probes: raw.probes ?? {},
  };
}
