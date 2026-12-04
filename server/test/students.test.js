const test = require('node:test');
const assert = require('node:assert/strict');
const { useTestApp, pool } = require('./helpers');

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

  assert.equal((await send('POST', path, teacher.cookie, { username: otherTeacher.username })).status, 404);
  assert.equal((await send('POST', path, teacher.cookie, { username: 'no_such_user_here' })).status, 404);
});

test('a teacher removes a student; their work is kept and they leave the class', async () => {
  const teacher = await registerAndLogin('teacher');
  const alice = await registerAndLogin('student');
  const classId = await createClassWith(teacher, [alice]);
  const created = await send('POST', `/api/classes/${classId}/assignments`, teacher.cookie, { title: 'HW 1' });
  const assignmentId = (await created.json()).id;
  await send('PUT', `/api/classes/${classId}/assignments/${assignmentId}/submission`, alice.cookie, { text: 'My work' });
  const path = `/api/classes/${classId}/students/${alice.id}`;

  assert.equal((await send('DELETE', path, alice.cookie)).status, 403);
  assert.equal((await send('DELETE', path, teacher.cookie)).status, 200);
  assert.equal((await send('DELETE', path, teacher.cookie)).status, 404);
  assert.equal((await send('GET', `/api/classes/${classId}`, alice.cookie)).status, 403);
  const [kept] = await pool.execute('select 1 from submissions where assignment_id = ? and student_id = ?', [assignmentId, alice.id]);
  assert.equal(kept.length, 1);
});

test('removing a student takes them out of the class study groups', async () => {
  const teacher = await registerAndLogin('teacher');
  const [alice, bob] = [await registerAndLogin('student'), await registerAndLogin('student')];
  const classId = await createClassWith(teacher, [alice, bob]);
  const groups = `/api/classes/${classId}/study-groups`;
  const shared = (await (await send('POST', groups, alice.cookie, { name: 'Shared' })).json()).id;
  await send('POST', `${groups}/${shared}/join`, bob.cookie);
  const solo = (await (await send('POST', groups, alice.cookie, { name: 'Solo' })).json()).id;
  const lab = (await (await send('POST', groups, teacher.cookie, { name: 'Lab' })).json()).id;
  await send('POST', `${groups}/${lab}/members`, teacher.cookie, { username: alice.username });

  assert.equal((await send('DELETE', `/api/classes/${classId}/students/${alice.id}`, teacher.cookie)).status, 200);
  const getGroup = async (id) => {
    const res = await send('GET', `${groups}/${id}`, teacher.cookie);
    return res.status === 200 ? (await res.json()).group : null;
  };
  const sharedGroup = await getGroup(shared);
  assert.equal(sharedGroup.owner_username, bob.username);
  assert.deepEqual(sharedGroup.members.map((m) => m.username), [bob.username]);
  assert.equal(await getGroup(solo), null);
  assert.equal((await getGroup(lab)).member_count, 0);
});

test('removing a student id that is not a number is not found', async () => {
  const teacher = await registerAndLogin('teacher');
  const classId = await createClassWith(teacher);

  for (const id of ['abc', 'undefined', '1.5', '-1']) {
    const res = await send('DELETE', `/api/classes/${classId}/students/${id}`, teacher.cookie);
    assert.equal(res.status, 404, id);
  }
});
