// [GenAI Use] Prompt: "Lets pivot to working on the posting assignments to the class and students feature." and "We will separate the announcement table, add an optional title for announcements so the creator can add notes or context to the assignment. Edit/Delete options should be kept, but deleting assignments with submissions are refused."
// [GenAI Use] LLM Response Start
const test = require('node:test');
const assert = require('node:assert/strict');
const { useTestApp, pool } = require('./helpers');

const { send, registerAndLogin, createClassWith } = useTestApp();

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
  await send('PUT', `/api/classes/${classId}/assignments/${id}/submission`, student.cookie, { text: 'My answer' });
  const path = `/api/classes/${classId}/assignments/${id}`;

  assert.equal((await send('DELETE', path, teacher.cookie)).status, 409);
  assert.equal((await send('GET', path, teacher.cookie)).status, 200);
});

test('points cannot be lowered below a score the teacher already gave', async () => {
  const teacher = await registerAndLogin('teacher');
  const student = await registerAndLogin('student');
  const classId = await createClassWith(teacher, [student]);
  const id = await createAssignment(teacher, classId, { title: 'Essay', points_possible: 100 });
  const path = `/api/classes/${classId}/assignments/${id}`;
  await send('PUT', `${path}/submission`, student.cookie, { text: 'My essay' });
  const { submissions } = await (await send('GET', `${path}/submissions`, teacher.cookie)).json();
  await send('PUT', `${path}/submissions/${submissions[0].id}/grade`, teacher.cookie, { score: 92 });

  assert.equal((await send('PUT', path, teacher.cookie, { points_possible: 50 })).status, 409);
  assert.equal((await send('PUT', path, teacher.cookie, { points_possible: 100 })).status, 200);
  assert.equal((await send('PUT', path, teacher.cookie, { points_possible: 92 })).status, 200);
  const { assignment } = await (await send('GET', path, teacher.cookie)).json();
  assert.equal(assignment.points_possible, 92);
});

test('an overdue assignment can be edited when its due date is sent unchanged', async () => {
  const teacher = await registerAndLogin('teacher');
  const classId = await createClassWith(teacher);
  const id = await createAssignment(teacher, classId, { title: 'HW 1' });
  // Assignments can't be created with a past due date, so set it directly.
  await pool.execute('update assignments set due_date = ? where id = ?', [new Date(Date.now() - 24 * 60 * 60 * 1000), id]);
  const path = `/api/classes/${classId}/assignments/${id}`;
  const { assignment } = await (await send('GET', path, teacher.cookie)).json();

  const sameDate = { title: 'HW 1 (typo fixed)', due_date: assignment.due_date };
  assert.equal((await send('PUT', path, teacher.cookie, sameDate)).status, 200);
  const otherPastDate = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
  assert.equal((await send('PUT', path, teacher.cookie, { due_date: otherPastDate })).status, 400);
});
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: I read through each test to make sure it checks a real rule for this feature, including the failing cases (401, 403, 404, 409), and ran them against my local database before committing. Using the format of this set of tests, later test files for students, the to-do list, class search and the gradebook reuse this same setup and pattern (useTestApp with send, registerAndLogin and createClassWith), so I treated them as basic code and did not mark them separately.
