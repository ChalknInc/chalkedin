const pool = require('../db');

// [GenAI Use] Prompt: "We need to guard our routes with class restrictions. Routes like the class's student list shouldn't be public: only the class teacher should see it, and a class's pages should only be open to its teacher and enrolled students. Let's use middleware to implement this in a way that makes it easy to guard the other routes. Just do something simple like checking the user's role in the class in the db."
// [GenAI Use] LLM Response Start
// Lets the request continue only if the user teaches or is enrolled in the class.
async function requireClassMember(req, res, next) {
  try {
    const [rows] = await pool.execute(
      `select c.teacher_id = ? as is_teacher,
              exists (select 1 from enrollments e
                       where e.class_id = c.id and e.student_id = ?) as is_student
         from classes c
        where c.id = ?`,
      [req.user.id, req.user.id, req.params.classId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Class not found' });
    }
    const { is_teacher: isTeacher, is_student: isStudent } = rows[0];
    if (!isTeacher && !isStudent) {
      return res.status(403).json({
        error: req.user.role === 'teacher'
          ? 'You are not the instructor of this class'
          : 'You are not enrolled in this class',
      });
    }

    req.classRole = isTeacher ? 'teacher' : 'student';
    next();
  } catch {
    res.status(500).json({ error: 'Could not check class access' });
  }
}
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: I chose middleware so one check is shared by every class route, instead of repeating it in each route where one could be forgotten. I checked that a non-member gets 403 and a missing class gets 404. I utilised my frontend API testing page to ensure that the behaviour is as I intended. I checked the code to make sure it's a simple and readable implementation I agree with.

// Lets the request continue only if the user has this role in the class.
function requireClassRole(role) {
  return (req, res, next) => {
    if (req.classRole !== role) {
      return res.status(403).json({ error: `Only a ${role} of this class can do this` });
    }
    next();
  };
}

// Checks the assignment is in this class and keeps it on req.assignment
async function requireClassAssignment(req, res, next) {
  try {
    const [rows] = await pool.execute(
      'select * from assignments where id = ? and class_id = ?',
      [req.params.assignmentId, req.params.classId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Assignment not found' });
    }
    req.assignment = rows[0];
    next();
  } catch {
    res.status(500).json({ error: 'Could not check assignment' });
  }
}

module.exports = { requireClassMember, requireClassRole, requireClassAssignment };
