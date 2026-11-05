const express = require('express');
const crypto = require('crypto');
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');

const router = express.Router();

const DUPLICATE_ENTRY = 'ER_DUP_ENTRY';
const MAX_JOIN_CODE_ATTEMPTS = 5;

function generateJoinCode() {
  // 8 uppercase hex characters, e.g. "A1B2C3D4"
  return crypto.randomBytes(4).toString('hex').toUpperCase();
}

router.post('/', requireAuth, requireRole('teacher'), async (req, res) => {
  const name = req.body.name?.trim();
  if (typeof name !== 'string' || name.length < 1 || name.length > 100) {
    return res.status(400).json({ error: 'Class name is required (max 100 characters)' });
  }

  for (let attempt = 0; attempt < MAX_JOIN_CODE_ATTEMPTS; attempt++) {
    const joinCode = generateJoinCode();
    try {
      const [result] = await pool.execute(
        'insert into classes (name, teacher_id, join_code) values (?, ?, ?)',
        [name, req.user.id, joinCode]
      );
      const [rows] = await pool.execute(
        'select id, name, join_code, created_at from classes where id = ?',
        [result.insertId]
      );
      return res.status(201).json({ class: rows[0] });
    } catch (error) {
      if (error.code === DUPLICATE_ENTRY) {
        continue; // join_code collision, try another
      }
      console.error(error);
      return res.status(500).json({ error: 'Could not create class' });
    }
  }
  res.status(500).json({ error: 'Could not create class, please try again' });
});

router.get('/', requireAuth, async (req, res) => {
  try {
    const [rows] = await pool.execute(
      'select id, name, join_code, created_at from classes where teacher_id = ? order by created_at desc, id desc',
      [req.user.id]
    );
    res.json({ classes: rows });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Could not load classes' });
  }
});

module.exports = router;
