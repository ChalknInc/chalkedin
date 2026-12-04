// [GenAI Use] Prompt: "Set up playwright for the teacher onboarding test: testing a user to sign up as a teacher, check to see if code box is there, try a bad teacher code, enter a real generated code, create a class as a teacher, and see the join code of the class."
// [GenAI Use] LLM Response Start
// Database helpers for the end-to-end tests: set up data the browser can't create on its
// own (like a teacher code) and delete what a test made afterwards.
const crypto = require('crypto');
const path = require('path');

process.loadEnvFile(path.join(__dirname, '..', 'server', '.env'));
// Its own pool, not the server's shared one: Playwright runs every e2e file in the same
// process, so another file closing the shared pool in its cleanup would close this one too.
const mysql = require(require.resolve('mysql2/promise', { paths: [path.join(__dirname, '..', 'server')] }));
const pool = mysql.createPool({ uri: process.env.DATABASE_URL });

// Adds a new one-time teacher code and returns it.
async function createTeacherCode() {
  const code = crypto.randomBytes(4).toString('hex').toUpperCase();
  await pool.execute('insert into teacher_codes (code) values (?)', [code]);
  return code;
}

// Deletes a test teacher, the classes they made and the teacher code they used.
async function deleteTeacher(username, code) {
  const [[user]] = await pool.execute('select id from users where username = ?', [username]);
  if (user) {
    await pool.execute('delete from classes where teacher_id = ?', [user.id]);
  }
  await pool.execute('delete from teacher_codes where code = ?', [code]);
  if (user) {
    await pool.execute('delete from users where id = ?', [user.id]);
  }
}

module.exports = { pool, createTeacherCode, deleteTeacher };
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: I checked that each run makes its own teacher code and deletes the test teacher, their classes and the code afterwards, and confirmed no test users were left in the database.
