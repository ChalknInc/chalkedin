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
    // Nothing cascades, so delete children before their parents
    const classIds = 'select c.id from classes c join users u on u.id = c.teacher_id where u.username in (?)';
    await pool.query(
      `delete from submissions where assignment_id in (select id from assignments where class_id in (${classIds}))`,
      [createdUsernames]
    );
    await pool.query(`delete from assignments where class_id in (${classIds})`, [createdUsernames]);
    await pool.query(`delete from enrollments where class_id in (${classIds})`, [createdUsernames]);
    await pool.query(
      'delete from classes where teacher_id in (select id from users where username in (?))',
      [createdUsernames]
    );
    await pool.query('delete from users where username in (?)', [createdUsernames]);
  }
  await pool.end();
});

async function api(method, path, cookie, body) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
}

async function registerAndLogin(role) {
  const username = randomUsername();
  createdUsernames.push(username);
  const res = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password: 'Testpass123!', role, security_answer: 'spider-man' }),
  });
  return { username, cookie: role === 'teacher' ? await makeTeacher(baseUrl, username) : cookieFrom(res) };
}

// A teacher with one class, one enrolled student and one 100-point assignment
async function setUpClass() {
  const teacher = await registerAndLogin('teacher');
  const student = await registerAndLogin('student');
  const { data: created } = await api('POST', '/api/classes', teacher.cookie, { name: 'CS 35L' });
  const classId = created.class.id;
  await api('POST', `/api/classes/${classId}/students`, teacher.cookie, { username: student.username });
  const { data: assignment } = await api('POST', `/api/classes/${classId}/assignments`, teacher.cookie, {
    title: 'Essay',
  });
  const base = `/api/classes/${classId}/assignments/${assignment.id}`;
  return { teacher, student, classId, assignmentId: assignment.id, base };
}

async function submitAndGetId(ctx, text) {
  await api('PUT', `${ctx.base}/submission`, ctx.student.cookie, { text });
  const { data } = await api('GET', `${ctx.base}/submissions`, ctx.teacher.cookie);
  return data.submissions[0].id;
}

// [GenAI Use] Prompt: "Write tests based on my previous testing guidelines. Test boundary cases on both sides for these functions, and edge cases like empty text, missing scores and nulls. Here are the function names: submitAssignment and gradeSubmission."
// [GenAI Use] LLM Response Start
test('a student submits, the teacher grades, and the student sees the grade', async () => {
  const ctx = await setUpClass();
  const submit = await api('PUT', `${ctx.base}/submission`, ctx.student.cookie, { text: 'My essay' });
  assert.equal(submit.status, 200);

  const { data } = await api('GET', `${ctx.base}/submissions`, ctx.teacher.cookie);
  assert.equal(data.submissions.length, 1);
  assert.equal(data.submissions[0].text, 'My essay');

  const grade = await api('PUT', `${ctx.base}/submissions/${data.submissions[0].id}/grade`, ctx.teacher.cookie, {
    score: 92,
    feedback: 'Nice work',
  });
  assert.equal(grade.status, 200);

  const mine = await api('GET', `/api/classes/${ctx.classId}/my-submissions`, ctx.student.cookie);
  assert.equal(mine.data.submissions[0].score, 92);
  assert.equal(mine.data.submissions[0].feedback, 'Nice work');
});

test('resubmitting before grading replaces the text', async () => {
  const ctx = await setUpClass();
  await api('PUT', `${ctx.base}/submission`, ctx.student.cookie, { text: 'First draft' });
  await api('PUT', `${ctx.base}/submission`, ctx.student.cookie, { text: 'Second draft' });
  const { data } = await api('GET', `${ctx.base}/submissions`, ctx.teacher.cookie);
  assert.equal(data.submissions.length, 1);
  assert.equal(data.submissions[0].text, 'Second draft');
});

test('resubmitting after grading is refused and keeps the graded text', async () => {
  const ctx = await setUpClass();
  const id = await submitAndGetId(ctx, 'Graded text');
  await api('PUT', `${ctx.base}/submissions/${id}/grade`, ctx.teacher.cookie, { score: 92 });

  const res = await api('PUT', `${ctx.base}/submission`, ctx.student.cookie, { text: 'New text' });
  assert.equal(res.status, 409);
  const { data } = await api('GET', `${ctx.base}/submissions`, ctx.teacher.cookie);
  assert.equal(data.submissions[0].text, 'Graded text');
});

test('submitting after the due date is refused', async () => {
  const ctx = await setUpClass();
  await pool.query('update assignments set due_date = ? where id = ?', [new Date(Date.now() - 60000), ctx.assignmentId]);
  const res = await api('PUT', `${ctx.base}/submission`, ctx.student.cookie, { text: 'Too late' });
  assert.equal(res.status, 403);
});

test('submitting empty text is refused', async () => {
  const ctx = await setUpClass();
  for (const body of [{}, { text: '' }, { text: '   ' }]) {
    const res = await api('PUT', `${ctx.base}/submission`, ctx.student.cookie, body);
    assert.equal(res.status, 400);
  }
});

test('a teacher cannot submit', async () => {
  const ctx = await setUpClass();
  const res = await api('PUT', `${ctx.base}/submission`, ctx.teacher.cookie, { text: 'Teacher text' });
  assert.equal(res.status, 403);
});

test('grading rejects a missing, negative, non-number or too-high score', async () => {
  const ctx = await setUpClass();
  const id = await submitAndGetId(ctx, 'My essay');
  for (const body of [{}, { score: -1 }, { score: 'abc' }, { score: 500 }]) {
    const res = await api('PUT', `${ctx.base}/submissions/${id}/grade`, ctx.teacher.cookie, body);
    assert.equal(res.status, 400);
  }
});

test('grading a submission that does not exist returns 404', async () => {
  const ctx = await setUpClass();
  const res = await api('PUT', `${ctx.base}/submissions/999999999/grade`, ctx.teacher.cookie, { score: 90 });
  assert.equal(res.status, 404);
});

test('a student cannot see the submissions list', async () => {
  const ctx = await setUpClass();
  const res = await api('GET', `${ctx.base}/submissions`, ctx.student.cookie);
  assert.equal(res.status, 403);
});
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: The first tests were too weak: some only checked the status code, so they would pass even if the text or grade was saved wrong (false negatives). I asked for checks on the saved results, while keeping them off implementation details so they don't become brittle.
