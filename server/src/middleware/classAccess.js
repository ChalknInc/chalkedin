const pool = require('../db');

// Lets the request continue only if the user teaches or is enrolled in the class.
async function requireClassMember(req, res, next) {
  try {
    const [rows] = await pool.execute(
      `select if(c.teacher_id = ?, 'teacher', 'student') as class_role
         from classes c
        where c.id = ?
          and (c.teacher_id = ?
               or exists (select 1 from enrollments e where e.class_id = c.id and e.student_id = ?))`,
      [req.user.id, req.params.classId, req.user.id, req.user.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Class not found' });
    }
    req.classRole = rows[0].class_role;
    next();
  } catch {
    res.status(500).json({ error: 'Could not check class access' });
  }
}

// Lets the request continue only if the user has this role in the class.
function requireClassRole(role) {
  return (req, res, next) => {
    if (req.classRole !== role) {
      return res.status(403).json({ error: `Only a ${role} of this class can do this` });
    }
    next();
  };
}

module.exports = { requireClassMember, requireClassRole };
