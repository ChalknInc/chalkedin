const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { useTestApp, pool, cookieFrom } = require('./helpers');

const { send, registerAndLogin } = useTestApp();

// Creates a one-time teacher code, like the teacher-code script does.
async function createCode() {
  const code = crypto.randomBytes(4).toString('hex').toUpperCase();
  await pool.execute('insert into teacher_codes (code) values (?)', [code]);
  return code;
}

// [GenAI Use] Prompt: "Write tests based on my previous testing guidelines. Test boundary cases on both sides for this function, like a fresh code versus a used one, and edge cases like a null or blank key. Here is the function name: activateTeacher."
// [GenAI Use] LLM Response Start
test('an inactive teacher can do nothing until they use a code', async () => {
  const teacher = await registerAndLogin('teacher', { activate: false });
  const code = await createCode();

  assert.equal((await send('POST', '/api/classes', teacher.cookie, { name: `Class ${code}` })).status, 403);
  assert.equal((await send('POST', '/api/teachers/codes', teacher.cookie)).status, 403);

  const res = await send('POST', '/api/teachers/activate', teacher.cookie, { key: ` ${code.toLowerCase()} ` });
  assert.equal(res.status, 200);
  const { user } = await res.json();
  assert.equal(user.role, 'teacher');
  assert.equal(user.teacher_active, true);
  const created = await send('POST', '/api/classes', cookieFrom(res), { name: `Class ${code}` });
  assert.equal(created.status, 201);
});

test('activation fails with no key, an unknown or used code, for students, or when already active', async () => {
  const [first, second] = [await registerAndLogin('teacher', { activate: false }), await registerAndLogin('teacher', { activate: false })];
  const active = await registerAndLogin('teacher');
  const student = await registerAndLogin('student');
  const code = await createCode();
  const activate = (user, body) => send('POST', '/api/teachers/activate', user?.cookie, body);

  assert.equal((await activate(first, {})).status, 400);
  assert.equal((await activate(first, { key: 'NOPE0000' })).status, 404);
  assert.equal((await activate(student, { key: code })).status, 403);
  assert.equal((await activate(active, { key: code })).status, 409);
  assert.equal((await activate(null, { key: code })).status, 401);
  assert.equal((await activate(first, { key: code })).status, 200);
  assert.equal((await activate(second, { key: code })).status, 404);
});
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: Tests needed more prompting to cover both sides of each rule without testing too much. Some checks were too weak (false negatives: a used code could pass unnoticed), so each failure case now has its own expected status code.
