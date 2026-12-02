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

test("the gradebook counts each student's work and averages their grades as a percentage", async () => {
  const teacher = await registerAndLogin('teacher');
  const [alice, bob] = [await registerAndLogin('student'), await registerAndLogin('student')];
  const classId = await createClassWith(teacher, [alice, bob]);
  const quiz = await createAssignment(teacher, classId, { title: 'Quiz', points_possible: 10 });
  const essay = await createAssignment(teacher, classId, { title: 'Essay', points_possible: 100 });
  const late = await createAssignment(teacher, classId, { title: 'Late' });
  await submit(alice, classId, quiz);
  await grade(teacher, classId, quiz, 10);
  await submit(alice, classId, essay);
  await grade(teacher, classId, essay, 70);
  await makeOverdue(late);

  const res = await send('GET', `/api/classes/${classId}/gradebook`, teacher.cookie);
  assert.equal(res.status, 200);
  const byName = Object.fromEntries((await res.json()).students.map((s) => [s.username, s]));
  const summary = (s) => [s.submitted, s.graded, s.missing, s.average_percent];
  assert.deepEqual(summary(byName[alice.username]), [2, 2, 1, 85]);
  assert.deepEqual(summary(byName[bob.username]), [0, 0, 1, null]);
});

test('only the class teacher can see the gradebook', async () => {
  const teacher = await registerAndLogin('teacher');
  const otherTeacher = await registerAndLogin('teacher');
  const alice = await registerAndLogin('student');
  const classId = await createClassWith(teacher, [alice]);
  const path = `/api/classes/${classId}/gradebook`;

  assert.equal((await send('GET', path, alice.cookie)).status, 403);
  assert.equal((await send('GET', path, otherTeacher.cookie)).status, 403);
  assert.equal((await send('GET', path, null)).status, 401);
});
