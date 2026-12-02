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

test('a user becomes a teacher with a code and can then create a class', async () => {
  const user = await registerAndLogin('student');
  const code = await createCode();

  const res = await send('POST', '/api/teachers/activate', user.cookie, { key: ` ${code.toLowerCase()} ` });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).user.role, 'teacher');
  const created = await send('POST', '/api/classes', cookieFrom(res), { name: `Class ${code}` });
  assert.equal(created.status, 201);
});

test('activation fails with no key, an unknown or used code, or as a teacher', async () => {
  const [first, second] = [await registerAndLogin('student'), await registerAndLogin('student')];
  const teacher = await registerAndLogin('teacher');
  const code = await createCode();
  const activate = (user, body) => send('POST', '/api/teachers/activate', user?.cookie, body);

  assert.equal((await activate(first, {})).status, 400);
  assert.equal((await activate(first, { key: 'NOPE0000' })).status, 404);
  assert.equal((await activate(teacher, { key: code })).status, 409);
  assert.equal((await activate(null, { key: code })).status, 401);
  assert.equal((await activate(first, { key: code })).status, 200);
  assert.equal((await activate(second, { key: code })).status, 404);
});
