# The runner

A zero-dependency Node (18+) program that runs your test suites in phases, shows them live in a local dashboard, and keeps logs and history.

```bash
npx no-qa-team init                 # starter noqa.config.mjs
npx no-qa-team                      # dashboard (http://127.0.0.1:5990)
npx no-qa-team run                  # every suite except opt-in ones
npx no-qa-team run fast             # a preset
npx no-qa-team run unit e2e         # suites by id; dependencies are pulled in
npx no-qa-team run --failed         # what failed last time
npx no-qa-team list                 # phases, suites, presets
```

Flags: `--config <file>`, `--port <n>`, `--no-open`, `--verbose` (stream every log line), `--strict` (a skipped suite counts as a failure; use it in CI, where a missing Docker is a real problem).

The config is found by walking up from the current folder, so you can run from anywhere inside the project.

## Config

`noqa.config.mjs` at the project root. Plain JavaScript, so you can compute things. Add `/** @type {import('no-qa-team').Config} */` above the export for autocompletion.

```js
export default {
  name: 'Shop',
  port: 5990,
  phases: [ /* Phase */ ],
  suites: [ /* Suite */ ],
  presets: { fast: ['unit'], complete: '*' },
  probes: { /* custom preflight checks */ },
};
```

### Phase

| field | default | |
|---|---|---|
| `id` | required | |
| `name` | `id` | shown in the dashboard |
| `parallel` | `1` | how many of its suites may run at once |

Phases run in the order written. A phase starts when the one before it has finished.

### Suite

| field | default | |
|---|---|---|
| `id` | required | letters, digits, `-`, `_`, `.` |
| `phase` | first phase | |
| `name`, `desc` | `id`, empty | `desc` is one line saying what the suite proves |
| `run` | required | a shell string, or `['program', ...args]` to skip the shell |
| `cwd` | config folder | relative to the config file |
| `env` | `{}` | extra environment variables |
| `after` | `[]` | suites that must **pass** first; they are added to the run automatically |
| `needs` | `[]` | preflight checks (below); a missing one **skips** the suite with a reason |
| `parser` | `'auto'` | how to read pass/fail counts: `auto`, `none`, `dotnet`, `dotnet-vstest`, `dotnet-mtp`, `playwright`, `vitest`, `jest`, `node-test`, or a function `(log) => ({passed, failed, skipped})` |
| `coverage` | none | a coverage gate (below) |
| `est` | `30` | expected seconds, used for the progress bar until history knows better |
| `timeout` | none | kill after this many seconds |
| `optIn` | `false` | left out of "run everything"; runs when named or in a preset (load tests, for example) |

A suite **passes** when its command exits 0, *and* its summary (if one was found) shows no failures and at least one test, *and* its coverage gate (if any) holds. Every suite gets `NOQA=1` and `NOQA_COVERAGE_DIR` in its environment, and `FORCE_COLOR=0` so logs stay readable.

### Needs (preflight)

Built in: `dotnet`, `docker` (installed **and** running), `node`, `npm`, `pnpm`, `git`, and `cmd:<program>` for anything on the PATH. Add your own:

```js
probes: {
  postgres: { cmd: 'pg_isready', args: ['-h', 'localhost'], hint: 'Start it: docker compose up -d db' },
  'api-key': () => process.env.PAYMENTS_TEST_KEY ? true : 'Set PAYMENTS_TEST_KEY (test mode key)',
},
```

A probe function returns `true`, `false`, a string (= not ok, and this is the reason), or `{ ok, detail }`. Probes run once per run, only for the needs of the suites in that run.

### Coverage gate

```js
// .NET: the runner adds the coverlet arguments to `dotnet test` and reads the report
coverage: { dotnet: 'Shop.Core', line: 90, branch: 80 }

// Anything that writes Cobertura: write it into $NOQA_COVERAGE_DIR (a clean folder per run)
run: 'npx vitest run --coverage --coverage.reporter=cobertura --coverage.reportsDirectory="$NOQA_COVERAGE_DIR"',
coverage: { line: 95, branch: 90 }

// Or point at a report the tool writes elsewhere
coverage: { report: 'coverage/cobertura-coverage.xml', package: '*', line: 80 }
```

`package` picks one `<package>` from the Cobertura report (for .NET, an assembly). `'*'` is the report total. Below a floor fails the suite with both numbers. **A missing report also fails it**, because a gate that quietly stops measuring is no gate.

Gate the code that holds your rules (domain, core, services), not the UI. Set the floor a little under today's number, then raise it as you add tests.

### Presets

`presets: { name: ['suite', ...] }`, or `'*'` for every suite including opt-in ones. They become buttons on the dashboard and `npx no-qa-team run <name>`.

## The dashboard

`npx no-qa-team` serves it on `127.0.0.1` only (it runs commands from your config, so it must never be reachable from the network) and refuses cross-site POSTs. Tick suites and press **Run selected**, or use a preset button, or **Failed** to re-run what failed last time. Click a suite to see its log, live. **Copy failed logs** puts every failed suite's reason and the last 150 log lines on the clipboard as Markdown.

Only one run at a time: the CLI and the dashboard share a lock file, so a run started in a terminal shows as busy in the dashboard.

## Files

Everything lives in `.noqa/` next to the config (add it to `.gitignore`):

- `logs/<suite>.log`: the last run of each suite;
- `history.json`: the last 30 runs (for timings and `--failed`);
- `coverage/<suite>/`: what the coverage gate read;
- `running.lock`: present while a run is going.

## Programmatic use

```js
import { loadConfig, Runner } from 'no-qa-team';
const runner = new Runner(await loadConfig('noqa.config.mjs'));
runner.on('log', ({ id, line }) => {});
const result = await runner.run({ preset: 'fast' });
```

## CI

The runner is built for your machine, before you push. In CI you can call the same config (`npx no-qa-team run --strict`) or keep your existing pipeline; the suites are plain commands either way.
