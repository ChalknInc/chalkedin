// [GenAI Use] Prompt: "For study groups, let the creator choose the study group limit. When the last group member leaves, delete the group automatically. A student can be part of multiple groups, and the teacher can make groups to assign students to them if they want." and "For the bug: A student who creates a group should not be able to delete it after leaving. And the ownership of the study group should transfer to whoever joined after the owner."
// [GenAI Use] LLM Response Start
const express = require('express');
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const { requireClassMember, requireClassRole } = require('../middleware/classAccess');

// Mounted at /api/classes/:classId/study-groups. mergeParams lets these routes read :classId.
const router = express.Router({ mergeParams: true });

const members = [requireAuth, requireClassMember];
const students = [...members, requireClassRole('student')];
const teachers = [...members, requireClassRole('teacher')];

// The columns a study group shows. teacher_made is true when the class teacher owns it.
const GROUP_COLUMNS = `g.id, g.name, g.description, g.max_members, g.created_at,
       g.owner_id = c.teacher_id as teacher_made,
       u.username as owner_username, u.display_name as owner_display_name,
       (select count(*) from study_group_members m where m.group_id = g.id) as member_count,
       exists (select 1 from study_group_members m where m.group_id = g.id and m.student_id = ?) as is_member`;
const GROUP_TABLES = `study_groups g
  join classes c on c.id = g.class_id
  join users u on u.id = g.owner_id`;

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

// Creates a study group, owned by whoever creates it. Class students and the class teacher
// can create one. A student who creates a group joins it automatically; the teacher doesn't, since
// teachers assign students to their groups instead of being members.
async function createGroup(req, res) {
  const { name, description = null, max_members: maxMembers = null } = req.body ?? {};
  const fieldError = checkGroupFields({ name, description, maxMembers });
  if (fieldError) return res.status(400).json({ error: fieldError });

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [result] = await connection.execute(
      'insert into study_groups (class_id, owner_id, name, description, max_members) values (?, ?, ?, ?, ?)',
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

// Deletes a study group and its memberships. Allowed for the group's owner or the class teacher.
async function deleteGroup(req, res) {
  const connection = await pool.getConnection();
  try {
    // Locking the group makes joins and assignments to it wait until it's deleted, then
    // find it gone, so none can slip in between deleting the members and deleting the group.
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      'select owner_id from study_groups where id = ? and class_id = ? for update',
      [req.params.groupId, req.params.classId]
    );
    if (rows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ error: 'Study group not found' });
    }
    if (Number(rows[0].owner_id) !== Number(req.user.id) && req.classRole !== 'teacher') {
      await connection.rollback();
      return res.status(403).json({ error: 'Only the group owner or the class teacher can delete this group' });
    }

    // The memberships reference the group, so they go first.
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

// Locks the group's row until the transaction ends, so joins, leaves and assignments to
// one group happen one at a time and can never go over its limit. Returns the group with
// its current member count, or null if it isn't in this class.
async function lockGroup(connection, classId, groupId) {
  const [rows] = await connection.execute(
    `select g.id, g.owner_id, g.max_members, g.owner_id = c.teacher_id as teacher_made
       from study_groups g
       join classes c on c.id = g.class_id
      where g.id = ? and g.class_id = ?
      for update of g`,
    [groupId, classId]
  );
  if (rows.length === 0) return null;
  const [[{ count }]] = await connection.execute(
    'select count(*) as count from study_group_members where group_id = ? for share',
    [groupId]
  );
  return { ...rows[0], teacher_made: Boolean(rows[0].teacher_made), member_count: count };
}

// Runs a membership change inside a transaction with the group locked. change() gets the
// connection and the locked group and returns [status, body]. Successful changes are
// committed; refused ones are rolled back.
async function changeMembership(req, res, failMessage, change) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const group = await lockGroup(connection, req.params.classId, req.params.groupId);
    const [status, body] = group ? await change(connection, group) : [404, { error: 'Study group not found' }];
    if (status < 300) await connection.commit();
    else await connection.rollback();
    res.status(status).json(body);
  } catch {
    await connection.rollback();
    res.status(500).json({ error: failMessage });
  } finally {
    connection.release();
  }
}

// Returns true if the student is already in the group.
async function isInGroup(connection, groupId, studentId) {
  const [rows] = await connection.execute(
    'select 1 from study_group_members where group_id = ? and student_id = ?',
    [groupId, studentId]
  );
  return rows.length > 0;
}

