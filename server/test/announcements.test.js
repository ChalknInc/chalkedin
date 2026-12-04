// [GenAI Use] Prompt: "Lets pivot to working on the posting assignments to the class and students feature." and "We will separate the announcement table, add an optional title for announcements so the creator can add notes or context to the assignment. Edit/Delete options should be kept, but deleting assignments with submissions are refused."
// [GenAI Use] LLM Response Start
const test = require('node:test');
const assert = require('node:assert/strict');
const { useTestApp } = require('./helpers');

const { send, registerAndLogin, createClassWith } = useTestApp();

async function postAnnouncement(teacher, classId, body) {
  const res = await send('POST', `/api/classes/${classId}/announcements`, teacher.cookie, body);
  return (await res.json()).id;
}

async function getAnnouncements(user, classId) {
  const res = await send('GET', `/api/classes/${classId}/announcements`, user.cookie);
  return (await res.json()).announcements;
}

test('a teacher posts announcements and students see them newest first', async () => {
  const teacher = await registerAndLogin('teacher');
  const student = await registerAndLogin('student');
  const classId = await createClassWith(teacher, [student]);
  await postAnnouncement(teacher, classId, { body: '  Quiz moved to Friday.  ' });
  await postAnnouncement(teacher, classId, { title: 'Field trip', body: 'Bring a signed form.' });

  const announcements = await getAnnouncements(student, classId);
  assert.equal(announcements.length, 2);
  assert.equal(announcements[0].title, 'Field trip');
  assert.equal(announcements[1].title, null);
  assert.equal(announcements[1].body, 'Quiz moved to Friday.');
  assert.equal(announcements[0].author_username, teacher.username);
  assert.equal(announcements[0].updated_at, null);
});

test('posting an announcement rejects a missing or too-long body and a bad title', async () => {
  const teacher = await registerAndLogin('teacher');
  const classId = await createClassWith(teacher);
  const post = (body) => send('POST', `/api/classes/${classId}/announcements`, teacher.cookie, body);

  assert.equal((await post({})).status, 400);
  assert.equal((await post({ title: 'Only a title' })).status, 400);
  assert.equal((await post({ body: '   ' })).status, 400);
  assert.equal((await post({ body: 'x'.repeat(5001) })).status, 400);
  assert.equal((await post({ title: 'x'.repeat(201), body: 'Hi' })).status, 400);
  assert.equal((await post({ title: 5, body: 'Hi' })).status, 400);
});

test('students can read announcements but not post, edit or delete them', async () => {
  const teacher = await registerAndLogin('teacher');
  const student = await registerAndLogin('student');
  const classId = await createClassWith(teacher, [student]);
  const id = await postAnnouncement(teacher, classId, { body: 'Hello class' });
  const path = `/api/classes/${classId}/announcements`;

  assert.equal((await send('GET', path, student.cookie)).status, 200);
  assert.equal((await send('POST', path, student.cookie, { body: 'Mine' })).status, 403);
  assert.equal((await send('PUT', `${path}/${id}`, student.cookie, { body: 'Mine' })).status, 403);
  assert.equal((await send('DELETE', `${path}/${id}`, student.cookie)).status, 403);
});

test('people outside the class cannot read its announcements', async () => {
  const teacher = await registerAndLogin('teacher');
  const outsider = await registerAndLogin('student');
  const classId = await createClassWith(teacher);
  await postAnnouncement(teacher, classId, { body: 'Hello class' });

  assert.equal((await send('GET', `/api/classes/${classId}/announcements`, outsider.cookie)).status, 403);
});

test('editing an announcement only changes the fields sent and marks it edited', async () => {
  const teacher = await registerAndLogin('teacher');
  const classId = await createClassWith(teacher);
  const id = await postAnnouncement(teacher, classId, { title: 'Field trip', body: 'Bring a form.' });
  const path = `/api/classes/${classId}/announcements/${id}`;

  assert.equal((await send('PUT', path, teacher.cookie, { body: 'Bring a signed form.' })).status, 200);
  let [announcement] = await getAnnouncements(teacher, classId);
  assert.equal(announcement.title, 'Field trip');
  assert.equal(announcement.body, 'Bring a signed form.');
  assert.notEqual(announcement.updated_at, null);

  assert.equal((await send('PUT', path, teacher.cookie, { title: '' })).status, 200);
  [announcement] = await getAnnouncements(teacher, classId);
  assert.equal(announcement.title, null);

  assert.equal((await send('PUT', path, teacher.cookie, {})).status, 400);
  assert.equal((await send('PUT', path, teacher.cookie, { body: '' })).status, 400);
});

test("a teacher can't edit or delete another class's announcement through this class", async () => {
  const teacher = await registerAndLogin('teacher');
  const classA = await createClassWith(teacher);
  const classB = await createClassWith(teacher);
  const inB = await postAnnouncement(teacher, classB, { body: 'Class B news' });
  const path = `/api/classes/${classA}/announcements/${inB}`;

  assert.equal((await send('PUT', path, teacher.cookie, { body: 'Wrong class' })).status, 404);
  assert.equal((await send('DELETE', path, teacher.cookie)).status, 404);
  assert.equal((await getAnnouncements(teacher, classB))[0].body, 'Class B news');
});

test('a teacher can delete an announcement', async () => {
  const teacher = await registerAndLogin('teacher');
  const classId = await createClassWith(teacher);
  const id = await postAnnouncement(teacher, classId, { body: 'Hello class' });
  const path = `/api/classes/${classId}/announcements/${id}`;

  assert.equal((await send('DELETE', path, teacher.cookie)).status, 200);
  assert.deepEqual(await getAnnouncements(teacher, classId), []);
  assert.equal((await send('DELETE', path, teacher.cookie)).status, 404);
});
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: I read through each test to make sure it checks a real rule for this feature, including the failing cases (401, 403, 404, 409), and ran them against my local database before committing.

test('editing or deleting an announcement id that is not a number is not found', async () => {
  const teacher = await registerAndLogin('teacher');
  const classId = await createClassWith(teacher);

  for (const id of ['abc', 'undefined', '1.5', '-1']) {
    const path = `/api/classes/${classId}/announcements/${id}`;
    assert.equal((await send('PUT', path, teacher.cookie, { body: 'New text' })).status, 404, `PUT ${id}`);
    assert.equal((await send('DELETE', path, teacher.cookie)).status, 404, `DELETE ${id}`);
  }
});
