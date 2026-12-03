const test = require('node:test');
const assert = require('node:assert/strict');
const { useTestApp } = require('./helpers');

const { send, registerAndLogin } = useTestApp();

// [GenAI Use] Prompt: "Write tests based on my previous testing guidelines, covering boundary cases on both sides and edge cases like a missing or null code. Here is the function name: joinClass."
// [GenAI Use] LLM Response Start
test('a student can join a class with its code', async () => {
  const teacher = await registerAndLogin('teacher');
  const student = await registerAndLogin('student');
  const created = (await (await send('POST', '/api/classes', teacher.cookie, { name: 'CS 35L' })).json()).class;

  assert.equal((await send('POST', '/api/classes/join', student.cookie, { join_code: created.join_code })).status, 201);
  const { classes } = await (await send('GET', '/api/classes/enrolled', student.cookie)).json();
  assert.deepEqual(classes.map((c) => c.id), [created.id]);
});

test('joining fails with no code, an unknown code, twice, or as a teacher', async () => {
  const teacher = await registerAndLogin('teacher');
  const student = await registerAndLogin('student');
  const created = (await (await send('POST', '/api/classes', teacher.cookie, { name: 'CS 35L' })).json()).class;
  const join = (user, body) => send('POST', '/api/classes/join', user?.cookie, body);

  assert.equal((await join(student, {})).status, 400);
  assert.equal((await join(student, { join_code: 'NOPE0000' })).status, 404);
  assert.equal((await join(student, { join_code: created.join_code })).status, 201);
  assert.equal((await join(student, { join_code: created.join_code })).status, 409);
  assert.equal((await join(teacher, { join_code: created.join_code })).status, 403);
  assert.equal((await join(null, { join_code: created.join_code })).status, 401);
});
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: It took a few prompts to get full coverage without overdoing it. The first version tested many near-identical bad codes, which added nothing, so I kept one per failure type: no code, unknown, already joined, and a teacher.
