// [GenAI Use] Prompt: "For study groups, let the creator choose the study group limit. When the last group member leaves, delete the group automatically. A student can be part of multiple groups, and the teacher can make groups to assign students to them if they want." and "For the bug: A student who creates a group should not be able to delete it after leaving. And the ownership of the study group should transfer to whoever joined after the owner."
// [GenAI Use] LLM Response Start
const test = require('node:test');
const assert = require('node:assert/strict');
const { useTestApp, pool } = require('./helpers');

const { send, registerAndLogin, createClassWith } = useTestApp();

async function createGroup(user, classId, body) {
  const res = await send('POST', `/api/classes/${classId}/study-groups`, user.cookie, body);
  return (await res.json()).id;
}

async function getGroup(user, classId, groupId) {
  const res = await send('GET', `/api/classes/${classId}/study-groups/${groupId}`, user.cookie);
  return res.status === 200 ? (await res.json()).group : null;
}

function join(student, classId, groupId) {
  return send('POST', `/api/classes/${classId}/study-groups/${groupId}/join`, student.cookie);
}

function leave(student, classId, groupId) {
  return send('POST', `/api/classes/${classId}/study-groups/${groupId}/leave`, student.cookie);
}

test('a student who creates a group joins it, and the class can see it', async () => {
  const teacher = await registerAndLogin('teacher');
  const alice = await registerAndLogin('student');
  const bob = await registerAndLogin('student');
  const classId = await createClassWith(teacher, [alice, bob]);
  const groupId = await createGroup(alice, classId, { name: '  Calc crew  ', description: 'Before quizzes', max_members: 4 });

  const res = await send('GET', `/api/classes/${classId}/study-groups`, bob.cookie);
  const [group] = (await res.json()).groups;
  assert.equal(group.id, groupId);
  assert.equal(group.name, 'Calc crew');
  assert.equal(group.max_members, 4);
  assert.equal(group.member_count, 1);
  assert.equal(group.teacher_made, false);
  assert.equal(group.is_member, false);
  assert.equal(group.owner_username, alice.username);

  const details = await getGroup(teacher, classId, groupId);
  assert.deepEqual(details.members.map((member) => member.username), [alice.username]);
});

test('creating a group rejects bad input and duplicate names in the same class', async () => {
  const teacher = await registerAndLogin('teacher');
  const student = await registerAndLogin('student');
  const outsider = await registerAndLogin('student');
  const classId = await createClassWith(teacher, [student]);
  const create = (user, body) => send('POST', `/api/classes/${classId}/study-groups`, user.cookie, body);

  assert.equal((await create(student, { name: 'Study' })).status, 201);
  assert.equal((await create(student, { name: 'Study' })).status, 409);
  assert.equal((await create(student, {})).status, 400);
  assert.equal((await create(student, { name: 'x'.repeat(101) })).status, 400);
  assert.equal((await create(student, { name: 'x', description: 'x'.repeat(501) })).status, 400);
  assert.equal((await create(student, { name: 'x', max_members: 1 })).status, 400);
  assert.equal((await create(student, { name: 'x', max_members: 51 })).status, 400);
  assert.equal((await create(student, { name: 'x', max_members: '4' })).status, 400);
  assert.equal((await create(outsider, { name: 'x' })).status, 403);
});

test('students can join until the group is full, and leaving frees a spot', async () => {
  const teacher = await registerAndLogin('teacher');
  const [alice, bob, carol] = [await registerAndLogin('student'), await registerAndLogin('student'), await registerAndLogin('student')];
  const classId = await createClassWith(teacher, [alice, bob, carol]);
  const groupId = await createGroup(alice, classId, { name: 'Pair', max_members: 2 });

  assert.equal((await join(bob, classId, groupId)).status, 200);
  assert.equal((await join(bob, classId, groupId)).status, 409);
  assert.equal((await join(carol, classId, groupId)).status, 409);
  assert.equal((await getGroup(teacher, classId, groupId)).is_full, true);

  const res = await leave(bob, classId, groupId);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).group_deleted, false);
  assert.equal((await join(carol, classId, groupId)).status, 200);
  assert.equal((await leave(bob, classId, groupId)).status, 404);
});

