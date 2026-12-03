// Use after requireAuth. Rejects the request unless req.user.role matches. Teachers must also be active.
function requireRole(role) {
  return (req, res, next) => {
    if (req.user?.role !== role) {
      return res.status(403).json({ error: `Only a ${role} can do this` });
    }
    if (role === 'teacher' && !req.user.teacher_active) {
      return res.status(403).json({ error: 'Activate your teacher account with a teacher code first' });
    }
    next();
  };
}

module.exports = requireRole;