// Takes a student out of a locked group. Returns null if they weren't in it. For a group a
// student made, removing the last member deletes the group, and if the owner is removed,
// the member who joined earliest becomes the owner. Teacher-made groups stay, even if empty.
async function removeFromGroup(connection, group, studentId) {
  const [result] = await connection.execute(
    'delete from study_group_members where group_id = ? and student_id = ?',
    [group.id, studentId]
  );
  if (result.affectedRows === 0) return null;
  if (group.teacher_made) return { groupDeleted: false };

  if (group.member_count === 1) {
    await connection.execute('delete from study_groups where id = ?', [group.id]);
    return { groupDeleted: true };
  }
  if (Number(group.owner_id) === Number(studentId)) {
    await connection.execute(
      `update study_groups
          set owner_id = (select student_id from study_group_members
                           where group_id = ? order by joined_at, student_id limit 1)
        where id = ?`,
      [group.id, group.id]
    );
  }
  return { groupDeleted: false };
}

// Takes a student out of every study group in a class, one group at a time with each group
// locked, the same way as leaving one. Used when a student leaves or is removed from the class.
async function removeFromClassGroups(connection, classId, studentId) {
  const [rows] = await connection.execute(
    `select m.group_id
       from study_group_members m
       join study_groups g on g.id = m.group_id
      where g.class_id = ? and m.student_id = ?
      order by m.group_id`,
    [classId, studentId]
  );
  for (const { group_id: groupId } of rows) {
    const group = await lockGroup(connection, classId, groupId);
    if (group) await removeFromGroup(connection, group, studentId);
  }
}

// Joins a study group. Groups the teacher made are locked, so only the teacher adds to them.
// Role restricted to class students.
function joinGroup(req, res) {
  return changeMembership(req, res, 'Could not join study group', async (connection, group) => {
    if (group.teacher_made) {
      return [403, { error: 'The teacher made this group, so only the teacher can add students to it' }];
    }
    if (await isInGroup(connection, group.id, req.user.id)) {
      return [409, { error: 'You are already in this study group' }];
    }
    if (group.max_members !== null && group.member_count >= group.max_members) {
      return [409, { error: 'This study group is full' }];
    }
    await connection.execute('insert into study_group_members (group_id, student_id) values (?, ?)', [
      group.id,
      req.user.id,
    ]);
    return [200, { joined: true }];
  });
}
router.post('/:groupId/join', students, joinGroup);

// Leaves a study group. If that leaves the group empty, the group is deleted; if the owner
// leaves, the member who joined earliest becomes the owner. Groups the teacher made are
// locked, so only the teacher removes students from them. Role restricted to class students.
function leaveGroup(req, res) {
  return changeMembership(req, res, 'Could not leave study group', async (connection, group) => {
    if (group.teacher_made) {
      return [403, { error: 'The teacher made this group, so only the teacher can remove students from it' }];
    }
    const removed = await removeFromGroup(connection, group, req.user.id);
    if (!removed) {
      return [404, { error: 'You are not in this study group' }];
    }
    return [200, { left: true, group_deleted: removed.groupDeleted }];
  });
}
router.post('/:groupId/leave', students, leaveGroup);

// Assigns a student in the class to a study group, by username. Respects the group's limit.
// Role restricted to class teacher.
function addMember(req, res) {
  // Must be text: MySQL would match a number like 0 against almost every username.
  const username = req.body?.username;
  if (typeof username !== 'string' || !username.trim()) {
    return res.status(400).json({ error: 'username is required' });
  }
  return changeMembership(req, res, 'Could not add student to study group', async (connection, group) => {
    const [found] = await connection.execute(
      `select u.id
         from users u
         join enrollments e on e.student_id = u.id
        where u.username = ? and e.class_id = ?`,
      [username.trim(), req.params.classId]
    );
    if (found.length === 0) {
      return [404, { error: 'No student with that username is in this class' }];
    }
    const studentId = found[0].id;
    if (await isInGroup(connection, group.id, studentId)) {
      return [409, { error: 'That student is already in this study group' }];
    }
    if (group.max_members !== null && group.member_count >= group.max_members) {
      return [409, { error: 'This study group is full' }];
    }
    await connection.execute('insert into study_group_members (group_id, student_id) values (?, ?)', [
      group.id,
      studentId,
    ]);
    return [201, { added: true }];
  });
}
router.post('/:groupId/members', teachers, addMember);

// Removes a student from a study group. A teacher-made group stays even if it becomes empty,
// so the teacher can assign other students to it. A student-made group works like leaving:
// it's deleted once empty, and ownership passes on if the owner is removed.
// Role restricted to class teacher.
function removeMember(req, res) {
  return changeMembership(req, res, 'Could not remove student from study group', async (connection, group) => {
    const removed = await removeFromGroup(connection, group, req.params.userId);
    if (!removed) {
      return [404, { error: 'That student is not in this study group' }];
    }
    return [200, { removed: true, group_deleted: removed.groupDeleted }];
  });
}
router.delete('/:groupId/members/:userId', teachers, removeMember);

module.exports = router;
// The classes routes use this when a student leaves or is removed from a class.
module.exports.removeFromClassGroups = removeFromClassGroups;
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: I set these rules myself and checked each one in study-groups.test.js. Each join or leave locks the group's row, so two students can't go over the limit at the same time. Later I found joins could still deadlock and fixed it in #36.
