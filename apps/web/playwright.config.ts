import { defineConfig, devices } from '@playwright/test'

const HOST = '127.0.0.1'
const API_PORT = 13000
const WEB_PORT = 15173
const API_URL = `http://${HOST}:${API_PORT}`
const WEB_URL = `http://${HOST}:${WEB_PORT}`

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: WEB_URL,
    trace: 'on-first-retry',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'npm run dev --workspace=@ai-calendar/api',
      url: `${API_URL}/health`,
      cwd: '../..',
      env: { HOST, PORT: String(API_PORT) },
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: `npm run dev --workspace=@ai-calendar/web -- --port ${WEB_PORT} --strictPort`,
      url: WEB_URL,
      cwd: '../..',
      env: { API_PROXY_TARGET: API_URL },
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
})
