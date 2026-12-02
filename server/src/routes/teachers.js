const express = require('express');
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const { setTokenCookie } = require('../token');

const router = express.Router();

// POST route that makes the user a teacher with a one-time code
async function activateTeacher(req, res) {
  const key = req.body?.key;
  if (typeof key !== 'string' || !key.trim()) {
    return res.status(400).json({ error: 'key is required' });
  }
  if (req.user.role === 'teacher') {
    return res.status(409).json({ error: 'You are already a teacher' });
  }
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [result] = await conn.execute(
      'update teacher_codes set used_by = ?, used_at = current_timestamp where code = ? and used_by is null and created_at > now() - interval 48 hour',
      [req.user.id, key.trim().toUpperCase()]
    );
    if (result.affectedRows === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'That code is invalid, used or expired' });
    }
    await conn.execute("update users set role = 'teacher' where id = ?", [req.user.id]);
    await conn.commit();
    const user = { ...req.user, role: 'teacher' };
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

module.exports = router;
