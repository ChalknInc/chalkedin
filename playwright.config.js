// [GenAI Use] Prompt: "Write a Playwright e2e test for the full student flow: sign up as TestStudent, fill in the profile, join a class (wrong code first), submit an assignment, then open the grades page from a link in the Assignments tab. Fail on any missing button or error message. Create the class and assignment through the API as a seed teacher, and clean up the student and their work afterwards."
// [GenAI Use] LLM Response Start
const { defineConfig, devices } = require('@playwright/test')

// End-to-end tests: a real browser clicks through the app, which talks to the real server
// and the local MySQL database. Run them from the repo root with: npm run test:e2e
module.exports = defineConfig({
  testDir: './e2e',
  // The tests share one database, so they run one at a time.
  workers: 1,
  use: {
    baseURL: 'http://localhost:5173',
    // Keeps a step-by-step recording of a failed test. Open it with: npx playwright show-trace <file>
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  // Starts the server and the client, or uses them if they're already running (e.g. from npm run dev).
  webServer: [
    { command: 'npm run dev --prefix server', url: 'http://localhost:3000/api/health', reuseExistingServer: true },
    { command: 'npm run dev --prefix client', url: 'http://localhost:5173', reuseExistingServer: true },
  ],
})
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: The AI created a configuration file for playwright here. It is mostly self-explanatory.
