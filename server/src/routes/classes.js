const express = require('express');
const crypto = require('crypto');
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');
const { requireClassMember, requireClassRole, requireClassAssignment } = require('../middleware/classAccess');
const { removeFromClassGroups } = require('./studyGroups');

const router = express.Router();

const members = [requireAuth, requireClassMember];
const teachers = [...members, requireClassRole('teacher')];
const students = [...members, requireClassRole('student')];
const ISO_DATE = /^\d{4}[-]\d{2}[-]\d{2}$/;
const ISO_DATETIME = /^\d{4}[-]\d{2}[-]\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

const MAX_SEARCH_LENGTH = 100;
const MAX_CLASS_NAME_LENGTH = 100;

// Turns the ?q= search text into a LIKE pattern, or returns null if it's missing or too long.
// % and _ are escaped so they're searched for as plain characters instead of matching anything.
function searchPattern(q) {
  if (typeof q !== 'string' || !q.trim() || q.trim().length > MAX_SEARCH_LENGTH) return null;
  return `%${q.trim().replace(/[\\%_]/g, '\\$&')}%`;
}

// True if an id from the URL is a whole number. MySQL errors when an update or delete
// compares an id column with text like "abc", so routes check first and answer 404.
function isId(value) {
  return /^\d+$/.test(value);
}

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
  if (name.trim().length > MAX_CLASS_NAME_LENGTH) {
    return res.status(400).json({ error: `Class name must be at most ${MAX_CLASS_NAME_LENGTH} characters` });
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

// [GenAI Use] Prompt: "GET /api/classes/todo: assignments due across all of a student's classes, marked submitted, graded or missing."
// [GenAI Use] LLM Response Start
// Returns where a student stands on an assignment: graded, submitted, missing (past due
// with nothing turned in) or to_do.
function assignmentStatus(row) {
  if (row.graded_at) return 'graded';
  if (row.submitted_at) return 'submitted';
  if (row.due_date && row.due_date < new Date()) return 'missing';
  return 'to_do';
}

// Gets every assignment in the student's classes, soonest due first (no due date last),
// each with its status and score. Students only.
async function getTodo(req, res) {
  try {
    const [rows] = await pool.execute(
      `select a.id, a.class_id, c.name as class_name, a.title, a.due_date, a.points_possible,
              s.submitted_at, s.score, s.graded_at
         from enrollments e
         join classes c on c.id = e.class_id
         join assignments a on a.class_id = e.class_id
         left join submissions s on s.assignment_id = a.id and s.student_id = e.student_id
        where e.student_id = ?
        order by a.due_date is null, a.due_date, a.id`,
      [req.user.id]
    );
    res.json({ assignments: rows.map((row) => ({ ...row, status: assignmentStatus(row) })) });
  } catch {
    res.status(500).json({ error: 'Could not get to-do list' });
  }
}
router.get('/todo', requireAuth, requireRole('student'), getTodo);
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: I checked that students only see assignments from their own classes, that teachers get 403, and that each assignment shows the right status (to do, submitted, graded or missing) with the soonest due first. I tested it in the API tester and with todo.test.js.

// [GenAI Use] Prompt: "Add a route for students to join a class with its join code. The case that I will test is that a teacher receives an 8-character join code when they create a class and shares it with their students, who enter it to join. Do the most basic version first, then add error handling. Show me the completed files before you commit."
// [GenAI Use] LLM Response Start
// POST route that lets students join a class with its code
async function joinClass(req, res) {
  const joinCode = req.body?.join_code;
  if (typeof joinCode !== 'string' || !joinCode.trim()) {
    return res.status(400).json({ error: 'join_code is required' });
  }
  try {
    const [rows] = await pool.execute('select id, name from classes where join_code = ?', [joinCode.trim().toUpperCase()]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'No class has that code' });
    }
    await pool.execute('insert into enrollments (class_id, student_id) values (?, ?)', [rows[0].id, req.user.id]);
    res.status(201).json({ class: rows[0] });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'You are already in this class' });
    }
    res.status(500).json({ error: 'Could not join class' });
  }
}
router.post('/join', requireAuth, requireRole('student'), joinClass);
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: I built it in steps: a basic version first, then error handling (400 for a missing code, 404 for an unknown code, 409 for joining twice), then tests for working and failing requests. I checked that a lowercase code with spaces still works. After a teammate's review, I renamed the field from code to join_code so it matches how classes return the code.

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

