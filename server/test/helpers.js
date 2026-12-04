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

// [GenAI Use] Prompt: "Write a helper function that sets the user's role to teacher, then logs in again so cookies use that new role."
// [GenAI Use] LLM Response Start
// Activates a test teacher and logs them in again so their cookie shows they are active.
async function makeTeacher(baseUrl, username) {
  await pool.execute('update users set teacher_active = true where username = ?', [username]);
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password: 'Testpass123!' }),
  });
  return cookieFrom(res);
}
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: Since teachers now sign up inactive, the tests needed another way to get active teacher accounts. Setting the role in the db and logging in again keeps every existing teacher test working without going through a code each time.

// Deletes the given test users and everything in the classes they teach.
// Nothing cascades, so rows that reference others are deleted first.
// The ids are looked up first and deleted one at a time, so each delete locks
// only its own rows and can't deadlock with other test files still running.
async function deleteTestUsers(usernames) {
  if (usernames.length === 0) return;
  async function ids(sql, values) {
    if (values.length === 0) return [];
    const [rows] = await pool.query(sql, [values]);
    return rows.map((row) => row.id);
  }
  async function deleteEach(table, column, values) {
    for (const value of values) {
      await pool.query(`delete from ${table} where ${column} = ?`, [value]);
    }
  }
  const userIds = await ids('select id from users where username in (?)', usernames);
  const classIds = await ids('select id from classes where teacher_id in (?)', userIds);
  const postIds = await ids('select id from feedback_posts where class_id in (?)', classIds);
  const groupIds = await ids('select id from study_groups where class_id in (?)', classIds);
  const assignmentIds = await ids('select id from assignments where class_id in (?)', classIds);
  await deleteEach('feedback_votes', 'post_id', postIds);
  await deleteEach('feedback_comments', 'post_id', postIds);
  await deleteEach('study_group_members', 'group_id', groupIds);
  await deleteEach('submissions', 'assignment_id', assignmentIds);
  for (const table of ['assignments', 'announcements', 'feedback_posts', 'study_groups', 'enrollments']) {
    await deleteEach(table, 'class_id', classIds);
  }
  await deleteEach('classes', 'id', classIds);
  await deleteEach('teacher_codes', 'used_by', userIds);
  await deleteEach('users', 'id', userIds);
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
  // Teachers are activated unless activate is false.
  async function registerAndLogin(role, { activate = true } = {}) {
    const username = randomUsername();
    usernames.push(username);
    const res = await send('POST', '/api/auth/register', null, { username, password: 'Testpass123!', role, security_answer: 'spider-man' });
    const data = await res.json();
    const cookie = role === 'teacher' && activate ? await makeTeacher(baseUrl, username) : cookieFrom(res);
    return { username, id: data.user.id, cookie };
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

module.exports = { randomUsername, startServer, cookieFrom, makeTeacher, pool, useTestApp };
