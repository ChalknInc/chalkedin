const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const { setTokenCookie, clearTokenCookie } = require('../token');

const router = express.Router();

const SALT_ROUNDS = 10;
const DUPLICATE_ENTRY = 'ER_DUP_ENTRY';
const ROLES = ['student', 'teacher'];
// [GenAI Use] Prompt: "Run checks with signup/login then feature."
// [GenAI Use] LLM Response Start
// Letters, numbers, underscores, dots and hyphens only, like "alex_kim" or "alex.kim". No spaces or other symbols.
const USERNAME_PATTERN = /^[A-Za-z0-9_.-]+$/;
// At least 8 characters with at least one capital letter, one number and one special character. No spaces.
const PASSWORD_PATTERN = /^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9\s])\S{8,}$/;

// Pulls the credential fields out of a request body and trims the username.
function readCredentials(body) {
  const { username, password, role, security_answer: securityAnswer } = body ?? {};
  return {
    username: typeof username === 'string' ? username.trim() : username,
    password,
    role,
    securityAnswer,
  };
}

// Returns an error message if the password is too weak, otherwise null.
function checkPassword(password) {
  if (!PASSWORD_PATTERN.test(password)) {
    return 'Password must be at least 8 characters with a capital letter, a number and a special character, and no spaces';
  }
  return null;
}

// Returns an error message if the signup fields are invalid, otherwise null.
function validateCredentials(username, password, role, securityAnswer) {
  if (typeof username !== 'string' || typeof password !== 'string') {
    return 'Username and password are required';
  }
  if (username.length < 3 || username.length > 30) {
    return 'Username must be 3-30 characters';
  }
  if (!USERNAME_PATTERN.test(username)) {
    return 'Username can only use letters, numbers, underscores, dots and hyphens';
  }
  const passwordError = checkPassword(password);
  if (passwordError) {
    return passwordError;
  }
  if (role !== undefined && !ROLES.includes(role)) {
    return 'Role must be "student" or "teacher"';
  }
  return checkSecurityAnswer(securityAnswer);
}

