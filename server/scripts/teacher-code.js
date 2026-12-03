require('dotenv').config({ quiet: true });
const crypto = require('crypto');
const pool = require('../src/db');

// Script that creates a one-time teacher code and prints it
async function createTeacherCode() {
  const code = crypto.randomBytes(4).toString('hex').toUpperCase();
  await pool.execute('insert into teacher_codes (code) values (?)', [code]);
  console.log(code);
  await pool.end();
}
createTeacherCode();
