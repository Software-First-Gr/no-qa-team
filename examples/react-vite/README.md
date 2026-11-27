# Bookshop (React)

The same shop as a single-page app: React 19, React Router, Vite, and a zero-dependency Node API with cookie sessions. Here the ownership rule lives in the API (`server/server.mjs`), and the matrix has no known gaps: this is what "matches its spec" looks like.

| | |
|---|---|
| `src/domain` | pure rules (totals, nav per role), unit-tested with a coverage gate |
| `src/routes.tsx` | every page; the inventory test reads the paths from here |
| `server/` | API + static server, seed data |
| `e2e/access-matrix.ts` | the spec |
| `e2e/access-matrix.spec.ts` | one Playwright test per persona |
| `tests/` | Vitest: unit tests and the matrix inventory |
| `noqa.config.mjs` | the runner config |

```bash
npm install
node ../../runner/bin/cli.mjs          # dashboard
node ../../runner/bin/cli.mjs run      # terminal
npm run dev                            # the app, on http://localhost:5181
```

Users: `ana` and `ben` (customers), `sam` (staff), `ada` (admin). Password for all: `bookshop-demo`.

Single-page apps answer 200 for every address, so the matrix waits for `[data-settled]` (set by every finished view) before judging. Try removing `canView(user, o) &&` in `server/server.mjs` and running the matrix.