// DELETE route that lets students leave a class and its study groups
async function leaveClass(req, res) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute('delete from enrollments where class_id = ? and student_id = ?', [req.params.classId, req.user.id]);
    await removeFromClassGroups(connection, req.params.classId, req.user.id);
    await connection.commit();
    res.json({ left: true });
  } catch {
    await connection.rollback();
    res.status(500).json({ error: 'Could not leave class' });
  } finally {
    connection.release();
  }
}
router.delete('/:classId/enrollment', students, leaveClass);

// PUT route that lets teachers rename a class
async function renameClass(req, res) {
  const name = req.body?.name;
  if (typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ error: 'Class name is required' });
  }
  if (name.trim().length > MAX_CLASS_NAME_LENGTH) {
    return res.status(400).json({ error: `Class name must be at most ${MAX_CLASS_NAME_LENGTH} characters` });
  }
  try {
    await pool.execute('update classes set name = ? where id = ?', [name.trim(), req.params.classId]);
    res.json({ renamed: true });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'You already have a class with that name' });
    }
    res.status(500).json({ error: 'Could not rename class' });
  }
}
router.put('/:classId', teachers, renameClass);

// DELETE route that lets teachers delete a class
async function deleteClass(req, res) {
  try {
    await pool.execute('delete from classes where id = ?', [req.params.classId]);
    res.json({ deleted: true });
  } catch (err) {
    if (err.code === 'ER_ROW_IS_REFERENCED_2') {
      return res.status(409).json({ error: 'This class still has students or content, so it cannot be deleted' });
    }
    res.status(500).json({ error: 'Could not delete class' });
  }
}
router.delete('/:classId', teachers, deleteClass);

// Adds a student to the class by username. Role restricted to class teacher.
async function addStudent(req, res) {
  const username = req.body?.username;
  if (typeof username !== 'string' || !username.trim()) {
    return res.status(400).json({ error: 'username is required' });
  }
  try {
    const [result] = await pool.execute(
      `insert into enrollments (class_id, student_id)
       select ?, id from users where username = ? and role = 'student'`,
      [req.params.classId, username.trim()]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'No student has that username' });
    }
    res.status(201).json({ added: result.affectedRows });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'That student is already in this class' });
    }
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
  const pattern = searchPattern(req.query.q);
  if (!pattern) {
    return res.status(400).json({ error: `q is required, up to ${MAX_SEARCH_LENGTH} characters` });
  }
  try {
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

// Removes a student from the class and from its study groups. Their submissions and grades
// are kept, so nothing is lost if they rejoin. Role restricted to class teacher.
async function removeStudent(req, res) {
  if (!isId(req.params.studentId)) {
    return res.status(404).json({ error: 'That student is not in this class' });
  }
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [result] = await connection.execute('delete from enrollments where class_id = ? and student_id = ?', [
      req.params.classId,
      req.params.studentId,
    ]);
    if (result.affectedRows === 0) {
      await connection.rollback();
      return res.status(404).json({ error: 'That student is not in this class' });
    }
    await removeFromClassGroups(connection, req.params.classId, req.params.studentId);
    await connection.commit();
    res.json({ removed: true });
  } catch {
    await connection.rollback();
    res.status(500).json({ error: 'Could not remove student' });
  } finally {
    connection.release();
  }
}
router.delete('/:classId/students/:studentId', teachers, removeStudent);

// Checks if the due_date is valid and not in the past, rejecting days that don't exist like 2026-02-31. A date with no time means the end of that day.
// currentDueDate is the date being edited, if any: it's allowed even if it has passed, since it isn't changing.
function parseDueDate(value, currentDueDate = null) {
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
  if (date < new Date() && date.getTime() !== currentDueDate?.getTime()) {
    return { error: 'due_date cannot be in the past' };
  }

  return { date };
}

