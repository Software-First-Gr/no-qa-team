// The engine: plans a run, executes phases in order (suites inside a phase
// share a parallel limit), keeps logs and history, and cancels whole process
// trees. Used by both the CLI and the dashboard.

import { EventEmitter } from 'node:events';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { summarize, stripAnsi } from './parsers.mjs';
import { probe } from './probes.mjs';
import { checkCoverage, dotnetCoverageArgs } from './coverage.mjs';

const isWin = process.platform === 'win32';

export class Runner extends EventEmitter {
  constructor(config) {
    super();
    this.config = config;
    this.dir = config.stateDir;
    this.logDir = path.join(this.dir, 'logs');
    this.lockFile = path.join(this.dir, 'running.lock');
    this.historyFile = path.join(this.dir, 'history.json');
    fs.mkdirSync(this.logDir, { recursive: true });
    this.children = new Map();
    this.logs = new Map();
    this.cancelled = false;
    this.history = this.#readHistory();
    this.state = this.#idleState();
  }

  // ---------- planning ----------

  suite(id) {
    return this.config.suites.find((s) => s.id === id);
  }

  /** Resolve a selection to ordered suite ids. Pulls in `after` dependencies. */
  plan(selection) {
    const { suites, phases } = this.config;
    let ids;
    if (!selection || selection === 'all') ids = suites.filter((s) => !s.optIn).map((s) => s.id);
    else if (selection.preset) {
      ids = this.config.presets[selection.preset];
      if (!ids) throw new Error(`Unknown preset "${selection.preset}". Known: ${Object.keys(this.config.presets).join(', ') || 'none'}`);
    } else if (selection.failed) ids = this.lastFailed();
    else ids = selection.ids ?? selection;

    for (const id of ids) if (!this.suite(id)) throw new Error(`Unknown suite "${id}"`);
    const out = new Set();
    const add = (id) => {
      if (out.has(id)) return;
      for (const dep of this.suite(id).after) add(dep);
      out.add(id);
    };
    ids.forEach(add);
    const phaseIndex = (s) => phases.findIndex((p) => p.id === s.phase);
    return [...out].map((id) => this.suite(id)).sort((a, b) => phaseIndex(a) - phaseIndex(b)).map((s) => s.id);
  }

  lastFailed() {
    const last = this.history[0];
    if (!last) return [];
    return Object.entries(last.suites).filter(([, r]) => r.status === 'failed').map(([id]) => id).filter((id) => this.suite(id));
  }

  /** Median of recent durations, else the suite's own estimate (seconds). */
  expectedSeconds(id) {
    const d = this.history.map((h) => h.suites[id]).filter((r) => r?.status === 'passed' && r.durationMs).map((r) => r.durationMs / 1000).slice(0, 7).sort((a, b) => a - b);
    return d.length ? Math.round(d[Math.floor(d.length / 2)]) : this.suite(id)?.est ?? 30;
  }

  // ---------- lock ----------

  lockHolder() {
    try {
      const { pid, label, startedAt } = JSON.parse(fs.readFileSync(this.lockFile, 'utf8'));
      process.kill(pid, 0); // throws when that process is gone
      return { pid, label, startedAt };
    } catch {
      return null;
    }
  }

  isRunning() {
    return this.state.running || !!this.lockHolder();
  }

  // ---------- run ----------

  async run(selection, { label } = {}) {
    if (this.state.running) throw new Error('A run is already in progress');
    const holder = this.lockHolder();
    if (holder) throw new Error(`Another run is in progress (pid ${holder.pid}, "${holder.label}")`);

    const ids = this.plan(selection);
    if (ids.length === 0) throw new Error('Nothing to run');
    label ??= selection?.preset ?? (selection?.failed ? 'failed' : ids.length === this.config.suites.length ? 'all' : ids.join(', '));

    fs.writeFileSync(this.lockFile, JSON.stringify({ pid: process.pid, label, startedAt: Date.now() }));
    this.cancelled = false;
    this.logs.clear();
    this.state = {
      running: true,
      label,
      startedAt: Date.now(),
      finishedAt: null,
      preflight: {},
      suites: Object.fromEntries(ids.map((id) => [id, { status: 'queued', expected: this.expectedSeconds(id) }])),
    };
    this.#emitState();

    try {
      await this.#preflight(ids);
      for (const phase of this.config.phases) {
        const inPhase = ids.filter((id) => this.suite(id).phase === phase.id);
        await pool(inPhase, phase.parallel, (id) => this.#runOne(id));
      }
    } finally {
      this.state.running = false;
      this.state.finishedAt = Date.now();
      this.#saveHistory();
      try { fs.unlinkSync(this.lockFile); } catch {}
      this.#emitState();
      this.emit('done', this.result());
    }
    return this.result();
  }

  result() {
    const rows = Object.entries(this.state.suites);
    const count = (st) => rows.filter(([, r]) => r.status === st).length;
    return {
      label: this.state.label,
      ok: count('failed') === 0 && count('cancelled') === 0,
      passed: count('passed'),
      failed: count('failed'),
      skipped: count('skipped'),
      cancelled: count('cancelled'),
      durationMs: (this.state.finishedAt ?? Date.now()) - (this.state.startedAt ?? Date.now()),
      suites: this.state.suites,
    };
  }

  async #preflight(ids) {
    const needs = [...new Set(ids.flatMap((id) => this.suite(id).needs))];
    const results = await Promise.all(needs.map((n) => probe(n, this.config.probes, this.config.root)));
    needs.forEach((n, i) => (this.state.preflight[n] = results[i]));
    this.#emitState();
  }

