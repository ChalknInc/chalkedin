const test = require('node:test');
const assert = require('node:assert/strict');
const { useTestApp } = require('./helpers');

const { send, registerAndLogin } = useTestApp();

test('a student can join a class with its code', async () => {
  const teacher = await registerAndLogin('teacher');
  const student = await registerAndLogin('student');
  const created = (await (await send('POST', '/api/classes', teacher.cookie, { name: 'CS 35L' })).json()).class;

  assert.equal((await send('POST', '/api/classes/join', student.cookie, { code: created.join_code })).status, 201);
  const { classes } = await (await send('GET', '/api/classes/enrolled', student.cookie)).json();
  assert.deepEqual(classes.map((c) => c.id), [created.id]);
});
