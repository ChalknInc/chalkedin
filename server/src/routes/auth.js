const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const { setTokenCookie, clearTokenCookie } = require('../token');

const router = express.Router();

const SALT_ROUNDS = 10;
const DUPLICATE_ENTRY = 'ER_DUP_ENTRY';
const ROLES = ['student', 'teacher'];

// Pulls the credential fields out of a request body and trims the username.
function readCredentials(body) {
  const { username, password, role } = body ?? {};
  return {
    username: typeof username === 'string' ? username.trim() : username,
    password,
    role,
  };
}

// Returns an error message if the signup fields are invalid, otherwise null.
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

// Creates an account and logs the user in.
router.post('/register', async (req, res) => {
  const { username, password, role } = readCredentials(req.body);

  const validationError = validateCredentials(username, password, role);
  if (validationError) {
    return res.status(400).json({ error: validationError });
  }

  try {
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const [result] = await pool.execute(
      'insert into users (username, password_hash, role) values (?, ?, ?)',
      [username, passwordHash, role ?? 'student']
    );
    const [rows] = await pool.execute(
      'select id, username, role, created_at from users where id = ?',
      [result.insertId]
    );
    const user = rows[0];
    setTokenCookie(res, user);
    res.status(201).json({ user });
  } catch (error) {
    if (error.code === DUPLICATE_ENTRY) {
      return res.status(409).json({ error: 'Username is already taken' });
    }
    console.error(error);
    res.status(500).json({ error: 'Could not create account' });
  }
});

// Logs a user in and sets the login cookie.
router.post('/login', async (req, res) => {
  const { username, password } = readCredentials(req.body);

  if (typeof username !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'Username and password are required' });
  }

  try {
    const [rows] = await pool.execute(
      'select id, username, password_hash, role from users where username = ?',
      [username]
    );
    const user = rows[0];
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

// Returns the user stored in the login cookie.
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

// Clears the login cookie.
router.post('/logout', (req, res) => {
  clearTokenCookie(res);
  res.json({ message: 'Logged out' });
});

// Gets the logged-in user's profile.
async function getProfile(req, res) {
  try {
    const [rows] = await pool.execute(
      'select id, username, role, display_name, bio, created_at from users where id = ?',
      [req.user.id]
    );
    res.json({ profile: rows[0] });
  } catch {
    res.status(500).json({ error: 'Could not get profile' });
  }
}
router.get('/profile', requireAuth, getProfile);

// Saves the logged-in user's display name and bio.
async function updateProfile(req, res) {
  try {
    const { display_name: displayName = null, bio = null } = req.body;
    await pool.execute('update users set display_name = ?, bio = ? where id = ?', [displayName, bio, req.user.id]);
    res.json({ updated: true });
  } catch {
    res.status(500).json({ error: 'Could not update profile' });
  }
}
router.put('/profile', requireAuth, updateProfile);

module.exports = router;
