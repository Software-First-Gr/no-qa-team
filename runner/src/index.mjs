// Programmatic API, for when you want the runner inside your own script.
export { Runner, pool, killTree } from './engine.mjs';
export { loadConfig, normalize, findConfig } from './config.mjs';
export { summarize, PARSERS, stripAnsi } from './parsers.mjs';
export { checkCoverage, readPackages, findReport, dotnetCoverageArgs } from './coverage.mjs';
export { probe, BUILTIN as BUILTIN_PROBES } from './probes.mjs';
export { startServer } from './server.mjs';

/** Identity helper that gives editors autocompletion in noqa.config.mjs. */
export const defineConfig = (config) => config;
