const jwt = require('jsonwebtoken');

const TOKEN_COOKIE = 'token';
const TOKEN_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

function signToken(user) {
  return jwt.sign({ id: user.id, username: user.username }, process.env.JWT_SECRET, {
    expiresIn: TOKEN_LIFETIME_MS / 1000,
  });
}

function verifyToken(token) {
  return jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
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
