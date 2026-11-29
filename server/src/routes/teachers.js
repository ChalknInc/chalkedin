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
  try {
    const [result] = await pool.execute(
      'update teacher_codes set used_by = ?, used_at = current_timestamp where code = ? and used_by is null',
      [req.user.id, key.trim().toUpperCase()]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'That code is invalid or already used' });
    }
    await pool.execute("update users set role = 'teacher' where id = ?", [req.user.id]);
    const user = { ...req.user, role: 'teacher' };
    setTokenCookie(res, user);
    res.json({ user });
  } catch {
    res.status(500).json({ error: 'Could not activate teacher' });
  }
}
router.post('/activate', requireAuth, activateTeacher);

module.exports = router;
