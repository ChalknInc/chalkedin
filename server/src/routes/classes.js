const express = require('express');
const crypto = require('crypto');
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');
const { requireClassMember, requireClassRole } = require('../middleware/classAccess');

const router = express.Router();

const members = [requireAuth, requireClassMember];
const teachers = [...members, requireClassRole('teacher')];
const students = [...members, requireClassRole('student')];
const ISO_DATE = /^\d{4}[-]\d{2}[-]\d{2}$/;
const ISO_DATETIME = /^\d{4}[-]\d{2}[-]\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

// Returns an 8-character join code, e.g. "A1B2C3D4".
function generateJoinCode() {
  return crypto.randomBytes(4).toString('hex').toUpperCase();
}

// Creates a class. Teachers only.
async function createClass(req, res) {
  const name = req.body?.name;
  if (typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ error: 'Class name is required' });
  }
  const trimmedName = name.trim();
  try{
    const [existing] = await pool.execute(
      'select id from classes where teacher_id = ? and name = ? limit 1',
      [req.user.id, trimmedName]
    );
    if (existing.length > 0) {
      return res.status(409).json({ error: 'You already have a class with that name' });
    }
    const joinCode = generateJoinCode();
    const [result] = await pool.execute(
      'insert into classes (name, teacher_id, join_code) values (?, ?, ?)',
      [trimmedName, req.user.id, joinCode]
    );
    res.status(201).json({ class: { id: result.insertId, name: trimmedName, join_code: joinCode } });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'You already have a class with that name' });
    }
    res.status(500).json({ error: 'Could not create class' });
  }
}
router.post('/', requireAuth, requireRole('teacher'), createClass);


async function requireClassMember(req, res, next) {
  try {
    const classId = req.params.classId;
    const [classes] = await pool.execute(
      'select id, teacher_id from classes where id = ?',
      [classId]
    );
    if (classes.length === 0) {
      return res.status(404).json({ error: 'Class not found' });
    }

    if (classes[0].teacher_id === req.user.id) {
      req.classRole = 'teacher';
      return next();
    }

    const [enrollments] = await pool.execute(
      'select 1 from enrollments where class_id = ? and student_id = ? limit 1',
      [classId, req.user.id]
    );
    if (enrollments.length > 0) {
      req.classRole = 'student';
      return next();
    }

    return res.status(403).json({
      error: req.user.role === 'teacher'
        ? 'You are not the instructor of this class'
        : 'You are not enrolled in this class',
    });
  } catch {
    res.status(500).json({ error: 'Could not check class access' });
  }
}
// Gets the classes the user teaches.
async function getTaughtClasses(req, res) {
  try {
    const [rows] = await pool.execute(
      'select * from classes where teacher_id = ? order by created_at desc, id desc',
      [req.user.id]
    );
    res.json({ classes: rows });
  } catch {
    res.status(500).json({ error: 'Could not get classes' });
  }
}
router.get('/', requireAuth, getTaughtClasses);

// Gets the classes the user is enrolled in.
async function getEnrolledClasses(req, res) {
  try {
    const [rows] = await pool.execute(
      `select c.id, c.name, c.teacher_id, c.created_at, e.enrolled_at,
              u.username as teacher_username, u.display_name as teacher_display_name
         from enrollments e
         join classes c on c.id = e.class_id
         join users u on u.id = c.teacher_id
        where e.student_id = ?
        order by e.enrolled_at desc, c.id desc`,
      [req.user.id]
    );
    res.json({ classes: rows });
  } catch {
    res.status(500).json({ error: 'Could not get classes' });
  }
}
router.get('/enrolled', requireAuth, getEnrolledClasses);

// Gets a class and its teacher, for the class page and its tabs.
async function getClass(req, res) {
  try {
    const [rows] = await pool.execute(
      `select c.id, c.name, c.teacher_id, c.created_at,
              u.username as teacher_username, u.display_name as teacher_display_name
         from classes c
         join users u on u.id = c.teacher_id
        where c.id = ?`,
      [req.params.classId]
    );
    res.json({ class: rows[0], my_role: req.classRole });
  } catch {
    res.status(500).json({ error: 'Could not get class' });
  }
}
router.get('/:classId', members, getClass);

