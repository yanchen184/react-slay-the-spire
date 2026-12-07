import { rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from '@playwright/test';
import { API_ORIGIN, API_PORT, GAME_BASE, GAME_ORIGIN, GAME_PORT, LOBBY_ORIGIN, LOBBY_PORT, LOBBY_REPO, LOBBY_STATE } from './lobbyTarget.mjs';

const lobbyState = resolve(LOBBY_STATE);
if (!process.env.TEST_WORKER_INDEX) rmSync(lobbyState, { recursive: true, force: true });

export default defineConfig({
  testDir: '.',
  testMatch: '*.ui.mjs',
  timeout: 600_000,
  workers: 1,
  reporter: 'list',
  outputDir: '../../node_modules/.cache/lobby-ui/results',
  use: {
    baseURL: GAME_BASE,
    actionTimeout: 30_000,
    locale: 'zh-TW',
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1280, height: 900 } } },
    { name: 'mobile', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } },
  ],
  webServer: [
    {
      command: `npx wrangler dev --local --port ${LOBBY_PORT} --ip localhost --local-upstream localhost:${LOBBY_PORT} --persist-to "${lobbyState}"`,
      cwd: LOBBY_REPO,
      url: `${LOBBY_ORIGIN}/api/session`,
      timeout: 120_000,
      reuseExistingServer: false,
    },
    {
      command: `node server/dev/localServer.mjs ${API_PORT} ${LOBBY_ORIGIN} ${GAME_ORIGIN}`,
      cwd: '../..',
      url: `${API_ORIGIN}/api/me`,
      reuseExistingServer: false,
    },
    {
      command: 'npx react-scripts start',
      cwd: '../..',
      url: GAME_BASE,
      timeout: 240_000,
      reuseExistingServer: false,
      env: {
        BROWSER: 'none',
        PORT: String(GAME_PORT),
        REACT_APP_LOBBY_ORIGIN: LOBBY_ORIGIN,
        REACT_APP_SPIRE_API: API_ORIGIN,
      },
    },
  ],
});
