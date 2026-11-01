const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const { setTokenCookie, clearTokenCookie } = require('../token');

const router = express.Router();

const SALT_ROUNDS = 10;
const UNIQUE_VIOLATION = '23505';
const ROLES = ['student', 'teacher'];

function readCredentials(body) {
  const { username, password, role } = body ?? {};
  return {
    username: typeof username === 'string' ? username.trim() : username,
    password,
    role,
  };
}

function validateCredentials(username, password, role) {
  if (typeof username !== 'string' || typeof password !== 'string') {
    return 'Username and password are required';
  }
  if (username.length < 3 || username.length > 30) {
    return 'Username must be 3-30 characters';
  }
  if (password.length < 8) {
    return 'Password must be at least 8 characters';
  }
  if (role !== undefined && !ROLES.includes(role)) {
    return 'Role must be "student" or "teacher"';
  }
  return null;
}

router.post('/register', async (req, res) => {
  const { username, password, role } = readCredentials(req.body);

  const validationError = validateCredentials(username, password, role);
  if (validationError) {
    return res.status(400).json({ error: validationError });
  }

  try {
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const result = await pool.query(
      role === undefined
        ? 'insert into users (username, password_hash) values ($1, $2) returning id, username, role, created_at'
        : 'insert into users (username, password_hash, role) values ($1, $2, $3) returning id, username, role, created_at',
      role === undefined ? [username, passwordHash] : [username, passwordHash, role]
    );
    const user = result.rows[0];
    setTokenCookie(res, user);
    res.status(201).json({ user });
  } catch (error) {
    if (error.code === UNIQUE_VIOLATION) {
      return res.status(409).json({ error: 'Username is already taken' });
    }
    console.error(error);
    res.status(500).json({ error: 'Could not create account' });
  }
});

router.post('/login', async (req, res) => {
  const { username, password } = readCredentials(req.body);

  if (typeof username !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'Username and password are required' });
  }

  try {
    const result = await pool.query(
      'select id, username, password_hash, role from users where username = $1',
      [username]
    );
    const user = result.rows[0];
    const passwordMatches = user && (await bcrypt.compare(password, user.password_hash));

    if (!passwordMatches) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }
    setTokenCookie(res, user);
    res.json({ user: { id: user.id, username: user.username, role: user.role } });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Could not log in' });
  }
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

router.post('/logout', (req, res) => {
  clearTokenCookie(res);
  res.json({ message: 'Logged out' });
});

module.exports = router;
