// [GenAI Use] Prompt: "Set up playwright for the teacher onboarding test: testing a user to sign up as a teacher, check to see if code box is there, try a bad teacher code, enter a real generated code, create a class as a teacher, and see the join code of the class."
// [GenAI Use] LLM Response Start
const { defineConfig, devices } = require('@playwright/test');

// End-to-end tests drive the real app in a browser. Playwright starts the server and the
// client (or reuses them if `npm run dev` is already running), so run `npm run test:e2e`
// with MySQL running and server/.env set up, the same as the server tests.
module.exports = defineConfig({
  testDir: './e2e',
  // The tests share one database, so run them one at a time.
  workers: 1,
  timeout: 30_000,
  use: {
    baseURL: 'http://localhost:5173',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'npm run dev --prefix server',
      url: 'http://localhost:3000/api/health',
      reuseExistingServer: true,
    },
    {
      command: 'npm run dev --prefix client',
      url: 'http://localhost:5173',
      reuseExistingServer: true,
    },
  ],
});
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: I kept it to Chromium and one test at a time since the tests share the local database, and had it start the server and client itself, or reuse them if npm run dev is already running.
