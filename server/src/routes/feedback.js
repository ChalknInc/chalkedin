// [GenAI Use] Prompt: "Let's pivot to the feedback chatbox feature. For this feature, students are able to send feedback anonymously or not and others can upvote it and comment under the post." and "teacher can remove feedback in case there's something inappropriate"
// [GenAI Use] LLM Response Start
const express = require('express');
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const { requireClassMember, requireClassRole } = require('../middleware/classAccess');

// Mounted at /api/classes/:classId/feedback. mergeParams lets these routes read :classId.
const router = express.Router({ mergeParams: true });

const members = [requireAuth, requireClassMember];
const students = [...members, requireClassRole('student')];
const MAX_POST_LENGTH = 2000;
const SORT_ORDERS = {
  new: 'p.created_at desc, p.id desc',
  top: 'score desc, p.created_at desc, p.id desc',
};

// Returns an error message if a body or anonymous flag is invalid, otherwise null.
function checkFeedbackFields(body, anonymous, maxLength) {
  if (typeof body !== 'string' || !body.trim()) return 'body is required';
  if (body.trim().length > maxLength) return `body must be at most ${maxLength} characters`;
  if (anonymous !== undefined && typeof anonymous !== 'boolean') return 'anonymous must be true or false';
  return null;
}

// Posts feedback to the class's feedback board. Role restricted to class students.
async function createPost(req, res) {
  const { body, anonymous } = req.body ?? {};
  const fieldError = checkFeedbackFields(body, anonymous, MAX_POST_LENGTH);
  if (fieldError) return res.status(400).json({ error: fieldError });

  try {
    const [result] = await pool.execute(
      'insert into feedback_posts (class_id, author_id, is_anonymous, body) values (?, ?, ?, ?)',
      [req.params.classId, req.user.id, anonymous === true, body.trim()]
    );
    res.status(201).json({ id: result.insertId });
  } catch {
    res.status(500).json({ error: 'Could not post feedback' });
  }
}
router.post('/', students, createPost);

// Gets the class's feedback posts with their vote totals and comment counts.
// Anonymous posts never include who wrote them, for anyone, including the teacher.
// ?sort=new (the default, also used when sort is empty) is newest first; ?sort=top is highest score first.
async function getPosts(req, res) {
  const sort = req.query.sort || 'new';
  if (!SORT_ORDERS[sort]) {
    return res.status(400).json({ error: 'sort must be "new" or "top"' });
  }

  try {
    const [rows] = await pool.execute(
      `select p.id, p.body, p.is_anonymous as anonymous, p.created_at,
              if(p.is_anonymous, null, u.username) as author_username,
              if(p.is_anonymous, null, u.display_name) as author_display_name,
              p.author_id = ? as is_mine,
              coalesce(sum(v.value = 1), 0) as upvotes,
              coalesce(sum(v.value = -1), 0) as downvotes,
              coalesce(sum(v.value), 0) as score,
              max(case when v.voter_id = ? then v.value end) as my_vote,
              (select count(*) from feedback_comments c where c.post_id = p.id) as comment_count
         from feedback_posts p
         join users u on u.id = p.author_id
         left join feedback_votes v on v.post_id = p.id
        where p.class_id = ?
        group by p.id
        order by ${SORT_ORDERS[sort]}`,
      [req.user.id, req.user.id, req.params.classId]
    );
    const posts = rows.map((row) => ({
      ...row,
      anonymous: Boolean(row.anonymous),
      is_mine: Boolean(row.is_mine),
      my_vote: row.my_vote ?? 0,
    }));
    res.json({ posts });
  } catch {
    res.status(500).json({ error: 'Could not get feedback' });
  }
}
router.get('/', members, getPosts);

// Deletes a feedback post with its votes and comments. Allowed for the post's author,
// or the class teacher for removing something inappropriate.
async function deletePost(req, res) {
  const connection = await pool.getConnection();
  try {
    // Locking the post makes new votes and comments on it wait until it's deleted, then fail,
    // so none can slip in between deleting the comments and deleting the post.
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      'select author_id from feedback_posts where id = ? and class_id = ? for update',
      [req.params.postId, req.params.classId]
    );
    if (rows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ error: 'Feedback not found' });
    }
    if (Number(rows[0].author_id) !== Number(req.user.id) && req.classRole !== 'teacher') {
      await connection.rollback();
      return res.status(403).json({ error: 'Only the author or the class teacher can delete this' });
    }

    // The votes and comments reference the post, so they go first.
    await connection.execute('delete from feedback_votes where post_id = ?', [req.params.postId]);
    await connection.execute('delete from feedback_comments where post_id = ?', [req.params.postId]);
    await connection.execute('delete from feedback_posts where id = ?', [req.params.postId]);
    await connection.commit();
    res.json({ deleted: true });
  } catch {
    await connection.rollback();
    res.status(500).json({ error: 'Could not delete feedback' });
  } finally {
    connection.release();
  }
}
router.delete('/:postId', members, deletePost);

