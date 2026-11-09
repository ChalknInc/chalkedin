const express = require('express');
const crypto = require('crypto');
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');
const { requireClassMember, requireClassRole, requireClassAssignment } = require('../middleware/classAccess');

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

// Checks if the due_date is valid and not in the past, rejecting days that don't exist like 2026-02-31. A date with no time means the end of that day.
function parseDueDate(value) {
  if (value == null || value === '') return { date: null };

  const isDateOnly = typeof value === 'string' && ISO_DATE.test(value);
  if (!isDateOnly && !(typeof value === 'string' && ISO_DATETIME.test(value))) {
    return { error: 'due_date must be a full date like 2026-12-15, or an ISO 8601 timestamp with a time zone' };
  }

  const date = new Date(isDateOnly ? `${value}T23:59:59` : value);
  if (Number.isNaN(date.getTime())) return { error: 'due_date is not a valid date' };

  const day = value.slice(0, 10);
  if (new Date(day).toISOString().slice(0, 10) !== day) {
    return { error: 'due_date is not a valid calendar date' };
  }

  const thisYear = new Date().getFullYear();
  const year = date.getUTCFullYear();
  if (year < thisYear - 1 || year > thisYear + 5) {
    return { error: `due_date year ${year} looks wrong` };
  }
  if (date < new Date()) return { error: 'due_date cannot be in the past' };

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
    res.status(201).json({ id: result.insertId });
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

// PUT route that lets students submit text for an assignment
async function submitAssignment(req, res) {
  const text = req.body?.text;
  if (typeof text !== 'string' || text.trim() === '') {
    return res.status(400).json({ error: 'text is required' });
  }
  if (req.assignment.due_date && req.assignment.due_date < new Date()) {
    return res.status(403).json({ error: 'The due date has passed' });
  }
  try {
    const [rows] = await pool.execute(
      'select graded_at from submissions where assignment_id = ? and student_id = ?',
      [req.params.assignmentId, req.user.id]
    );
    if (rows[0]?.graded_at) {
      return res.status(409).json({ error: 'Already graded, so it cannot be resubmitted' });
    }
    await pool.execute(
      `insert into submissions (assignment_id, student_id, text) values (?, ?, ?)
       on duplicate key update
         text = if(graded_at is null, ?, text),
         submitted_at = if(graded_at is null, current_timestamp, submitted_at)`,
      [req.params.assignmentId, req.user.id, text, text]
    );
    res.json({ submitted: true });
  } catch {
    res.status(500).json({ error: 'Could not submit assignment' });
  }
}
router.put('/:classId/assignments/:assignmentId/submission', students, requireClassAssignment, submitAssignment);

// GET route that gets a student's own submissions and grades
async function getMySubmissions(req, res) {
  try {
    const [rows] = await pool.execute(
      `select s.*
         from submissions s
         join assignments a on a.id = s.assignment_id
        where a.class_id = ? and s.student_id = ?`,
      [req.params.classId, req.user.id]
    );
    res.json({ submissions: rows });
  } catch {
    res.status(500).json({ error: 'Could not get submissions' });
  }
}
router.get('/:classId/my-submissions', members, getMySubmissions);

// GET route that gets all submissions for an assignment (teacher only)
async function getSubmissions(req, res) {
  try {
    const [rows] = await pool.execute(
      `select s.*, u.username, u.display_name
         from submissions s
         join users u on u.id = s.student_id
        where s.assignment_id = ?`,
      [req.params.assignmentId]
    );
    res.json({ submissions: rows });
  } catch {
    res.status(500).json({ error: 'Could not get submissions' });
  }
}
router.get('/:classId/assignments/:assignmentId/submissions', teachers, requireClassAssignment, getSubmissions);

// PUT route that lets the teacher grade a submission
async function gradeSubmission(req, res) {
  const { score, feedback = null } = req.body ?? {};
  const max = req.assignment.points_possible;
  if (typeof score !== 'number' || !Number.isFinite(score) || score < 0 || score > max) {
    return res.status(400).json({ error: `score must be a number from 0 to ${max}` });
  }
  try {
    const [result] = await pool.execute(
      `update submissions set score = ?, feedback = ?, graded_at = current_timestamp
        where id = ? and assignment_id = ?`,
      [score, feedback, req.params.submissionId, req.params.assignmentId]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Submission not found' });
    }
    res.json({ graded: true });
  } catch {
    res.status(500).json({ error: 'Could not grade submission' });
  }
}
router.put('/:classId/assignments/:assignmentId/submissions/:submissionId/grade', teachers, requireClassAssignment, gradeSubmission);

module.exports = router;
