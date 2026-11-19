const test = require('node:test');
const assert = require('node:assert/strict');
const { useTestApp } = require('./helpers');

const { send, registerAndLogin, createClassWith } = useTestApp();

test('class search finds assignments, announcements and feedback, keeping anonymous posts anonymous', async () => {
  const teacher = await registerAndLogin('teacher');
  const alice = await registerAndLogin('student');
  const outsider = await registerAndLogin('student');
  const classId = await createClassWith(teacher, [alice]);
  await send('POST', `/api/classes/${classId}/assignments`, teacher.cookie, { title: 'Lab 3: Git', description: 'Branches' });
  await send('POST', `/api/classes/${classId}/assignments`, teacher.cookie, { title: 'Essay' });
  await send('POST', `/api/classes/${classId}/announcements`, teacher.cookie, { body: 'Lab 3 is due Friday' });
  await send('POST', `/api/classes/${classId}/feedback`, alice.cookie, { body: 'Lab 3 was too long', anonymous: true });
  const search = (user, q) => send('GET', `/api/classes/${classId}/search?q=${encodeURIComponent(q)}`, user.cookie);

  const res = await search(alice, 'lab 3');
  assert.equal(res.status, 200);
  const results = await res.json();
  assert.deepEqual(results.assignments.map((a) => a.title), ['Lab 3: Git']);
  assert.equal(results.announcements.length, 1);
  assert.equal(results.feedback_posts.length, 1);
  assert.equal(results.feedback_posts[0].anonymous, true);
  assert.equal(results.feedback_posts[0].author_username, null);

  const wildcard = await (await search(alice, '_')).json();
  assert.equal(wildcard.assignments.length + wildcard.announcements.length + wildcard.feedback_posts.length, 0);
  assert.equal((await send('GET', `/api/classes/${classId}/search`, alice.cookie)).status, 400);
  assert.equal((await search(alice, 'x'.repeat(101))).status, 400);
  assert.equal((await search(outsider, 'lab')).status, 403);
});

test('student search needs q and treats _ and % as plain characters', async () => {
  const teacher = await registerAndLogin('teacher');
  const alice = await registerAndLogin('student');
  const classId = await createClassWith(teacher, [alice]);
  const search = (q) =>
    send('GET', `/api/classes/${classId}/students/search${q === undefined ? '' : `?q=${encodeURIComponent(q)}`}`, teacher.cookie);

  assert.equal((await search()).status, 400);
  assert.equal((await search('  ')).status, 400);
  assert.equal((await (await search('%')).json()).students.length, 0);
  assert.equal((await (await search(alice.username)).json()).students.length, 1);
});
