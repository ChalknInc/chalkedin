// Shared helpers for tests. Tests run against the real database (DATABASE_URL
// in server/.env), so every test uses a random username and cleans up after
// itself to avoid leaving junk in the shared Supabase project.

const crypto = require('crypto');
const app = require('../src/app');
const pool = require('../src/db');

function randomUsername() {
  return `test_${crypto.randomBytes(6).toString('hex')}`;
}

// Starts the app on a random free port for the duration of the tests in a file.
function startServer() {
  let server;
  let baseUrl;

  return {
    async start() {
      await new Promise((resolve) => {
        server = app.listen(0, () => {
          baseUrl = `http://localhost:${server.address().port}`;
          resolve();
        });
      });
      return baseUrl;
    },
    async stop() {
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

function cookieFrom(res) {
  const setCookie = res.headers.get('set-cookie');
  return setCookie ? setCookie.split(';')[0] : null;
}

module.exports = { randomUsername, startServer, cookieFrom, pool };
