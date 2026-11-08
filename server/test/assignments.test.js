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
    await pool.query(
      `delete from submissions where assignment_id in (select id from assignments where class_id in (${teacherClasses}))`,
      [createdUsernames]
    );
    await pool.query(`delete from assignments where class_id in (${teacherClasses})`, [createdUsernames]);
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

async function createAssignment(teacher, classId, body) {
  const res = await send('POST', `/api/classes/${classId}/assignments`, teacher.cookie, body);
  return (await res.json()).id;
}

// Returns a date like 2026-12-15, the given number of days from today.
function daysFromNow(days) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

test('creating an assignment fills in defaults and trims the title', async () => {
  const teacher = await registerAndLogin('teacher');
  const classId = await createClassWith(teacher);
  const id = await createAssignment(teacher, classId, { title: '  HW 1  ' });

  const res = await send('GET', `/api/classes/${classId}/assignments/${id}`, teacher.cookie);
  const { assignment } = await res.json();
  assert.equal(assignment.title, 'HW 1');
  assert.equal(assignment.description, null);
  assert.equal(assignment.due_date, null);
  assert.equal(assignment.points_possible, 100);
});

test('creating an assignment rejects a bad title or points', async () => {
  const teacher = await registerAndLogin('teacher');
  const classId = await createClassWith(teacher);
  const create = (body) => send('POST', `/api/classes/${classId}/assignments`, teacher.cookie, body);

  assert.equal((await create({})).status, 400);
  assert.equal((await create({ title: '   ' })).status, 400);
  assert.equal((await create({ title: 'x'.repeat(201) })).status, 400);
  assert.equal((await create({ title: 'HW', description: 5 })).status, 400);
  assert.equal((await create({ title: 'HW', points_possible: 0 })).status, 400);
  assert.equal((await create({ title: 'HW', points_possible: 10001 })).status, 400);
  assert.equal((await create({ title: 'HW', points_possible: 2.5 })).status, 400);
  assert.equal((await create({ title: 'HW', points_possible: 'abc' })).status, 400);
});

test('assignments are listed soonest due first, with no due date last', async () => {
  const teacher = await registerAndLogin('teacher');
  const classId = await createClassWith(teacher);
  await createAssignment(teacher, classId, { title: 'No due date' });
  await createAssignment(teacher, classId, { title: 'Due in 10 days', due_date: daysFromNow(10) });
  await createAssignment(teacher, classId, { title: 'Due in 2 days', due_date: daysFromNow(2) });

  const res = await send('GET', `/api/classes/${classId}/assignments`, teacher.cookie);
  const titles = (await res.json()).assignments.map((assignment) => assignment.title);
  assert.deepEqual(titles, ['Due in 2 days', 'Due in 10 days', 'No due date']);
});

test('a class member can get one assignment, but not one from another class', async () => {
  const teacher = await registerAndLogin('teacher');
  const student = await registerAndLogin('student');
  const classA = await createClassWith(teacher, [student]);
  const classB = await createClassWith(teacher);
  const inA = await createAssignment(teacher, classA, { title: 'In class A' });
  const inB = await createAssignment(teacher, classB, { title: 'In class B' });

  const res = await send('GET', `/api/classes/${classA}/assignments/${inA}`, student.cookie);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).assignment.title, 'In class A');

  assert.equal((await send('GET', `/api/classes/${classA}/assignments/${inB}`, student.cookie)).status, 404);
  assert.equal((await send('GET', `/api/classes/${classA}/assignments/999999999`, student.cookie)).status, 404);
});

test('editing an assignment only changes the fields sent', async () => {
  const teacher = await registerAndLogin('teacher');
  const classId = await createClassWith(teacher);
  const id = await createAssignment(teacher, classId, {
    title: 'HW 1',
    description: 'Read chapter 1',
    due_date: daysFromNow(7),
    points_possible: 100,
  });
  const path = `/api/classes/${classId}/assignments/${id}`;

  assert.equal((await send('PUT', path, teacher.cookie, { title: 'HW 1 (revised)', points_possible: 50 })).status, 200);
  let { assignment } = await (await send('GET', path, teacher.cookie)).json();
  assert.equal(assignment.title, 'HW 1 (revised)');
  assert.equal(assignment.points_possible, 50);
  assert.equal(assignment.description, 'Read chapter 1');
  assert.notEqual(assignment.due_date, null);

  assert.equal((await send('PUT', path, teacher.cookie, { description: '', due_date: null })).status, 200);
  ({ assignment } = await (await send('GET', path, teacher.cookie)).json());
  assert.equal(assignment.description, null);
  assert.equal(assignment.due_date, null);
});

test('editing an assignment rejects bad values and assignments from another class', async () => {
  const teacher = await registerAndLogin('teacher');
  const classA = await createClassWith(teacher);
  const classB = await createClassWith(teacher);
  const id = await createAssignment(teacher, classA, { title: 'HW 1' });
  const inB = await createAssignment(teacher, classB, { title: 'In class B' });
  const path = `/api/classes/${classA}/assignments/${id}`;

  assert.equal((await send('PUT', path, teacher.cookie, {})).status, 400);
  assert.equal((await send('PUT', path, teacher.cookie, { title: '' })).status, 400);
  assert.equal((await send('PUT', path, teacher.cookie, { points_possible: 0 })).status, 400);
  assert.equal((await send('PUT', path, teacher.cookie, { due_date: '2020-01-01' })).status, 400);
  assert.equal((await send('PUT', `/api/classes/${classA}/assignments/${inB}`, teacher.cookie, { title: 'x' })).status, 404);
});

test('students cannot create, edit or delete assignments', async () => {
  const teacher = await registerAndLogin('teacher');
  const student = await registerAndLogin('student');
  const classId = await createClassWith(teacher, [student]);
  const id = await createAssignment(teacher, classId, { title: 'HW 1' });
  const path = `/api/classes/${classId}/assignments`;

  assert.equal((await send('POST', path, student.cookie, { title: 'Mine' })).status, 403);
  assert.equal((await send('PUT', `${path}/${id}`, student.cookie, { title: 'Mine' })).status, 403);
  assert.equal((await send('DELETE', `${path}/${id}`, student.cookie)).status, 403);
});

test('an assignment with no submissions can be deleted', async () => {
  const teacher = await registerAndLogin('teacher');
  const classId = await createClassWith(teacher);
  const id = await createAssignment(teacher, classId, { title: 'HW 1' });
  const path = `/api/classes/${classId}/assignments/${id}`;

  assert.equal((await send('DELETE', path, teacher.cookie)).status, 200);
  assert.equal((await send('GET', path, teacher.cookie)).status, 404);
  assert.equal((await send('DELETE', path, teacher.cookie)).status, 404);
});

test('an assignment that a student submitted cannot be deleted', async () => {
  const teacher = await registerAndLogin('teacher');
  const student = await registerAndLogin('student');
  const classId = await createClassWith(teacher, [student]);
  const id = await createAssignment(teacher, classId, { title: 'HW 1' });
  // There's no submit route yet, so add the submission directly.
  await pool.execute('insert into submissions (assignment_id, student_id, text) values (?, ?, ?)', [
    id,
    student.id,
    'My answer',
  ]);
  const path = `/api/classes/${classId}/assignments/${id}`;

  assert.equal((await send('DELETE', path, teacher.cookie)).status, 409);
  assert.equal((await send('GET', path, teacher.cookie)).status, 200);
});