// Creates an account and logs the user in. Teachers start inactive until they use a teacher code.
router.post('/register', async (req, res) => {
  const { username, password, role, securityAnswer } = readCredentials(req.body);

  const validationError = validateCredentials(username, password, role, securityAnswer);
  if (validationError) {
    return res.status(400).json({ error: validationError });
  }

  try {
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const securityAnswerHash = await bcrypt.hash(normalizeAnswer(securityAnswer), SALT_ROUNDS);
    const [result] = await pool.execute(
      'insert into users (username, password_hash, security_answer_hash, role) values (?, ?, ?, ?)',
      [username, passwordHash, securityAnswerHash, role ?? 'student']
    );
    const [rows] = await pool.execute(
      'select id, username, role, teacher_active, created_at from users where id = ?',
      [result.insertId]
    );
    const user = { ...rows[0], teacher_active: Boolean(rows[0].teacher_active) };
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
      'select id, username, password_hash, role, teacher_active from users where username = ?',
      [username]
    );
    const user = rows[0];
    const passwordMatches = user && (await bcrypt.compare(password, user.password_hash));

    if (!passwordMatches) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }
    setTokenCookie(res, user);
    res.json({ user: { id: user.id, username: user.username, role: user.role, teacher_active: Boolean(user.teacher_active) } });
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
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: I checked that passwords are only stored as bcrypt hashes and that the login cookie is httpOnly so page scripts can't read it. Wrong usernames and wrong passwords give the same error so nobody can tell which accounts exist. The automated tests cover signing up, logging in, logging out and the 401s.

// [GenAI Use] Prompt: "I need to implement the reset password part on the backend. It will be done by doing a security question: "Who is your childhood favorite superhero?" That will be the question and if answered correctly then the person can reset the password. We need to be able to input that in the very beginning of account creation ... Also no capital case matching and it should be 1 per user, and we need to add the input to the SQL table to hold for storage."
// [GenAI Use] LLM Response Start
// Every account answers this question at sign up, and the answer is used to reset a forgotten password.
const SECURITY_QUESTION = 'Who is your childhood favorite superhero?';
const MAX_SECURITY_ANSWER_LENGTH = 100;

// Returns an error message if the security answer is missing or too long, otherwise null.
function checkSecurityAnswer(answer) {
  if (typeof answer !== 'string' || !answer.trim()) {
    return `An answer to "${SECURITY_QUESTION}" is required`;
  }
  if (answer.trim().length > MAX_SECURITY_ANSWER_LENGTH) {
    return `The security answer must be at most ${MAX_SECURITY_ANSWER_LENGTH} characters`;
  }
  return null;
}

// Trims and lowercases a security answer, so " Spider-Man" and "spider-man" match.
function normalizeAnswer(answer) {
  return answer.trim().toLowerCase();
}

// Returns the security question, so the sign up and forgot password pages can show it.
router.get('/security-question', (req, res) => {
  res.json({ question: SECURITY_QUESTION });
});

// Resets a forgotten password when the security answer is right. Capitals in the answer don't matter.
// A wrong answer and a username that doesn't exist get the same error, so people can't check which
// accounts exist. Doesn't log the user in; they log in with the new password afterwards.
router.post('/reset-password', async (req, res) => {
  const { username, securityAnswer } = readCredentials(req.body);
  const newPassword = req.body?.new_password;

  if (typeof username !== 'string' || typeof securityAnswer !== 'string' || typeof newPassword !== 'string') {
    return res.status(400).json({ error: 'Username, security answer and new password are required' });
  }
  const passwordError = checkPassword(newPassword);
  if (passwordError) {
    return res.status(400).json({ error: passwordError });
  }

  try {
    const [rows] = await pool.execute('select id, security_answer_hash from users where username = ?', [username]);
    const user = rows[0];
    const answerMatches = Boolean(user?.security_answer_hash)
      && (await bcrypt.compare(normalizeAnswer(securityAnswer), user.security_answer_hash));

    if (!answerMatches) {
      return res.status(401).json({ error: 'Username or security answer is incorrect' });
    }
    const passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);
    await pool.execute('update users set password_hash = ? where id = ?', [passwordHash, user.id]);
    res.json({ reset: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Could not reset password' });
  }
});

// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: I decided on the security question approach and its rules: one answer per account set at sign up, capitals ignored, and existing accounts set to spider-man. I checked that a wrong answer and an unknown username give the same error, and that the new password has to follow the password rules. Sign up in the block above also requires the answer now. Tests are covered well.

// [GenAI Use] Prompt: "Check profiles do not return password data, and the listed fields for the profile can be edited only. Test profile edit permission edge cases."
// [GenAI Use] LLM Response Start
// The columns a profile shows. Never includes password_hash.
const PROFILE_COLUMNS = 'id, username, role, display_name, bio, pronouns, grade, school, created_at';

// The profile fields a user can edit, with their maximum lengths.
const EDITABLE_PROFILE_FIELDS = { display_name: 100, bio: 1000, pronouns: 30, grade: 30, school: 100 };

// Gets the logged-in user's profile.
async function getProfile(req, res) {
  try {
    const [rows] = await pool.execute(`select ${PROFILE_COLUMNS} from users where id = ?`, [req.user.id]);
    res.json({ profile: rows[0] });
  } catch {
    res.status(500).json({ error: 'Could not get profile' });
  }
}
router.get('/profile', requireAuth, getProfile);

// Saves the profile fields sent in the body and leaves the others unchanged.
// Sending "" or null clears a field. Fields that aren't editable, like role, are ignored.
async function updateProfile(req, res) {
  const fields = Object.keys(EDITABLE_PROFILE_FIELDS).filter((field) => req.body?.[field] !== undefined);
  if (fields.length === 0) {
    return res.status(400).json({ error: `Send at least one of: ${Object.keys(EDITABLE_PROFILE_FIELDS).join(', ')}` });
  }

  const values = [];
  for (const field of fields) {
    const value = req.body[field];
    if (value !== null && typeof value !== 'string') {
      return res.status(400).json({ error: `${field} must be text` });
    }
    const trimmed = value?.trim() || null;
    if (trimmed && trimmed.length > EDITABLE_PROFILE_FIELDS[field]) {
      return res.status(400).json({ error: `${field} must be at most ${EDITABLE_PROFILE_FIELDS[field]} characters` });
    }
    values.push(trimmed);
  }

  try {
    // Column names come from EDITABLE_PROFILE_FIELDS, never from the request, so this is safe to build.
    const assignments = fields.map((field) => `${field} = ?`).join(', ');
    await pool.execute(`update users set ${assignments} where id = ?`, [...values, req.user.id]);
    res.json({ updated: true });
  } catch {
    res.status(500).json({ error: 'Could not update profile' });
  }
}
router.put('/profile', requireAuth, updateProfile);

// Gets another user's profile. Only allowed if it's your own, or you share a class
// with them (as its teacher or a student). Otherwise it looks the same as a user that
// doesn't exist, so people can't check which accounts exist.
async function getUserProfile(req, res) {
  try {
    const [rows] = await pool.execute(
      `select ${PROFILE_COLUMNS}
         from users u
        where u.id = ?
          and (u.id = ? or exists (
                select 1 from classes c
                 where (c.teacher_id = u.id
                        or exists (select 1 from enrollments e where e.class_id = c.id and e.student_id = u.id))
                   and (c.teacher_id = ?
                        or exists (select 1 from enrollments e where e.class_id = c.id and e.student_id = ?))))`,
      [req.params.userId, req.user.id, req.user.id, req.user.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Profile not found' });
    }
    res.json({ profile: rows[0] });
  } catch {
    res.status(500).json({ error: 'Could not get profile' });
  }
}
router.get('/profile/:userId', requireAuth, getUserProfile);
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: I checked that a profile never returns the password hash, that only the listed fields can be edited (sending role is ignored), and that a user can only view someone's profile if they share a class with them. Otherwise it returns 404, the same as an account that doesn't exist. The tests in profile.test.js cover each case.

module.exports = router;
