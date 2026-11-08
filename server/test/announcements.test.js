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
    // Rows that reference classes and users must go first.
    const teacherClasses = 'select id from classes where teacher_id in (select id from users where username in (?))';
    await pool.query(`delete from announcements where class_id in (${teacherClasses})`, [createdUsernames]);
    await pool.query(`delete from enrollments where class_id in (${teacherClasses})`, [createdUsernames]);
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
    body: JSON.stringify({ username, password: 'testpass123', role }),
  });
  const data = await res.json();
  return { username, id: data.user.id, cookie: cookieFrom(res) };
}

function send(method, path, cookie, body) {
  return fetch(`${baseUrl}${path}`, {
    method,
    headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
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

async function postAnnouncement(teacher, classId, body) {
  const res = await send('POST', `/api/classes/${classId}/announcements`, teacher.cookie, body);
  return (await res.json()).id;
}

async function getAnnouncements(user, classId) {
  const res = await send('GET', `/api/classes/${classId}/announcements`, user.cookie);
  return (await res.json()).announcements;
}

test('a teacher posts announcements and students see them newest first', async () => {
  const teacher = await registerAndLogin('teacher');
  const student = await registerAndLogin('student');
  const classId = await createClassWith(teacher, [student]);
  await postAnnouncement(teacher, classId, { body: '  Quiz moved to Friday.  ' });
  await postAnnouncement(teacher, classId, { title: 'Field trip', body: 'Bring a signed form.' });

  const announcements = await getAnnouncements(student, classId);
  assert.equal(announcements.length, 2);
  assert.equal(announcements[0].title, 'Field trip');
  assert.equal(announcements[1].title, null);
  assert.equal(announcements[1].body, 'Quiz moved to Friday.');
  assert.equal(announcements[0].author_username, teacher.username);
  assert.equal(announcements[0].updated_at, null);
});

test('posting an announcement rejects a missing or too-long body and a bad title', async () => {
  const teacher = await registerAndLogin('teacher');
  const classId = await createClassWith(teacher);
  const post = (body) => send('POST', `/api/classes/${classId}/announcements`, teacher.cookie, body);

  assert.equal((await post({})).status, 400);
  assert.equal((await post({ title: 'Only a title' })).status, 400);
  assert.equal((await post({ body: '   ' })).status, 400);
  assert.equal((await post({ body: 'x'.repeat(5001) })).status, 400);
  assert.equal((await post({ title: 'x'.repeat(201), body: 'Hi' })).status, 400);
  assert.equal((await post({ title: 5, body: 'Hi' })).status, 400);
});

test('students can read announcements but not post, edit or delete them', async () => {
  const teacher = await registerAndLogin('teacher');
  const student = await registerAndLogin('student');
  const classId = await createClassWith(teacher, [student]);
  const id = await postAnnouncement(teacher, classId, { body: 'Hello class' });
  const path = `/api/classes/${classId}/announcements`;

  assert.equal((await send('GET', path, student.cookie)).status, 200);
  assert.equal((await send('POST', path, student.cookie, { body: 'Mine' })).status, 403);
  assert.equal((await send('PUT', `${path}/${id}`, student.cookie, { body: 'Mine' })).status, 403);
  assert.equal((await send('DELETE', `${path}/${id}`, student.cookie)).status, 403);
});

test('people outside the class cannot read its announcements', async () => {
  const teacher = await registerAndLogin('teacher');
  const outsider = await registerAndLogin('student');
  const classId = await createClassWith(teacher);
  await postAnnouncement(teacher, classId, { body: 'Hello class' });

  assert.equal((await send('GET', `/api/classes/${classId}/announcements`, outsider.cookie)).status, 403);
});

test('editing an announcement only changes the fields sent and marks it edited', async () => {
  const teacher = await registerAndLogin('teacher');
  const classId = await createClassWith(teacher);
  const id = await postAnnouncement(teacher, classId, { title: 'Field trip', body: 'Bring a form.' });
  const path = `/api/classes/${classId}/announcements/${id}`;

  assert.equal((await send('PUT', path, teacher.cookie, { body: 'Bring a signed form.' })).status, 200);
  let [announcement] = await getAnnouncements(teacher, classId);
  assert.equal(announcement.title, 'Field trip');
  assert.equal(announcement.body, 'Bring a signed form.');
  assert.notEqual(announcement.updated_at, null);

  assert.equal((await send('PUT', path, teacher.cookie, { title: '' })).status, 200);
  [announcement] = await getAnnouncements(teacher, classId);
  assert.equal(announcement.title, null);

  assert.equal((await send('PUT', path, teacher.cookie, {})).status, 400);
  assert.equal((await send('PUT', path, teacher.cookie, { body: '' })).status, 400);
});

test("a teacher can't edit or delete another class's announcement through this class", async () => {
  const teacher = await registerAndLogin('teacher');
  const classA = await createClassWith(teacher);
  const classB = await createClassWith(teacher);
  const inB = await postAnnouncement(teacher, classB, { body: 'Class B news' });
  const path = `/api/classes/${classA}/announcements/${inB}`;

  assert.equal((await send('PUT', path, teacher.cookie, { body: 'Wrong class' })).status, 404);
  assert.equal((await send('DELETE', path, teacher.cookie)).status, 404);
  assert.equal((await getAnnouncements(teacher, classB))[0].body, 'Class B news');
});

test('a teacher can delete an announcement', async () => {
  const teacher = await registerAndLogin('teacher');
  const classId = await createClassWith(teacher);
  const id = await postAnnouncement(teacher, classId, { body: 'Hello class' });
  const path = `/api/classes/${classId}/announcements/${id}`;

  assert.equal((await send('DELETE', path, teacher.cookie)).status, 200);
  assert.deepEqual(await getAnnouncements(teacher, classId), []);
  assert.equal((await send('DELETE', path, teacher.cookie)).status, 404);
});
