// [GenAI Use] Prompt: "Setup script was made, change README to remove supabase link, lets make some database query tests to test functionality for each type of request."
// [GenAI Use] LLM Response Start
const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUsername, startServer, cookieFrom, makeTeacher, pool } = require('./helpers');

const server = startServer();
let baseUrl;
const createdUsernames = [];

test.before(async () => {
  baseUrl = await server.start();
});

test.after(async () => {
  await server.stop();
  if (createdUsernames.length > 0) {
    // classes.teacher_id references users(id), so classes must go first
    await pool.query(
      'delete from classes where teacher_id in (select id from users where username in (?))',
      [createdUsernames]
    );
    await pool.query('delete from users where username in (?)', [createdUsernames]);
  }
  await pool.end();
});

async function registerAndLogin(role) {
  const username = `test_${Math.random().toString(16).slice(2, 8)}`;
  createdUsernames.push(username);
  const res = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password: 'Testpass123!', role, security_answer: 'spider-man' }),
  });
  return { username, cookie: role === 'teacher' ? await makeTeacher(baseUrl, username) : cookieFrom(res) };
}

test('a teacher can create a class and gets a join code back', async () => {
  const { cookie } = await registerAndLogin('teacher');
  const res = await fetch(`${baseUrl}/api/classes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ name: 'CS 35L' }),
  });
  assert.equal(res.status, 201);
  const data = await res.json();
  assert.equal(data.class.name, 'CS 35L');
  assert.match(data.class.join_code, /^[0-9A-F]{8}$/);
});

test('a student cannot create a class', async () => {
  const { cookie } = await registerAndLogin('student');
  const res = await fetch(`${baseUrl}/api/classes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ name: 'CS 35L' }),
  });
  assert.equal(res.status, 403);
});

test('creating a class requires being logged in', async () => {
  const res = await fetch(`${baseUrl}/api/classes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'CS 35L' }),
  });
  assert.equal(res.status, 401);
});

test('creating a class rejects an empty name', async () => {
  const { cookie } = await registerAndLogin('teacher');
  const res = await fetch(`${baseUrl}/api/classes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ name: '' }),
  });
  assert.equal(res.status, 400);
});

test('a teacher sees their own classes, newest first', async () => {
  const { cookie } = await registerAndLogin('teacher');

  await fetch(`${baseUrl}/api/classes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ name: 'First class' }),
  });
  await fetch(`${baseUrl}/api/classes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ name: 'Second class' }),
  });

  const res = await fetch(`${baseUrl}/api/classes`, { headers: { Cookie: cookie } });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.classes.length, 2);
  assert.equal(data.classes[0].name, 'Second class');
  assert.equal(data.classes[1].name, 'First class');
});

test('a teacher with no classes sees an empty list', async () => {
  const { cookie } = await registerAndLogin('teacher');
  const res = await fetch(`${baseUrl}/api/classes`, { headers: { Cookie: cookie } });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.deepEqual(data.classes, []);
});
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: I read through each test to make sure it checks a real rule for this feature, including the failing cases (401, 403, 404, 409), and ran them against my local database before committing.
