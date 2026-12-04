const test = require('node:test');
const assert = require('node:assert/strict');
const { useTestApp } = require('./helpers');

const { send, registerAndLogin, createClassWith } = useTestApp();

// [GenAI Use] Prompt: "Write tests based on my previous testing guidelines. Test boundary cases on both sides, like a 100 versus 101 character name, and edge cases like blank or null names. Here are the function names: leaveClass, renameClass and deleteClass."
// [GenAI Use] LLM Response Start
test('a student leaves a class and can no longer open it', async () => {
  const teacher = await registerAndLogin('teacher');
  const student = await registerAndLogin('student');
  const classId = await createClassWith(teacher, [student]);

  assert.equal((await send('DELETE', `/api/classes/${classId}/enrollment`, student.cookie)).status, 200);
  const { classes } = await (await send('GET', '/api/classes/enrolled', student.cookie)).json();
  assert.equal(classes.some((c) => c.id === classId), false);
  assert.equal((await send('GET', `/api/classes/${classId}`, student.cookie)).status, 403);
  assert.equal((await send('DELETE', `/api/classes/${classId}/enrollment`, teacher.cookie)).status, 403);
});

test('leaving a class takes the student out of its study groups', async () => {
  const teacher = await registerAndLogin('teacher');
  const [alice, bob, carol] = [await registerAndLogin('student'), await registerAndLogin('student'), await registerAndLogin('student')];
  const classId = await createClassWith(teacher, [alice, bob, carol]);
  const groups = `/api/classes/${classId}/study-groups`;
  const groupId = (await (await send('POST', groups, alice.cookie, { name: 'Pair', max_members: 2 })).json()).id;
  await send('POST', `${groups}/${groupId}/join`, bob.cookie);
  assert.equal((await send('POST', `${groups}/${groupId}/join`, carol.cookie)).status, 409);

  assert.equal((await send('DELETE', `/api/classes/${classId}/enrollment`, alice.cookie)).status, 200);
  const { group } = await (await send('GET', `${groups}/${groupId}`, teacher.cookie)).json();
  assert.equal(group.owner_username, bob.username);
  assert.deepEqual(group.members.map((m) => m.username), [bob.username]);
  assert.equal((await send('POST', `${groups}/${groupId}/join`, carol.cookie)).status, 200);
});

test('a teacher renames a class, and bad names are refused', async () => {
  const teacher = await registerAndLogin('teacher');
  const student = await registerAndLogin('student');
  const classId = await createClassWith(teacher, [student]);
  const other = await createClassWith(teacher);
  const otherName = (await (await send('GET', `/api/classes/${other}`, teacher.cookie)).json()).class.name;
  const rename = (user, body) => send('PUT', `/api/classes/${classId}`, user.cookie, body);

  assert.equal((await rename(teacher, { name: ' New name ' })).status, 200);
  assert.equal((await (await send('GET', `/api/classes/${classId}`, teacher.cookie)).json()).class.name, 'New name');
  assert.equal((await rename(teacher, { name: ' ' })).status, 400);
  assert.equal((await rename(teacher, { name: 'x'.repeat(101) })).status, 400);
  assert.equal((await rename(teacher, { name: otherName })).status, 409);
  assert.equal((await rename(student, { name: 'Taken over' })).status, 403);
});

test('a teacher deletes an empty class, but not one that still has students', async () => {
  const teacher = await registerAndLogin('teacher');
  const student = await registerAndLogin('student');
  const empty = await createClassWith(teacher);
  const full = await createClassWith(teacher, [student]);

  assert.equal((await send('DELETE', `/api/classes/${full}`, student.cookie)).status, 403);
  assert.equal((await send('DELETE', `/api/classes/${full}`, teacher.cookie)).status, 409);
  assert.equal((await send('DELETE', `/api/classes/${empty}`, teacher.cookie)).status, 200);
  assert.equal((await send('GET', `/api/classes/${empty}`, teacher.cookie)).status, 404);
});
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: Getting good coverage without overdoing it took extra prompting. Early tests missed the study group side effects (false negatives), while others checked internal ids too closely (brittle), so the final tests check what a student or teacher would actually see.