test('when the last member leaves, the group is deleted', async () => {
  const teacher = await registerAndLogin('teacher');
  const alice = await registerAndLogin('student');
  const classId = await createClassWith(teacher, [alice]);
  const groupId = await createGroup(alice, classId, { name: 'Solo' });

  const res = await leave(alice, classId, groupId);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).group_deleted, true);
  assert.equal(await getGroup(teacher, classId, groupId), null);
});

test('teacher-made groups are locked: only the teacher adds and removes students', async () => {
  const teacher = await registerAndLogin('teacher');
  const [alice, bob, carol] = [await registerAndLogin('student'), await registerAndLogin('student'), await registerAndLogin('student')];
  const outsider = await registerAndLogin('student');
  const classId = await createClassWith(teacher, [alice, bob, carol]);
  const groupId = await createGroup(teacher, classId, { name: 'Lab group', max_members: 2 });
  const membersPath = `/api/classes/${classId}/study-groups/${groupId}/members`;
  const assign = (username) => send('POST', membersPath, teacher.cookie, { username });

  let group = await getGroup(alice, classId, groupId);
  assert.equal(group.teacher_made, true);
  assert.equal(group.member_count, 0);

  assert.equal((await join(alice, classId, groupId)).status, 403);
  assert.equal((await assign(alice.username)).status, 201);
  assert.equal((await assign(alice.username)).status, 409);
  assert.equal((await assign(bob.username)).status, 201);
  assert.equal((await assign(carol.username)).status, 409);
  assert.equal((await assign(outsider.username)).status, 404);
  assert.equal((await leave(alice, classId, groupId)).status, 403);
  assert.equal((await send('POST', membersPath, alice.cookie, { username: carol.username })).status, 403);

  assert.equal((await send('DELETE', `${membersPath}/${alice.id}`, teacher.cookie)).status, 200);
  assert.equal((await send('DELETE', `${membersPath}/${alice.id}`, teacher.cookie)).status, 404);
  assert.equal((await send('DELETE', `${membersPath}/${bob.id}`, teacher.cookie)).status, 200);
  group = await getGroup(teacher, classId, groupId);
  assert.equal(group.member_count, 0);
});

test('assigning a student rejects a username that is missing or not text', async () => {
  const teacher = await registerAndLogin('teacher');
  const alice = await registerAndLogin('student');
  const classId = await createClassWith(teacher, [alice]);
  const groupId = await createGroup(teacher, classId, { name: 'Lab group' });
  const membersPath = `/api/classes/${classId}/study-groups/${groupId}/members`;

  for (const username of [undefined, '', '   ', 0, false, {}]) {
    const res = await send('POST', membersPath, teacher.cookie, { username });
    assert.equal(res.status, 400, `${JSON.stringify(username)} should be rejected`);
  }
  assert.equal((await getGroup(teacher, classId, groupId)).member_count, 0);
});

test('when the owner leaves, the member who joined earliest becomes the owner', async () => {
  const teacher = await registerAndLogin('teacher');
  const [alice, bob, carol] = [await registerAndLogin('student'), await registerAndLogin('student'), await registerAndLogin('student')];
  const classId = await createClassWith(teacher, [alice, bob, carol]);
  const groupId = await createGroup(alice, classId, { name: 'Study' });
  await join(bob, classId, groupId);
  await join(carol, classId, groupId);
  const path = `/api/classes/${classId}/study-groups/${groupId}`;

  assert.equal((await leave(alice, classId, groupId)).status, 200);
  assert.equal((await getGroup(teacher, classId, groupId)).owner_username, bob.username);
  assert.equal((await send('DELETE', path, alice.cookie)).status, 403);
  assert.equal((await send('DELETE', path, bob.cookie)).status, 200);
});