// Returns an error message if an assignment's title, description or points are invalid, otherwise null.
// Fields that are undefined are skipped, so edits can check only the fields they send.
function checkAssignmentFields({ title, description, points }) {
  if (title !== undefined && (typeof title !== 'string' || !title.trim())) return 'title is required';
  if (title !== undefined && title.trim().length > 200) return 'title must be at most 200 characters';
  if (description != null && typeof description !== 'string') return 'description must be text';
  if (typeof description === 'string' && description.length > 5000) {
    return 'description must be at most 5000 characters';
  }
  if (points !== undefined && (!Number.isInteger(points) || points < 1 || points > 10000)) {
    return 'points_possible must be a whole number from 1 to 10000';
  }
  return null;
}

// Creates an assignment in the class. Role restricted to class teacher.
async function createAssignment(req, res) {
  try {
    const { title = null, description = null, due_date, points_possible: points = 100 } = req.body ?? {};

    const fieldError = checkAssignmentFields({ title, description, points });
    if (fieldError) return res.status(400).json({ error: fieldError });

    const { date: dueDate, error } = parseDueDate(due_date);
    if (error) return res.status(400).json({ error });

    const [result] = await pool.execute(
      'insert into assignments (class_id, title, description, due_date, points_possible) values (?, ?, ?, ?, ?)',
      [req.params.classId, title.trim(), description?.trim() || null, dueDate, points]
    );
    res.status(201).json({ id: result.insertId });
  } catch {
    res.status(500).json({ error: 'Could not create assignment' });
  }
}
router.post('/:classId/assignments', teachers, createAssignment);

// Gets the class's assignments, soonest due first. Ones with no due date come last.
async function getAssignments(req, res) {
  try {
    const [rows] = await pool.execute(
      'select * from assignments where class_id = ? order by due_date is null, due_date, id',
      [req.params.classId]
    );
    res.json({ assignments: rows });
  } catch {
    res.status(500).json({ error: 'Could not get assignments' });
  }
}
router.get('/:classId/assignments', members, getAssignments);

// [GenAI Use] Prompt: "We will separate the announcement table, add an optional title for announcements so the creator can add notes or context to the assignment. Edit/Delete options should be kept, but deleting assignments with submissions are refused."
// [GenAI Use] LLM Response Start
// Gets one of the class's assignments. An assignment from another class is not found.
function getAssignment(req, res) {
  res.json({ assignment: req.assignment });
}
router.get('/:classId/assignments/:assignmentId', members, requireClassAssignment, getAssignment);

// The assignment fields a teacher can edit.
const EDITABLE_ASSIGNMENT_FIELDS = ['title', 'description', 'due_date', 'points_possible'];

// Edits an assignment, changing only the fields sent. Role restricted to class teacher.
// Sending null or "" for description or due_date clears it. A due date that has passed
// can be sent again unchanged, so an edit form can resend it when fixing an overdue assignment.
// points_possible can't go below a score the teacher already gave.
async function updateAssignment(req, res) {
  const body = req.body ?? {};
  const fields = EDITABLE_ASSIGNMENT_FIELDS.filter((field) => body[field] !== undefined);
  if (fields.length === 0) {
    return res.status(400).json({ error: `Send at least one of: ${EDITABLE_ASSIGNMENT_FIELDS.join(', ')}` });
  }

  const fieldError = checkAssignmentFields({
    title: body.title,
    description: body.description,
    points: body.points_possible,
  });
  if (fieldError) return res.status(400).json({ error: fieldError });

  const { date: dueDate, error } = fields.includes('due_date')
    ? parseDueDate(body.due_date, req.assignment.due_date)
    : {};
  if (error) return res.status(400).json({ error });

  const newValues = {
    title: body.title?.trim(),
    description: body.description?.trim() || null,
    due_date: dueDate,
    points_possible: body.points_possible,
  };

  try {
    // Column names come from EDITABLE_ASSIGNMENT_FIELDS, never from the request, so this is safe to build.
    const assignments = fields.map((field) => `${field} = ?`).join(', ');
    let sql = `update assignments set ${assignments} where id = ?`;
    const values = [...fields.map((field) => newValues[field]), req.params.assignmentId];
    if (fields.includes('points_possible')) {
      // Only updates if no submission is graded above the new points.
      sql += ' and ? >= (select coalesce(max(score), 0) from submissions where assignment_id = ?)';
      values.push(body.points_possible, req.params.assignmentId);
    }
    const [result] = await pool.execute(sql, values);
    if (result.affectedRows === 0) {
      return res.status(409).json({ error: 'A submission is already graded higher than that many points' });
    }
    res.json({ updated: true });
  } catch {
    res.status(500).json({ error: 'Could not update assignment' });
  }
}
router.put('/:classId/assignments/:assignmentId', teachers, requireClassAssignment, updateAssignment);

