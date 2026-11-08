const express = require('express');
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const { requireClassMember } = require('../middleware/classAccess');

// Mounted at /api/classes/:classId/study-groups. mergeParams lets these routes read :classId.
const router = express.Router({ mergeParams: true });

const members = [requireAuth, requireClassMember];

// The columns a study group shows. teacher_made is true when the class teacher created it.
const GROUP_COLUMNS = `g.id, g.name, g.description, g.max_members, g.created_at,
       g.creator_id = c.teacher_id as teacher_made,
       u.username as creator_username, u.display_name as creator_display_name,
       (select count(*) from study_group_members m where m.group_id = g.id) as member_count,
       exists (select 1 from study_group_members m where m.group_id = g.id and m.student_id = ?) as is_member`;
const GROUP_TABLES = `study_groups g
  join classes c on c.id = g.class_id
  join users u on u.id = g.creator_id`;

// Turns a database row into the shape the API returns.
function formatGroup(row) {
  return {
    ...row,
    teacher_made: Boolean(row.teacher_made),
    is_member: Boolean(row.is_member),
    is_full: row.max_members !== null && row.member_count >= row.max_members,
  };
}

// Returns an error message if a new group's name, description or size limit is invalid, otherwise null.
function checkGroupFields({ name, description, maxMembers }) {
  if (typeof name !== 'string' || !name.trim()) return 'name is required';
  if (name.trim().length > 100) return 'name must be at most 100 characters';
  if (description != null && typeof description !== 'string') return 'description must be text';
  if (typeof description === 'string' && description.trim().length > 500) {
    return 'description must be at most 500 characters';
  }
  if (maxMembers != null && (!Number.isInteger(maxMembers) || maxMembers < 2 || maxMembers > 50)) {
    return 'max_members must be a whole number from 2 to 50, or left out for no limit';
  }
  return null;
}

// Creates a study group. Class students and the class teacher can create one.
// A student who creates a group joins it automatically; the teacher doesn't, since
// teachers assign students to their groups instead of being members.
async function createGroup(req, res) {
  const { name, description = null, max_members: maxMembers = null } = req.body ?? {};
  const fieldError = checkGroupFields({ name, description, maxMembers });
  if (fieldError) return res.status(400).json({ error: fieldError });

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [result] = await connection.execute(
      'insert into study_groups (class_id, creator_id, name, description, max_members) values (?, ?, ?, ?, ?)',
      [req.params.classId, req.user.id, name.trim(), description?.trim() || null, maxMembers]
    );
    if (req.classRole === 'student') {
      await connection.execute('insert into study_group_members (group_id, student_id) values (?, ?)', [
        result.insertId,
        req.user.id,
      ]);
    }
    await connection.commit();
    res.status(201).json({ id: result.insertId });
  } catch (err) {
    await connection.rollback();
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'This class already has a study group with that name' });
    }
    res.status(500).json({ error: 'Could not create study group' });
  } finally {
    connection.release();
  }
}
router.post('/', members, createGroup);

// Gets the class's study groups, newest first.
async function getGroups(req, res) {
  try {
    const [rows] = await pool.execute(
      `select ${GROUP_COLUMNS} from ${GROUP_TABLES}
        where g.class_id = ?
        order by g.created_at desc, g.id desc`,
      [req.user.id, req.params.classId]
    );
    res.json({ groups: rows.map(formatGroup) });
  } catch {
    res.status(500).json({ error: 'Could not get study groups' });
  }
}
router.get('/', members, getGroups);

// Gets one study group and its members, in the order they joined.
async function getGroup(req, res) {
  try {
    const [rows] = await pool.execute(`select ${GROUP_COLUMNS} from ${GROUP_TABLES} where g.id = ? and g.class_id = ?`, [
      req.user.id,
      req.params.groupId,
      req.params.classId,
    ]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Study group not found' });
    }
    const [memberRows] = await pool.execute(
      `select u.id, u.username, u.display_name, m.joined_at
         from study_group_members m
         join users u on u.id = m.student_id
        where m.group_id = ?
        order by m.joined_at, u.id`,
      [req.params.groupId]
    );
    res.json({ group: { ...formatGroup(rows[0]), members: memberRows } });
  } catch {
    res.status(500).json({ error: 'Could not get study group' });
  }
}
router.get('/:groupId', members, getGroup);

// Deletes a study group and its memberships. Allowed for the group's creator or the class teacher.
async function deleteGroup(req, res) {
  const connection = await pool.getConnection();
  try {
    const [rows] = await connection.execute('select creator_id from study_groups where id = ? and class_id = ?', [
      req.params.groupId,
      req.params.classId,
    ]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Study group not found' });
    }
    if (Number(rows[0].creator_id) !== Number(req.user.id) && req.classRole !== 'teacher') {
      return res.status(403).json({ error: 'Only the group creator or the class teacher can delete this group' });
    }

    // The memberships reference the group, so they go first, all in one transaction.
    await connection.beginTransaction();
    await connection.execute('delete from study_group_members where group_id = ?', [req.params.groupId]);
    await connection.execute('delete from study_groups where id = ?', [req.params.groupId]);
    await connection.commit();
    res.json({ deleted: true });
  } catch {
    await connection.rollback();
    res.status(500).json({ error: 'Could not delete study group' });
  } finally {
    connection.release();
  }
}
router.delete('/:groupId', members, deleteGroup);

module.exports = router;
