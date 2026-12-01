import { defineConfig, devices } from '@playwright/test';

const port = 5183;

// MATRIX_BASE_URL runs the tests against an app that is already running (staging, a deployed preview)
// instead of starting one. That app must hold the same seed records, because the visits name them by id.
const deployed = process.env.MATRIX_BASE_URL?.replace(/\/$/, '');

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  reporter: 'list',
  use: { baseURL: deployed ?? `http://localhost:${port}` },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  // Tests the production build, served the way it ships. Not the dev server.
  webServer: deployed
    ? undefined
    : {
        command: `npm run build && node server/server.mjs`,
        env: { PORT: String(port) },
        url: `http://localhost:${port}`,
        reuseExistingServer: false,
      },
});