// Deletes an assignment. Role restricted to class teacher.
// The database refuses to delete an assignment that has submissions, so students' work is never lost.
async function deleteAssignment(req, res) {
  try {
    await pool.execute('delete from assignments where id = ?', [req.params.assignmentId]);
    res.json({ deleted: true });
  } catch (err) {
    if (err.code === 'ER_ROW_IS_REFERENCED_2') {
      return res.status(409).json({ error: 'Students have already submitted this assignment, so it cannot be deleted' });
    }
    res.status(500).json({ error: 'Could not delete assignment' });
  }
}
router.delete('/:classId/assignments/:assignmentId', teachers, requireClassAssignment, deleteAssignment);

// Returns an error message if an announcement's title or body is invalid, otherwise null.
// Fields that are undefined are skipped, so edits can check only the fields they send.
function checkAnnouncementFields({ title, body }) {
  if (title != null && typeof title !== 'string') return 'title must be text';
  if (typeof title === 'string' && title.trim().length > 200) return 'title must be at most 200 characters';
  if (body !== undefined && (typeof body !== 'string' || !body.trim())) return 'body is required';
  if (body !== undefined && body.length > 5000) return 'body must be at most 5000 characters';
  return null;
}

// Posts an announcement to the whole class. Role restricted to class teacher.
async function createAnnouncement(req, res) {
  const { title = null, body = null } = req.body ?? {};
  const fieldError = checkAnnouncementFields({ title, body });
  if (fieldError) return res.status(400).json({ error: fieldError });

  try {
    const [result] = await pool.execute(
      'insert into announcements (class_id, author_id, title, body) values (?, ?, ?, ?)',
      [req.params.classId, req.user.id, title?.trim() || null, body.trim()]
    );
    res.status(201).json({ id: result.insertId });
  } catch {
    res.status(500).json({ error: 'Could not create announcement' });
  }
}
router.post('/:classId/announcements', teachers, createAnnouncement);

// Gets the class's announcements and who posted them, newest first.
async function getAnnouncements(req, res) {
  try {
    const [rows] = await pool.execute(
      `select a.*, u.username as author_username, u.display_name as author_display_name
         from announcements a
         join users u on u.id = a.author_id
        where a.class_id = ?
        order by a.created_at desc, a.id desc`,
      [req.params.classId]
    );
    res.json({ announcements: rows });
  } catch {
    res.status(500).json({ error: 'Could not get announcements' });
  }
}
router.get('/:classId/announcements', members, getAnnouncements);

// Edits an announcement, changing only the fields sent, and records when it was edited.
// Sending null or "" for the title clears it. Role restricted to class teacher.
async function updateAnnouncement(req, res) {
  if (!isId(req.params.announcementId)) {
    return res.status(404).json({ error: 'Announcement not found' });
  }
  const { title, body } = req.body ?? {};
  if (title === undefined && body === undefined) {
    return res.status(400).json({ error: 'Send at least one of: title, body' });
  }
  const fieldError = checkAnnouncementFields({ title, body });
  if (fieldError) return res.status(400).json({ error: fieldError });

  const assignments = [];
  const values = [];
  if (title !== undefined) {
    assignments.push('title = ?');
    values.push(title?.trim() || null);
  }
  if (body !== undefined) {
    assignments.push('body = ?');
    values.push(body.trim());
  }

  try {
    const [result] = await pool.execute(
      `update announcements set ${assignments.join(', ')}, updated_at = current_timestamp
        where id = ? and class_id = ?`,
      [...values, req.params.announcementId, req.params.classId]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Announcement not found' });
    }
    res.json({ updated: true });
  } catch {
    res.status(500).json({ error: 'Could not update announcement' });
  }
}
router.put('/:classId/announcements/:announcementId', teachers, updateAnnouncement);

