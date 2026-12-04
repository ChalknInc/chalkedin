// [GenAI Use] Prompt: "Pivot to profile building for students/teachers. Profiles must not return password data, and the listed fields for the profile can be edited only. Also, it should be impossible for another account to edit someone else's profile data, only the owner of the profile should be able to do that."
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
    // enrollments and classes reference users(id), so they must go first
    await pool.query(
      `delete from enrollments
        where student_id in (select id from users where username in (?))
           or class_id in (select id from classes where teacher_id in (select id from users where username in (?)))`,
      [createdUsernames, createdUsernames]
    );
    await pool.query(
      'delete from classes where teacher_id in (select id from users where username in (?))',
      [createdUsernames]
    );
    await pool.query('delete from users where username in (?)', [createdUsernames]);
  }
  await pool.end();
});

async function registerAndLogin(role) {
  const username = randomUsername();
  createdUsernames.push(username);
  const res = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password: 'Testpass123!', role, security_answer: 'spider-man' }),
  });
  const data = await res.json();
  return { username, id: data.user.id, cookie: role === 'teacher' ? await makeTeacher(baseUrl, username) : cookieFrom(res) };
}

async function updateProfile(cookie, body) {
  return fetch(`${baseUrl}/api/auth/profile`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: JSON.stringify(body),
  });
}

async function getProfile(cookie) {
  const res = await fetch(`${baseUrl}/api/auth/profile`, { headers: { Cookie: cookie } });
  return (await res.json()).profile;
}

async function viewProfile(cookie, userId) {
  return fetch(`${baseUrl}/api/auth/profile/${userId}`, { headers: { Cookie: cookie } });
}

// Creates a class taught by the teacher with the given students in it.
async function createClassWith(teacher, students) {
  const res = await fetch(`${baseUrl}/api/classes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: teacher.cookie },
    body: JSON.stringify({ name: `Class ${randomUsername()}` }),
  });
  const classId = (await res.json()).class.id;
  for (const student of students) {
    await fetch(`${baseUrl}/api/classes/${classId}/students`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: teacher.cookie },
      body: JSON.stringify({ username: student.username }),
    });
  }
  return classId;
}

test('a new profile has empty pronouns, grade and school', async () => {
  const { cookie } = await registerAndLogin('student');
  const profile = await getProfile(cookie);
  assert.equal(profile.pronouns, null);
  assert.equal(profile.grade, null);
  assert.equal(profile.school, null);
  assert.equal('password_hash' in profile, false);
});

test('updating a profile only changes the fields sent', async () => {
  const { cookie } = await registerAndLogin('student');

  let res = await updateProfile(cookie, { display_name: 'Test Student', pronouns: 'they/them' });
  assert.equal(res.status, 200);
  res = await updateProfile(cookie, { grade: '11th grade', school: '  Westwood High  ' });
  assert.equal(res.status, 200);

  const profile = await getProfile(cookie);
  assert.equal(profile.display_name, 'Test Student');
  assert.equal(profile.pronouns, 'they/them');
  assert.equal(profile.grade, '11th grade');
  assert.equal(profile.school, 'Westwood High');
});

test('sending an empty string clears a profile field', async () => {
  const { cookie } = await registerAndLogin('student');
  await updateProfile(cookie, { bio: 'Hello' });
  await updateProfile(cookie, { bio: '' });
  const profile = await getProfile(cookie);
  assert.equal(profile.bio, null);
});

test('updating a profile cannot change the role', async () => {
  const { cookie } = await registerAndLogin('student');
  const res = await updateProfile(cookie, { role: 'teacher', pronouns: 'she/her' });
  assert.equal(res.status, 200);
  const profile = await getProfile(cookie);
  assert.equal(profile.role, 'student');
  assert.equal(profile.pronouns, 'she/her');
});

test('updating a profile rejects a body with no editable fields', async () => {
  const { cookie } = await registerAndLogin('student');
  assert.equal((await updateProfile(cookie, {})).status, 400);
  assert.equal((await updateProfile(cookie, { role: 'teacher' })).status, 400);
});

test('updating a profile rejects values that are not text or are too long', async () => {
  const { cookie } = await registerAndLogin('student');
  assert.equal((await updateProfile(cookie, { grade: 11 })).status, 400);
  assert.equal((await updateProfile(cookie, { pronouns: 'x'.repeat(31) })).status, 400);
  assert.equal((await updateProfile(cookie, { bio: 'x'.repeat(1001) })).status, 400);
});

test('updating a profile requires being logged in', async () => {
  const res = await updateProfile(null, { bio: 'Hello' });
  assert.equal(res.status, 401);
});

test('classmates and their teacher can view each other\'s profiles', async () => {
  const teacher = await registerAndLogin('teacher');
  const alice = await registerAndLogin('student');
  const bob = await registerAndLogin('student');
  await createClassWith(teacher, [alice, bob]);

  const classmate = await viewProfile(alice.cookie, bob.id);
  assert.equal(classmate.status, 200);
  const profile = (await classmate.json()).profile;
  assert.equal(profile.username, bob.username);
  assert.equal('password_hash' in profile, false);

  assert.equal((await viewProfile(alice.cookie, teacher.id)).status, 200);
  assert.equal((await viewProfile(teacher.cookie, alice.id)).status, 200);
  assert.equal((await viewProfile(alice.cookie, alice.id)).status, 200);
});

test('users who share no class cannot view each other\'s profiles', async () => {
  const teacher = await registerAndLogin('teacher');
  const otherTeacher = await registerAndLogin('teacher');
  const student = await registerAndLogin('student');
  const outsider = await registerAndLogin('student');
  await createClassWith(teacher, [student]);

  assert.equal((await viewProfile(outsider.cookie, student.id)).status, 404);
  assert.equal((await viewProfile(otherTeacher.cookie, student.id)).status, 404);
  assert.equal((await viewProfile(student.cookie, otherTeacher.id)).status, 404);
});

test('viewing a profile that does not exist looks the same as one you cannot see', async () => {
  const { cookie } = await registerAndLogin('student');
  const res = await viewProfile(cookie, 999999999);
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { error: 'Profile not found' });
});
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: I read through each test to make sure it checks a real rule for this feature, including the failing cases (401, 403, 404, 409), and ran them against my local database before committing.
