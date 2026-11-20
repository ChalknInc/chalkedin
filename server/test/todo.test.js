const test = require('node:test');
const assert = require('node:assert/strict');
const { useTestApp, pool } = require('./helpers');

const { send, registerAndLogin, createClassWith } = useTestApp();

async function createAssignment(teacher, classId, body) {
  const res = await send('POST', `/api/classes/${classId}/assignments`, teacher.cookie, body);
  return (await res.json()).id;
}

async function submit(student, classId, assignmentId) {
  await send('PUT', `/api/classes/${classId}/assignments/${assignmentId}/submission`, student.cookie, { text: 'My work' });
}

async function grade(teacher, classId, assignmentId, score) {
  const path = `/api/classes/${classId}/assignments/${assignmentId}`;
  const { submissions } = await (await send('GET', `${path}/submissions`, teacher.cookie)).json();
  await send('PUT', `${path}/submissions/${submissions[0].id}/grade`, teacher.cookie, { score });
}

// Assignments can't be created with a past due date, so set it directly.
async function makeOverdue(assignmentId) {
  await pool.execute('update assignments set due_date = ? where id = ?', [new Date(Date.now() - 24 * 60 * 60 * 1000), assignmentId]);
}

test('the to-do list shows assignments across classes with their status, soonest due first', async () => {
  const teacher = await registerAndLogin('teacher');
  const alice = await registerAndLogin('student');
  const classA = await createClassWith(teacher, [alice]);
  const classB = await createClassWith(teacher, [alice]);
  const daysFromNow = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const graded = await createAssignment(teacher, classA, { title: 'Graded', due_date: daysFromNow(3) });
  const submitted = await createAssignment(teacher, classB, { title: 'Submitted', due_date: daysFromNow(5) });
  const missing = await createAssignment(teacher, classA, { title: 'Missing' });
  await createAssignment(teacher, classB, { title: 'To do', due_date: daysFromNow(9) });
  await createAssignment(teacher, classA, { title: 'No due date' });
  await submit(alice, classA, graded);
  await grade(teacher, classA, graded, 90);
  await submit(alice, classB, submitted);
  await makeOverdue(missing);

  const res = await send('GET', '/api/classes/todo', alice.cookie);
  assert.equal(res.status, 200);
  const { assignments } = await res.json();
  assert.deepEqual(
    assignments.map((a) => [a.title, a.status]),
    [['Missing', 'missing'], ['Graded', 'graded'], ['Submitted', 'submitted'], ['To do', 'to_do'], ['No due date', 'to_do']]
  );
  assert.equal(assignments[1].score, 90);
});

test('the to-do list is only for students and only shows their own classes', async () => {
  const teacher = await registerAndLogin('teacher');
  const [alice, bob] = [await registerAndLogin('student'), await registerAndLogin('student')];
  const classId = await createClassWith(teacher, [alice]);
  await createAssignment(teacher, classId, { title: 'HW 1' });

  assert.equal((await send('GET', '/api/classes/todo', teacher.cookie)).status, 403);
  assert.equal((await send('GET', '/api/classes/todo', null)).status, 401);
  const res = await send('GET', '/api/classes/todo', bob.cookie);
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).assignments, []);
});