// Sets the student's vote on a feedback post: 1 is an upvote, -1 a downvote, 0 removes it.
// Voting again replaces the old vote. Students can't vote on their own post.
// Role restricted to class students.
async function votePost(req, res) {
  const value = req.body?.value;
  if (![1, -1, 0].includes(value)) {
    return res.status(400).json({ error: 'value must be 1 (upvote), -1 (downvote) or 0 (remove your vote)' });
  }

  try {
    const [rows] = await pool.execute('select author_id from feedback_posts where id = ? and class_id = ?', [
      req.params.postId,
      req.params.classId,
    ]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Feedback not found' });
    }
    if (Number(rows[0].author_id) === Number(req.user.id)) {
      return res.status(403).json({ error: "You can't vote on your own feedback" });
    }

    if (value === 0) {
      await pool.execute('delete from feedback_votes where post_id = ? and voter_id = ?', [req.params.postId, req.user.id]);
    } else {
      // The new value is passed twice so this works on every MySQL version the README supports.
      await pool.execute(
        'insert into feedback_votes (post_id, voter_id, value) values (?, ?, ?) on duplicate key update value = ?',
        [req.params.postId, req.user.id, value, value]
      );
    }
    res.json({ my_vote: value });
  } catch (err) {
    if (err.code === 'ER_NO_REFERENCED_ROW_2') {
      // The post was deleted while the vote was being saved.
      return res.status(404).json({ error: 'Feedback not found' });
    }
    res.status(500).json({ error: 'Could not save vote' });
  }
}
router.put('/:postId/vote', students, votePost);

const MAX_COMMENT_LENGTH = 1000;

// Returns true if the feedback post exists in this class.
async function postIsInClass(req) {
  const [rows] = await pool.execute('select 1 from feedback_posts where id = ? and class_id = ?', [
    req.params.postId,
    req.params.classId,
  ]);
  return rows.length > 0;
}

// Comments on a feedback post. Students can comment anonymously; the teacher always
// comments by name. Role restricted to class members.
async function createComment(req, res) {
  const { body, anonymous } = req.body ?? {};
  const fieldError = checkFeedbackFields(body, anonymous, MAX_COMMENT_LENGTH);
  if (fieldError) return res.status(400).json({ error: fieldError });
  if (anonymous === true && req.classRole === 'teacher') {
    return res.status(400).json({ error: "Teachers can't comment anonymously" });
  }

  try {
    if (!(await postIsInClass(req))) {
      return res.status(404).json({ error: 'Feedback not found' });
    }
    const [result] = await pool.execute(
      'insert into feedback_comments (post_id, author_id, is_anonymous, body) values (?, ?, ?, ?)',
      [req.params.postId, req.user.id, anonymous === true, body.trim()]
    );
    res.status(201).json({ id: result.insertId });
  } catch (err) {
    if (err.code === 'ER_NO_REFERENCED_ROW_2') {
      // The post was deleted while the comment was being saved.
      return res.status(404).json({ error: 'Feedback not found' });
    }
    res.status(500).json({ error: 'Could not post comment' });
  }
}
router.post('/:postId/comments', members, createComment);

// Gets a feedback post's comments, oldest first. Anonymous comments never include
// who wrote them, for anyone, including the teacher. Role restricted to class members.
async function getComments(req, res) {
  try {
    if (!(await postIsInClass(req))) {
      return res.status(404).json({ error: 'Feedback not found' });
    }
    const [rows] = await pool.execute(
      `select c.id, c.body, c.is_anonymous as anonymous, c.created_at,
              if(c.is_anonymous, null, u.username) as author_username,
              if(c.is_anonymous, null, u.display_name) as author_display_name,
              if(c.is_anonymous, null, u.role) as author_role,
              c.author_id = ? as is_mine
         from feedback_comments c
         join users u on u.id = c.author_id
        where c.post_id = ?
        order by c.created_at, c.id`,
      [req.user.id, req.params.postId]
    );
    const comments = rows.map((row) => ({ ...row, anonymous: Boolean(row.anonymous), is_mine: Boolean(row.is_mine) }));
    res.json({ comments });
  } catch {
    res.status(500).json({ error: 'Could not get comments' });
  }
}
router.get('/:postId/comments', members, getComments);

// Deletes a comment on a feedback post. Allowed for the comment's author,
// or the class teacher for removing something inappropriate.
async function deleteComment(req, res) {
  try {
    const [rows] = await pool.execute(
      `select c.author_id
         from feedback_comments c
         join feedback_posts p on p.id = c.post_id
        where c.id = ? and c.post_id = ? and p.class_id = ?`,
      [req.params.commentId, req.params.postId, req.params.classId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Comment not found' });
    }
    if (Number(rows[0].author_id) !== Number(req.user.id) && req.classRole !== 'teacher') {
      return res.status(403).json({ error: 'Only the author or the class teacher can delete this' });
    }
    await pool.execute('delete from feedback_comments where id = ?', [req.params.commentId]);
    res.json({ deleted: true });
  } catch {
    res.status(500).json({ error: 'Could not delete comment' });
  }
}
router.delete('/:postId/comments/:commentId', members, deleteComment);

module.exports = router;
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: I made anonymous posts hide the author from everyone, including the teacher, and checked this in the tests. Each student gets one vote per post and can't vote on their own. Teachers can delete posts and comments that are inappropriate, but always comment by name.
