// Preflight probes. A suite lists what it `needs`; if a need is missing the
// suite is SKIPPED with the reason shown, not failed. A missing Docker daemon
// is not a bug in your code.
//
// Built in: dotnet, docker, node, npm, pnpm, git, and "cmd:<binary>" for any
// program on PATH. Add your own in noqa.config.mjs under `probes`.

import { spawn } from 'node:child_process';

export function exec(cmd, args, { timeout = 15000, cwd } = {}) {
  return new Promise((resolve) => {
    let out = '';
    let child;
    try {
      child = spawn(cmd, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) {
      return resolve({ code: -1, out: String(e.message) });
    }
    const timer = setTimeout(() => child.kill('SIGKILL'), timeout);
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('error', (e) => { clearTimeout(timer); resolve({ code: -1, out: e.message }); });
    child.on('close', (code) => { clearTimeout(timer); resolve({ code: code ?? -1, out: out.trim() }); });
  });
}

const version = (cmd, args, hint) => async () => {
  const r = await exec(cmd, args);
  return r.code === 0 ? { ok: true, detail: r.out.split('\n')[0] } : { ok: false, detail: hint };
};

export const BUILTIN = {
  dotnet: version('dotnet', ['--version'], 'dotnet SDK not found on PATH (https://dot.net)'),
  node: version('node', ['--version'], 'node not found on PATH'),
  npm: version('npm', ['--version'], 'npm not found on PATH'),
  pnpm: version('pnpm', ['--version'], 'pnpm not found on PATH (corepack enable)'),
  git: version('git', ['--version'], 'git not found on PATH'),
  docker: async () => {
    const r = await exec('docker', ['info', '--format', '{{.ServerVersion}}'], { timeout: 10000 });
    if (r.code === 0) return { ok: true, detail: `Docker ${r.out}` };
    return { ok: false, detail: r.code === -1 ? 'docker not found on PATH' : 'Docker is installed but not running' };
  },
};

/**
 * Resolve one need to { ok, detail }.
 * A custom probe may be: an async function returning boolean | string | {ok, detail},
 * or { cmd, args?, hint? } which passes when the command exits 0.
 */
export async function probe(name, custom = {}, cwd) {
  try {
    const c = custom[name];
    if (typeof c === 'function') {
      const r = await c();
      if (typeof r === 'boolean') return { ok: r, detail: r ? 'ok' : `${name} check failed` };
      if (typeof r === 'string') return { ok: false, detail: r };
      return { ok: !!r?.ok, detail: r?.detail ?? (r?.ok ? 'ok' : `${name} check failed`) };
    }
    if (c && typeof c === 'object') {
      const r = await exec(c.cmd, c.args ?? [], { cwd, timeout: c.timeout ?? 15000 });
      return r.code === 0 ? { ok: true, detail: r.out.split('\n')[0] || 'ok' } : { ok: false, detail: c.hint ?? `${c.cmd} failed` };
    }
    if (BUILTIN[name]) return await BUILTIN[name]();
    if (name.startsWith('cmd:')) {
      const bin = name.slice(4);
      const r = await exec(process.platform === 'win32' ? 'where' : 'which', [bin]);
      return r.code === 0 ? { ok: true, detail: r.out.split('\n')[0] } : { ok: false, detail: `${bin} not found on PATH` };
    }
    return { ok: false, detail: `unknown need "${name}": add it under probes in noqa.config.mjs` };
  } catch (e) {
    return { ok: false, detail: `${name} probe crashed: ${e.message}` };
  }
}
