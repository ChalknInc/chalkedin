const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');

const TOKEN_COOKIE = 'token';
const TOKEN_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;
const SECRET_FILE = path.join(__dirname, '..', '.jwt-secret');

// Use JWT_SECRET from .env if set. Otherwise generate a secret on first run
// and save it to server/.jwt-secret so logins survive server restarts.
function loadSecret() {
  if (process.env.JWT_SECRET) {
    return process.env.JWT_SECRET;
  }
  if (fs.existsSync(SECRET_FILE)) {
    const saved = fs.readFileSync(SECRET_FILE, 'utf8').trim();
    if (saved) {
      return saved;
    }
  }
  const secret = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_FILE, secret);
  return secret;
}

const JWT_SECRET = loadSecret();

function signToken(user) {
  return jwt.sign({ id: user.id, username: user.username, role: user.role, teacher_active: Boolean(user.teacher_active) }, JWT_SECRET, {
    expiresIn: TOKEN_LIFETIME_MS / 1000,
  });
}

function verifyToken(token) {
  return jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
}

function setTokenCookie(res, user) {
  res.cookie(TOKEN_COOKIE, signToken(user), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: TOKEN_LIFETIME_MS,
  });
}

function clearTokenCookie(res) {
  res.clearCookie(TOKEN_COOKIE, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
  });
}

module.exports = { TOKEN_COOKIE, verifyToken, setTokenCookie, clearTokenCookie };
