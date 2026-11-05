const express = require('express');
const crypto = require('crypto');
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');

const router = express.Router();


// Returns an 8-character join code, e.g. "A1B2C3D4".
function generateJoinCode() {
  return crypto.randomBytes(4).toString('hex').toUpperCase();
}

// Creates a class. Teachers only.
async function createClass(req, res) {
  const name = req.body?.name;
  if (typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ error: 'Class name is required' });
  }

  try {
    const joinCode = generateJoinCode();
    const [result] = await pool.execute(
      'insert into classes (name, teacher_id, join_code) values (?, ?, ?)',
      [name.trim(), req.user.id, joinCode]
    );
    res.status(201).json({ class: { id: result.insertId, name: name.trim(), join_code: joinCode } });
  } catch {
    res.status(500).json({ error: 'Could not create class' });
  }
}
router.post('/', requireAuth, requireRole('teacher'), createClass);

// Gets the classes the user teaches.
async function getTaughtClasses(req, res) {
  try {
    const [rows] = await pool.execute(
      'select * from classes where teacher_id = ? order by created_at desc, id desc',
      [req.user.id]
    );
    res.json({ classes: rows });
  } catch {
    res.status(500).json({ error: 'Could not get classes' });
  }
}
router.get('/', requireAuth, getTaughtClasses);

module.exports = router;
