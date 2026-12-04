// [GenAI Use] Prompt: "Let's start with the the signup/login then feature" and later, after a review: "Review item 7 should be fixed, we cannot have spaces in the username and add rule with specified security standards earlier."
// [GenAI Use] LLM Response Start
const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUsername, startServer, cookieFrom, pool } = require('./helpers');

const server = startServer();
let baseUrl;
const createdUsernames = [];

test.before(async () => {
  baseUrl = await server.start();
});

test.after(async () => {
  await server.stop();
  if (createdUsernames.length > 0) {
    await pool.query('delete from users where username in (?)', [createdUsernames]);
  }
  await pool.end();
});

function registeredUsername(username) {
  createdUsernames.push(username);
  return username;
}

// Signs up with the given fields. Pass securityAnswer null to leave the answer out.
async function register(username, password, role, securityAnswer = 'Spider-Man') {
  const body = { username, password };
  if (role !== undefined) body.role = role;
  if (securityAnswer !== null) body.security_answer = securityAnswer;
  return fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function resetPassword(body) {
  return fetch(`${baseUrl}/api/auth/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function login(username, password) {
  return fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
}

test('register creates an account with a default role of student', async () => {
  const username = registeredUsername(randomUsername());
  const res = await register(username, 'Testpass123!');
  assert.equal(res.status, 201);
  const data = await res.json();
  assert.equal(data.user.username, username);
  assert.equal(data.user.role, 'student');
  assert.ok(cookieFrom(res), 'expected a session cookie to be set');
});

test('a teacher signs up inactive', async () => {
  const res = await register(registeredUsername(randomUsername()), 'Testpass123!', 'teacher');
  assert.equal(res.status, 201);
  const { user } = await res.json();
  assert.equal(user.role, 'teacher');
  assert.equal(user.teacher_active, false);
});

test('register rejects an invalid role', async () => {
  const res = await register(randomUsername(), 'Testpass123!', 'admin');
  assert.equal(res.status, 400);
});

test('register rejects a duplicate username', async () => {
  const username = registeredUsername(randomUsername());
  await register(username, 'Testpass123!');
  const res = await register(username, 'Testpass123!');
  assert.equal(res.status, 409);
});

test('register rejects a password missing a capital letter, number or special character, or with a space', async () => {
  for (const password of ['Short1!', 'testpass123!', 'Testpass!!', 'Testpass123', 'Pass word1', 'Pass word1!']) {
    const res = await register(randomUsername(), password);
    assert.equal(res.status, 400, password);
  }
});

test('register rejects a short username', async () => {
  const res = await register('ab', 'Testpass123!');
  assert.equal(res.status, 400);
});

test('register only allows letters, numbers, underscores, dots and hyphens in usernames', async () => {
  for (const username of ['alex kim', '<b>alex</b>', 'alex/kim', 'alex?kim', 'alex@kim','ålex_kim']) {
    const res = await register(username, 'Testpass123!');
    assert.equal(res.status, 400, `${username} should be rejected`);
  }
  for (const prefix of ['Ok_', 'ok.', 'ok-']) {
    const res = await register(registeredUsername(`${prefix}${randomUsername()}`.slice(0, 30)), 'Testpass123!');
    assert.equal(res.status, 201);
  }
});

test('login succeeds with the correct password and fails with the wrong one', async () => {
  const username = registeredUsername(randomUsername());
  await register(username, 'Testpass123!');

  const good = await login(username, 'Testpass123!');
  assert.equal(good.status, 200);
  const goodData = await good.json();
  assert.equal(goodData.user.username, username);

  const bad = await login(username, 'wrongpassword');
  assert.equal(bad.status, 401);
});

test('login fails for a username that does not exist', async () => {
  const res = await login(randomUsername(), 'whatever123');
  assert.equal(res.status, 401);
});

test('me requires a valid session', async () => {
  const res = await fetch(`${baseUrl}/api/auth/me`);
  assert.equal(res.status, 401);
});

test('me returns the user when logged in', async () => {
  const username = registeredUsername(randomUsername());
  const regRes = await register(username, 'Testpass123!');
  const cookie = cookieFrom(regRes);

  const meRes = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: cookie } });
  assert.equal(meRes.status, 200);
  const meData = await meRes.json();
  assert.equal(meData.user.username, username);
});

// Note: this only checks that logout tells the browser to drop the cookie.
// The token itself is not revoked server-side (see server/src/token.js) —
// a copy of the old cookie would still work until it expires. That's a
// known trade-off of using JWTs instead of server-tracked sessions.
test('logout clears the session cookie', async () => {
  const username = registeredUsername(randomUsername());
  const regRes = await register(username, 'Testpass123!');
  const cookie = cookieFrom(regRes);

  const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, { method: 'POST', headers: { Cookie: cookie } });
  assert.equal(logoutRes.status, 200);

  const clearedCookie = logoutRes.headers.get('set-cookie');
  assert.ok(clearedCookie, 'expected logout to send a Set-Cookie header');
  assert.match(clearedCookie, /token=;/);
});
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: I read through each test to make sure it checks a real rule for this feature, including the failing cases (401, 403, 404, 409), and ran them against my local database before committing.

// [GenAI Use] Prompt: "I need to implement the reset password part on the backend. It will be done by doing a security question: "Who is your childhood favorite superhero?" That will be the question and if answered correctly then the person can reset the password. We need to be able to input that in the very beginning of account creation ... Also no capital case matching and it should be 1 per user, and we need to add the input to the SQL table to hold for storage."
// [GenAI Use] LLM Response Start
test('register requires an answer to the security question', async () => {
  for (const answer of [null, '', '   ', 42, 'x'.repeat(101)]) {
    const res = await register(randomUsername(), 'Testpass123!', undefined, answer);
    assert.equal(res.status, 400, `answer ${JSON.stringify(answer)} should be rejected`);
  }
});

test('the security question is available to show on the sign up page', async () => {
  const res = await fetch(`${baseUrl}/api/auth/security-question`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { question: 'Who is your childhood favorite superhero?' });
});

test('the right security answer resets the password, ignoring capitals and spaces around it', async () => {
  const username = registeredUsername(randomUsername());
  await register(username, 'Testpass123!', undefined, 'Spider-Man');

  const res = await resetPassword({ username, security_answer: '  sPIDER-mAN ', new_password: 'Newpass456!' });
  assert.equal(res.status, 200);
  assert.equal((await login(username, 'Testpass123!')).status, 401);
  assert.equal((await login(username, 'Newpass456!')).status, 200);
});

test('a wrong answer or unknown username gets the same error and leaves the password alone', async () => {
  const username = registeredUsername(randomUsername());
  await register(username, 'Testpass123!', undefined, 'Batman');

  const wrong = await resetPassword({ username, security_answer: 'Superman', new_password: 'Newpass456!' });
  const unknown = await resetPassword({ username: randomUsername(), security_answer: 'Batman', new_password: 'Newpass456!' });
  assert.equal(wrong.status, 401);
  assert.equal(unknown.status, 401);
  assert.deepEqual(await wrong.json(), await unknown.json());
  assert.equal((await login(username, 'Testpass123!')).status, 200);
});

test('reset needs every field and a new password that follows the password rules', async () => {
  const username = registeredUsername(randomUsername());
  await register(username, 'Testpass123!', undefined, 'Batman');

  for (const body of [
    { security_answer: 'Batman', new_password: 'Newpass456!' },
    { username, new_password: 'Newpass456!' },
    { username, security_answer: 'Batman' },
    { username, security_answer: 'Batman', new_password: 'short' },
    { username, security_answer: 'Batman', new_password: 'newpass456' },
  ]) {
    assert.equal((await resetPassword(body)).status, 400, JSON.stringify(body));
  }
  assert.equal((await login(username, 'Testpass123!')).status, 200);
});
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: I read through each test to make sure it checks a real rule for this feature, including the failing cases (400, 401), and ran them against my local database before committing. The register and resetPassword helpers at the top of this file were also updated for it.
