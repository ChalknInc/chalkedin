const test = require('node:test');
const assert = require('node:assert/strict');
const { useTestApp } = require('./helpers');

const { send, registerAndLogin, createClassWith } = useTestApp();

test('a teacher adds a student once; adding them again is refused', async () => {
  const teacher = await registerAndLogin('teacher');
  const student = await registerAndLogin('student');
  const classId = await createClassWith(teacher);
  const path = `/api/classes/${classId}/students`;

  const first = await send('POST', path, teacher.cookie, { username: student.username });
  assert.equal(first.status, 201);
  assert.deepEqual(await first.json(), { added: 1 });

  assert.equal((await send('POST', path, teacher.cookie, { username: student.username })).status, 409);
  const { students } = await (await send('GET', path, teacher.cookie)).json();
  assert.deepEqual(students.map((s) => s.username), [student.username]);
});

test('adding a student needs a username, and only adds students', async () => {
  const teacher = await registerAndLogin('teacher');
  const otherTeacher = await registerAndLogin('teacher');
  const classId = await createClassWith(teacher);
  const path = `/api/classes/${classId}/students`;

  assert.equal((await send('POST', path, teacher.cookie, {})).status, 400);
  assert.equal((await send('POST', path, teacher.cookie)).status, 400);
  assert.equal((await send('POST', path, teacher.cookie, { username: '  ' })).status, 400);
  assert.equal((await send('POST', path, teacher.cookie, { username: 5 })).status, 400);

  const res = await send('POST', path, teacher.cookie, { username: otherTeacher.username });
  assert.equal(res.status, 201);
  assert.deepEqual(await res.json(), { added: 0 });
});
