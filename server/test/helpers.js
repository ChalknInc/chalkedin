// Shared helpers for tests. Tests run against the real database (DATABASE_URL
// in server/.env), so every test uses a random username and cleans up after
// itself to avoid leaving junk in your local database.

const crypto = require('crypto');
const test = require('node:test');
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

// Deletes the given test users and everything in the classes they teach.
// Nothing cascades, so rows that reference others are deleted first.
async function deleteTestUsers(usernames) {
  if (usernames.length === 0) return;
  const classIds = 'select id from classes where teacher_id in (select id from users where username in (?))';
  const postIds = `select id from feedback_posts where class_id in (${classIds})`;
  await pool.query(`delete from feedback_votes where post_id in (${postIds})`, [usernames]);
  await pool.query(`delete from feedback_comments where post_id in (${postIds})`, [usernames]);
  await pool.query(
    `delete from study_group_members where group_id in (select id from study_groups where class_id in (${classIds}))`,
    [usernames]
  );
  await pool.query(
    `delete from submissions where assignment_id in (select id from assignments where class_id in (${classIds}))`,
    [usernames]
  );
  for (const table of ['assignments', 'announcements', 'feedback_posts', 'study_groups', 'enrollments']) {
    await pool.query(`delete from ${table} where class_id in (${classIds})`, [usernames]);
  }
  await pool.query('delete from classes where teacher_id in (select id from users where username in (?))', [usernames]);
  await pool.query('delete from users where username in (?)', [usernames]);
}

// Sets up a test file: starts the server before its tests, then stops it and deletes
// the test users afterwards. Returns helpers that use that server.
function useTestApp() {
  const server = startServer();
  const usernames = [];
  let baseUrl;

  test.before(async () => {
    baseUrl = await server.start();
  });

  test.after(async () => {
    try {
      await server.stop();
      await deleteTestUsers(usernames);
    } finally {
      await pool.end();
    }
  });

  // Sends a request, with a JSON body if one is given.
  function send(method, path, cookie, body) {
    return fetch(`${baseUrl}${path}`, {
      method,
      headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  }

  // Signs up a new test user with the given role and returns their username, id and login cookie.
  async function registerAndLogin(role) {
    const username = randomUsername();
    usernames.push(username);
    const res = await send('POST', '/api/auth/register', null, { username, password: 'testpass123', role });
    const data = await res.json();
    return { username, id: data.user.id, cookie: cookieFrom(res) };
  }

  // Creates a class taught by the teacher with the given students in it.
  async function createClassWith(teacher, students = []) {
    const res = await send('POST', '/api/classes', teacher.cookie, { name: `Class ${randomUsername()}` });
    const classId = (await res.json()).class.id;
    for (const student of students) {
      await send('POST', `/api/classes/${classId}/students`, teacher.cookie, { username: student.username });
    }
    return classId;
  }

  return { send, registerAndLogin, createClassWith };
}

module.exports = { randomUsername, startServer, cookieFrom, pool, useTestApp };