// Deletes an announcement. Role restricted to class teacher.
async function deleteAnnouncement(req, res) {
  if (!isId(req.params.announcementId)) {
    return res.status(404).json({ error: 'Announcement not found' });
  }
  try {
    const [result] = await pool.execute('delete from announcements where id = ? and class_id = ?', [
      req.params.announcementId,
      req.params.classId,
    ]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Announcement not found' });
    }
    res.json({ deleted: true });
  } catch {
    res.status(500).json({ error: 'Could not delete announcement' });
  }
}
router.delete('/:classId/announcements/:announcementId', teachers, deleteAnnouncement);
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: I checked that edits only change the fields sent, that an assignment with submissions can't be deleted so students' work isn't lost, and that points can't go below a score already given. Only the class teacher can post or edit; everyone in the class can read. The assignments and announcements tests cover these.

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

// [GenAI Use] Prompt: "Gradebook (GET /:classId/gradebook): each student's submitted, missing and graded counts plus their average score."
// [GenAI Use] LLM Response Start
// Gets each student's progress in the class: how many assignments they submitted, how many
// were graded, how many are missing (past due with nothing turned in), and their average
// grade as a percentage of the points possible, or null if nothing is graded yet.
// Role restricted to class teacher.
async function getGradebook(req, res) {
  try {
    const [students] = await pool.execute(
      `select u.id, u.username, u.display_name,
              count(s.id) as submitted,
              count(s.graded_at) as graded,
              coalesce(sum(a.due_date < current_timestamp and s.id is null), 0) as missing,
              round(avg(s.score / a.points_possible) * 100, 1) as average_percent
         from enrollments e
         join users u on u.id = e.student_id
         left join assignments a on a.class_id = e.class_id
         left join submissions s on s.assignment_id = a.id and s.student_id = e.student_id
        where e.class_id = ?
        group by u.id, u.username, u.display_name
        order by u.username`,
      [req.params.classId]
    );
    res.json({ students });
  } catch {
    res.status(500).json({ error: 'Could not get gradebook' });
  }
}
router.get('/:classId/gradebook', teachers, getGradebook);
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: I made the average unweighted (each assignment counts the same) so it matches the grades page Dustin built. I checked that it's teachers only, that a student with nothing graded shows no average instead of 0, and that bad class ids return 404.

// [GenAI Use] Prompt: "Class Search (GET /:classId/search?q=): search a class's assignments, announcements and feedback posts."
// [GenAI Use] LLM Response Start
// Searches the class's assignments, announcements and feedback posts for ?q=.
// Anonymous feedback posts never show who wrote them. Members only.
async function searchClass(req, res) {
  const pattern = searchPattern(req.query.q);
  if (!pattern) {
    return res.status(400).json({ error: `q is required, up to ${MAX_SEARCH_LENGTH} characters` });
  }
  const classId = req.params.classId;
  try {
    const [assignments] = await pool.execute(
      `select id, title, description, due_date, points_possible
         from assignments
        where class_id = ? and (title like ? or description like ?)
        order by due_date is null, due_date, id`,
      [classId, pattern, pattern]
    );
    const [announcements] = await pool.execute(
      `select id, title, body, created_at
         from announcements
        where class_id = ? and (title like ? or body like ?)
        order by created_at desc, id desc`,
      [classId, pattern, pattern]
    );
    const [feedbackRows] = await pool.execute(
      `select p.id, p.body, p.is_anonymous as anonymous, p.created_at,
              if(p.is_anonymous, null, u.username) as author_username,
              if(p.is_anonymous, null, u.display_name) as author_display_name
         from feedback_posts p
         join users u on u.id = p.author_id
        where p.class_id = ? and p.body like ?
        order by p.created_at desc, p.id desc`,
      [classId, pattern]
    );
    const feedbackPosts = feedbackRows.map((row) => ({ ...row, anonymous: Boolean(row.anonymous) }));
    res.json({ assignments, announcements, feedback_posts: feedbackPosts });
  } catch {
    res.status(500).json({ error: 'Could not search class' });
  }
}
router.get('/:classId/search', members, searchClass);
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: I checked that % and _ in a search are treated as normal characters, that very long or empty searches are rejected, and that anonymous feedback posts never show who wrote them in results. Only class members can search.

module.exports = router;