  #set(id, patch) {
    Object.assign(this.state.suites[id], patch);
    this.#emitState();
  }

  async #runOne(id) {
    const s = this.suite(id);
    if (this.cancelled) return this.#set(id, { status: 'cancelled' });

    const missing = s.needs.filter((n) => !this.state.preflight[n]?.ok);
    if (missing.length) {
      return this.#set(id, { status: 'skipped', reason: missing.map((n) => this.state.preflight[n]?.detail ?? n).join('; ') });
    }
    const blocked = s.after.filter((a) => this.state.suites[a]?.status !== 'passed');
    if (blocked.length) {
      return this.#set(id, { status: 'skipped', reason: `${blocked.join(', ')} did not pass` });
    }

    const logFile = path.join(this.logDir, `${id}.log`);
    const stream = fs.createWriteStream(logFile);
    const lines = [];
    this.logs.set(id, lines);
    const push = (line) => {
      lines.push(line);
      if (lines.length > this.config.logLines) lines.splice(0, lines.length - this.config.logLines);
      stream.write(line + '\n');
      this.emit('log', { id, line });
    };

    // coverage: give the suite a clean folder and, for .NET, the coverlet args
    let { cmd, args, shell } = toCommand(s.run);
    let covDir = null;
    if (s.coverage) {
      covDir = path.join(this.dir, 'coverage', id);
      fs.rmSync(covDir, { recursive: true, force: true });
      fs.mkdirSync(covDir, { recursive: true });
      if (s.coverage.dotnet) {
        const extra = dotnetCoverageArgs(s.coverage.dotnet, covDir);
        if (shell) cmd += ' ' + extra.map(quote).join(' ');
        else args = [...args, ...extra];
      }
    }

    this.#set(id, { status: 'running', startedAt: Date.now() });
    push(`$ ${shell ? cmd : [cmd, ...args].map(quote).join(' ')}`);

    const code = await new Promise((resolve) => {
      let child;
      try {
        child = spawn(cmd, args, {
          cwd: s.cwd,
          env: childEnv(s.env, covDir),
          shell,
          detached: !isWin, // own process group, so cancel kills the whole tree
          stdio: ['ignore', 'pipe', 'pipe'],
        });
      } catch (e) {
        push(`! could not start: ${e.message}`);
        return resolve(-1);
      }
      this.children.set(id, child);
      let timer = null;
      if (s.timeout) timer = setTimeout(() => { push(`! timed out after ${s.timeout}s`); killTree(child); }, s.timeout * 1000);
      const split = () => {
        let rest = '';
        return (d) => {
          const parts = (rest + d).split(/\r?\n/);
          rest = parts.pop();
          for (const p of parts) push(stripAnsi(p));
        };
      };
      child.stdout.on('data', split());
      child.stderr.on('data', split());
      child.on('error', (e) => push(`! ${e.message}`));
      child.on('close', (c, signal) => {
        clearTimeout(timer);
        this.children.delete(id);
        resolve(signal ? -1 : c ?? -1);
      });
    });

    // skip the echoed command line: it can contain text that looks like a summary
    const text = lines.filter((l, i) => !(i === 0 && l.startsWith('$ '))).join('\n');
    const counts = summarize(text, s.parser);
    const durationMs = Date.now() - this.state.suites[id].startedAt;
    if (this.cancelled) { stream.end(); return this.#set(id, { status: 'cancelled', durationMs, counts }); }

    let status = code === 0 ? 'passed' : 'failed';
    let reason = code === 0 ? undefined : counts?.failed ? `${counts.failed} test(s) failed` : `exit code ${code}`;
    if (status === 'passed' && counts?.failed > 0) { status = 'failed'; reason = `${counts.failed} test(s) failed`; }
    if (status === 'passed' && counts && counts.passed + counts.failed === 0 && s.parser !== 'none') {
      status = 'failed';
      reason = 'no tests ran (check the filter)';
    }

    let coverage;
    if (s.coverage && status === 'passed') {
      const target = s.coverage.report ? path.resolve(s.cwd, s.coverage.report) : covDir;
      coverage = checkCoverage({ package: s.coverage.package ?? s.coverage.dotnet, line: s.coverage.line, branch: s.coverage.branch }, target);
      push(coverage.ok
        ? `✓ coverage ${coverage.line}% line, ${coverage.branch}% branch (floor ${s.coverage.line ?? '-'} / ${s.coverage.branch ?? '-'})`
        : `✗ coverage gate: ${coverage.reason}`);
      if (!coverage.ok) { status = 'failed'; reason = `coverage: ${coverage.reason}`; }
    }
    stream.end();
    this.#set(id, { status, reason, counts, coverage, durationMs, code });
  }

  cancel() {
    if (!this.state.running) return false;
    this.cancelled = true;
    for (const child of this.children.values()) killTree(child);
    for (const [id, r] of Object.entries(this.state.suites)) if (r.status === 'queued') r.status = 'cancelled';
    this.#emitState();
    return true;
  }

  // ---------- logs & history ----------

  log(id) {
    const live = this.logs.get(id);
    if (live) return live.join('\n');
    const f = path.join(this.logDir, `${id}.log`);
    return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
  }

  /** Every failed suite's reason and the tail of its log, ready to paste into an issue or a chat. */
  failedLogs(tail = 150) {
    const rows = Object.entries(this.state.suites).filter(([, r]) => r.status === 'failed');
    if (!rows.length) return 'Nothing failed.';
    return rows.map(([id, r]) => {
      const lines = this.log(id).split('\n');
      return `### ${this.suite(id)?.name ?? id} (${id}): ${r.reason ?? 'failed'}\n\n\`\`\`\n${lines.slice(-tail).join('\n')}\n\`\`\``;
    }).join('\n\n');
  }

  snapshot() {
    return {
      name: this.config.name,
      phases: this.config.phases,
      suites: this.config.suites.map((s) => ({ id: s.id, phase: s.phase, name: s.name, desc: s.desc, needs: s.needs, after: s.after, optIn: s.optIn, coverage: s.coverage, expected: this.expectedSeconds(s.id) })),
      presets: this.config.presets,
      state: this.state,
      lastFailed: this.lastFailed(),
      history: this.history.map((h) => ({ label: h.label, startedAt: h.startedAt, durationMs: h.durationMs, ok: h.ok, counts: h.counts })),
      lock: this.state.running ? null : this.lockHolder(),
    };
  }

  #idleState() {
    const last = this.history[0];
    return { running: false, label: last?.label ?? null, startedAt: last?.startedAt ?? null, finishedAt: last?.finishedAt ?? null, preflight: {}, suites: last ? structuredClone(last.suites) : {} };
  }

  #readHistory() {
    try { return JSON.parse(fs.readFileSync(this.historyFile, 'utf8')); } catch { return []; }
  }

  #saveHistory() {
    const r = this.result();
    this.history.unshift({
      label: r.label,
      startedAt: this.state.startedAt,
      finishedAt: this.state.finishedAt,
      durationMs: r.durationMs,
      ok: r.ok,
      counts: { passed: r.passed, failed: r.failed, skipped: r.skipped, cancelled: r.cancelled },
      suites: this.state.suites,
    });
    this.history = this.history.slice(0, this.config.history);
    fs.writeFileSync(this.historyFile, JSON.stringify(this.history, null, 1));
  }

  #emitState() {
    this.emit('state', this.state);
  }
}

