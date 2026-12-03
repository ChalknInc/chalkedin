const express = require('express');
const crypto = require('crypto');
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');
const { setTokenCookie } = require('../token');

const router = express.Router();

// POST route that activates a teacher account with a one-time code
async function activateTeacher(req, res) {
  const key = req.body?.key;
  if (typeof key !== 'string' || !key.trim()) {
    return res.status(400).json({ error: 'key is required' });
  }
  if (req.user.role !== 'teacher') {
    return res.status(403).json({ error: 'Only teacher accounts can be activated' });
  }
  if (req.user.teacher_active) {
    return res.status(409).json({ error: 'Your teacher account is already active' });
  }
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [result] = await conn.execute(
      'update teacher_codes set used_by = ?, used_at = current_timestamp where code = ? and used_by is null and created_at > now() - interval 24 hour',
      [req.user.id, key.trim().toUpperCase()]
    );
    if (result.affectedRows === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'That code is invalid, used or expired' });
    }
    await conn.execute('update users set teacher_active = true where id = ?', [req.user.id]);
    await conn.commit();
    const user = { ...req.user, teacher_active: true };
    setTokenCookie(res, user);
    res.json({ user });
  } catch {
    await conn.rollback();
    res.status(500).json({ error: 'Could not activate teacher' });
  } finally {
    conn.release();
  }
}
router.post('/activate', requireAuth, activateTeacher);

// POST route that lets an active teacher create a one-time code for another teacher
async function createCode(req, res) {
  const code = crypto.randomBytes(4).toString('hex').toUpperCase();
  try {
    await pool.execute('insert into teacher_codes (code) values (?)', [code]);
    res.status(201).json({ code });
  } catch {
    res.status(500).json({ error: 'Could not create code' });
  }
}
router.post('/codes', requireAuth, requireRole('teacher'), createCode);

module.exports = router;
