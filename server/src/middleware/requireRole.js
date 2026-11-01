// Use after requireAuth. Rejects the request unless req.user.role matches.
function requireRole(role) {
  return (req, res, next) => {
    if (req.user?.role !== role) {
      return res.status(403).json({ error: `Only a ${role} can do this` });
    }
    next();
  };
}

module.exports = requireRole;