// ---------- helpers ----------

function toCommand(run) {
  if (Array.isArray(run)) return { cmd: run[0], args: run.slice(1), shell: false };
  return { cmd: run, args: [], shell: true };
}

function quote(a) {
  return /^[\w@%+=:,./-]+$/.test(a) ? a : `'${String(a).replace(/'/g, `'\\''`)}'`;
}

export function killTree(child) {
  if (!child?.pid) return;
  const kill = (sig) => {
    try {
      if (isWin) spawn('taskkill', ['/pid', String(child.pid), '/T', '/F']);
      else process.kill(-child.pid, sig);
    } catch {}
  };
  kill('SIGTERM');
  setTimeout(() => { if (child.exitCode === null) kill('SIGKILL'); }, 5000).unref();
}

export async function pool(items, limit, fn) {
  const queue = [...items];
  const workers = Array.from({ length: Math.min(limit, queue.length) }, async () => {
    while (queue.length) await fn(queue.shift());
  });
  await Promise.all(workers);
}

// FORCE_COLOR=0 keeps logs plain. NO_COLOR is dropped: Node warns in every child when both are set.
function childEnv(extra, covDir) {
  const env = { ...process.env, FORCE_COLOR: '0', NOQA: '1', NOQA_COVERAGE_DIR: covDir ?? '', ...extra };
  if (!extra || !('NO_COLOR' in extra)) delete env.NO_COLOR;
  return env;
}