// Adds a student to the class by username. Role restricted to class teacher.
async function addStudent(req, res) {
  try {
    const [result] = await pool.execute(
      `insert into enrollments (class_id, student_id)
       select ?, id from users where username = ? and role = 'student'`,
      [req.params.classId, req.body.username]
    );
    res.status(201).json({ added: result.affectedRows });
  } catch {
    res.status(500).json({ error: 'Could not add student' });
  }
}
router.post('/:classId/students', teachers, addStudent);

// Gets the class's students. Role restricted to class teacher.
async function getStudents(req, res) {
  try {
    const [rows] = await pool.execute(
      `select u.id, u.username, u.display_name, u.bio, u.created_at, e.enrolled_at
         from enrollments e
         join users u on u.id = e.student_id
        where e.class_id = ?
        order by u.username`,
      [req.params.classId]
    );
    res.json({ students: rows });
  } catch {
    res.status(500).json({ error: 'Could not get students' });
  }
}
router.get('/:classId/students', teachers, getStudents);

// Searches the class's students by username or display name. Role restricted to class teacher.
async function searchStudents(req, res) {
  try {
    const pattern = `%${req.query.q}%`;
    const [rows] = await pool.execute(
      `select u.id, u.username, u.display_name, u.bio, u.created_at, e.enrolled_at
         from enrollments e
         join users u on u.id = e.student_id
        where e.class_id = ? and (u.username like ? or u.display_name like ?)
        order by u.username`,
      [req.params.classId, pattern, pattern]
    );
    res.json({ students: rows });
  } catch {
    res.status(500).json({ error: 'Could not search students' });
  }
}
router.get('/:classId/students/search', teachers, searchStudents);

// Checks if the due_date is valid
function parseDueDate(value) {
  if (value == null || value === '') return { date: null };

  const isDateOnly = typeof value === 'string' && ISO_DATE.test(value);
  if (!isDateOnly && !(typeof value === 'string' && ISO_DATETIME.test(value))) {
    return { error: 'due_date must be a full date like 2026-12-15, or an ISO 8601 timestamp with a time zone' };
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { error: 'due_date is not a valid date' };

  // Catch rollovers like 2026-02-31 -> Mar 3
  if (isDateOnly && date.toISOString().slice(0, 10) !== value) {
    return { error: 'due_date is not a valid calendar date' };
  }

  const thisYear = new Date().getFullYear();
  const year = date.getUTCFullYear();
  if (year < thisYear - 1 || year > thisYear + 5) {
    return { error: `due_date year ${year} looks wrong` };
  }

  return { date };
}

// Creates an assignment in the class. Role restricted to class teacher.
async function createAssignment(req, res) {
  try {
    const { title, description = null, due_date, points_possible: points = 100 } = req.body;
    
    const { date: dueDate, error } = parseDueDate(due_date);
    if (error) return res.status(400).json({ error });
    
    const [result] = await pool.execute(
      'insert into assignments (class_id, title, description, due_date, points_possible) values (?, ?, ?, ?, ?)',
      [req.params.classId, title, description, dueDate, points]
    );
    res.status(201).json({ 
      id: result.insertId,
      due_date_in_past: dueDate !== null && dueDate < new Date(),
     });
  } catch {
    res.status(500).json({ error: 'Could not create assignment' });
  }
}
router.post('/:classId/assignments', teachers, createAssignment);

// Gets the class's assignments.
async function getAssignments(req, res) {
  try {
    const [rows] = await pool.execute('select * from assignments where class_id = ?', [req.params.classId]);
    res.json({ assignments: rows });
  } catch {
    res.status(500).json({ error: 'Could not get assignments' });
  }
}
router.get('/:classId/assignments', members, getAssignments);

module.exports = router;