test('the teacher removing students from a student-made group passes ownership on, then deletes it once empty', async () => {
  const teacher = await registerAndLogin('teacher');
  const alice = await registerAndLogin('student');
  const bob = await registerAndLogin('student');
  const classId = await createClassWith(teacher, [alice, bob]);
  const groupId = await createGroup(alice, classId, { name: 'Study' });
  await join(bob, classId, groupId);
  const membersPath = `/api/classes/${classId}/study-groups/${groupId}/members`;

  let res = await send('DELETE', `${membersPath}/${alice.id}`, teacher.cookie);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).group_deleted, false);
  assert.equal((await getGroup(teacher, classId, groupId)).owner_username, bob.username);

  res = await send('DELETE', `${membersPath}/${bob.id}`, teacher.cookie);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).group_deleted, true);
  assert.equal(await getGroup(teacher, classId, groupId), null);
});

test('the group limit holds even when many students join at the same moment', async () => {
  const teacher = await registerAndLogin('teacher');
  const creator = await registerAndLogin('student');
  const racers = [];
  for (let i = 0; i < 6; i++) racers.push(await registerAndLogin('student'));
  const classId = await createClassWith(teacher, [creator, ...racers]);
  const groupId = await createGroup(creator, classId, { name: 'Popular group', max_members: 3 });

  const results = await Promise.all(racers.map((student) => join(student, classId, groupId)));
  assert.equal(results.filter((res) => res.status === 200).length, 2);
  assert.equal(results.filter((res) => res.status === 409).length, 4);
  assert.equal((await getGroup(teacher, classId, groupId)).member_count, 3);
});

test('the owner or the teacher can delete a group, along with its memberships', async () => {
  const teacher = await registerAndLogin('teacher');
  const alice = await registerAndLogin('student');
  const bob = await registerAndLogin('student');
  const classId = await createClassWith(teacher, [alice, bob]);
  const first = await createGroup(alice, classId, { name: 'First' });
  const second = await createGroup(alice, classId, { name: 'Second' });
  await join(bob, classId, first);
  const path = (groupId) => `/api/classes/${classId}/study-groups/${groupId}`;

  assert.equal((await send('DELETE', path(first), bob.cookie)).status, 403);
  assert.equal((await send('DELETE', path(first), alice.cookie)).status, 200);
  const [[left]] = await pool.execute('select count(*) as count from study_group_members where group_id = ?', [first]);
  assert.equal(left.count, 0);
  assert.equal((await send('DELETE', path(second), teacher.cookie)).status, 200);
  assert.equal((await send('DELETE', path(second), teacher.cookie)).status, 404);
});

test("people outside the class can't see or use its study groups", async () => {
  const teacher = await registerAndLogin('teacher');
  const alice = await registerAndLogin('student');
  const outsider = await registerAndLogin('student');
  const classA = await createClassWith(teacher, [alice]);
  const classB = await createClassWith(teacher, [alice]);
  const groupId = await createGroup(alice, classA, { name: 'Group' });

  assert.equal((await send('GET', `/api/classes/${classA}/study-groups`, outsider.cookie)).status, 403);
  assert.equal((await join(outsider, classA, groupId)).status, 403);
  assert.equal((await send('GET', `/api/classes/${classB}/study-groups/${groupId}`, alice.cookie)).status, 404);
  assert.equal((await send('GET', `/api/classes/${classA}/study-groups`, null)).status, 401);
});

test('deleting a group while students join it never fails', async () => {
  const teacher = await registerAndLogin('teacher');
  const creator = await registerAndLogin('student');
  const joiners = [];
  for (let i = 0; i < 6; i++) joiners.push(await registerAndLogin('student'));
  const classId = await createClassWith(teacher, [creator, ...joiners]);

  for (let trial = 0; trial < 10; trial++) {
    const groupId = await createGroup(creator, classId, { name: `Group ${trial}` });
    const joins = joiners.map((student) => join(student, classId, groupId));
    const deleted = send('DELETE', `/api/classes/${classId}/study-groups/${groupId}`, creator.cookie);

    assert.equal((await deleted).status, 200);
    for (const res of await Promise.all(joins)) {
      assert.ok([200, 404].includes(res.status), `join got ${res.status}`);
    }
    assert.equal(await getGroup(creator, classId, groupId), null);
  }
});
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: I read through each test to make sure it checks a real rule for this feature, including the failing cases (401, 403, 404, 409), and ran them against my local database before committing.
