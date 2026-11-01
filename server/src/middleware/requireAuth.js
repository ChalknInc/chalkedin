const { TOKEN_COOKIE, verifyToken } = require('../token');

function requireAuth(req, res, next) {
  const token = req.cookies[TOKEN_COOKIE];
  if (!token) {
    return res.status(401).json({ error: 'Not logged in' });
  }

  try {
    const { id, username, role } = verifyToken(token);
    req.user = { id, username, role };
    next();
  } catch {
    res.status(401).json({ error: 'Not logged in' });
  }
}

module.exports = requireAuth;
