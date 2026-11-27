// Types for noqa.config.mjs. Use with:  /** @type {import('no-qa-team').Config} */

export type Need = 'dotnet' | 'docker' | 'node' | 'npm' | 'pnpm' | 'git' | `cmd:${string}` | (string & {});
export type ParserName = 'auto' | 'none' | 'dotnet' | 'dotnet-vstest' | 'dotnet-mtp' | 'playwright' | 'vitest' | 'jest' | 'node-test';
export interface Counts { passed: number; failed: number; skipped: number }

export interface Phase {
  id: string;
  name?: string;
  /** How many suites of this phase may run at once. Default 1. */
  parallel?: number;
}

export interface CoverageGate {
  /** .NET: the assembly to measure. The runner adds the coverlet arguments to `dotnet test` for you. */
  dotnet?: string;
  /** A Cobertura file or folder. Default: the clean folder the runner passes in $NOQA_COVERAGE_DIR. */
  report?: string;
  /** Cobertura package to read. Default: the `dotnet` assembly, else the report total. */
  package?: string;
  /** Minimum line coverage, percent. */
  line?: number;
  /** Minimum branch coverage, percent. */
  branch?: number;
}

export interface Suite {
  id: string;
  /** Phase id. Default: the first phase. */
  phase?: string;
  name?: string;
  desc?: string;
  /** A shell string, or [program, ...args] to run without a shell. */
  run: string | string[];
  /** Working folder, relative to the config file. */
  cwd?: string;
  env?: Record<string, string>;
  /** Suites that must PASS first (pulled into the run automatically). */
  after?: string | string[];
  /** Preflight checks. A missing need SKIPS the suite with the reason shown. */
  needs?: Need | Need[];
  /** How to read pass/fail counts from the log. Default 'auto'. */
  parser?: ParserName | ((log: string) => Counts | null);
  coverage?: CoverageGate;
  /** Expected seconds, until the history knows better. */
  est?: number;
  /** Kill the suite after this many seconds. */
  timeout?: number;
  /** Left out of "run everything"; runs only when named or in a preset. */
  optIn?: boolean;
}

export type ProbeResult = boolean | string | { ok: boolean; detail?: string };
export type Probe = (() => ProbeResult | Promise<ProbeResult>) | { cmd: string; args?: string[]; hint?: string; timeout?: number };

export interface Config {
  name?: string;
  /** Dashboard port. Default 5990. */
  port?: number;
  phases?: Phase[];
  suites: Suite[];
  /** Named selections. '*' means every suite, opt-in ones included. */
  presets?: Record<string, string[] | '*'>;
  probes?: Record<string, Probe>;
  /** Where logs, history and the lock live. Default '.noqa'. */
  stateDir?: string;
  /** Log lines kept per suite. Default 6000. */
  logLines?: number;
  /** Runs kept in history. Default 30. */
  history?: number;
}

export declare function defineConfig(config: Config): Config;
export declare function summarize(log: string, parser?: ParserName | ((log: string) => Counts | null)): Counts | null;
