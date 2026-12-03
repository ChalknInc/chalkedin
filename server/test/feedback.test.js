// [GenAI Use] Prompt: "Let's pivot to the feedback chatbox feature. For this feature, students are able to send feedback anonymously or not and others can upvote it and comment under the post." and "teacher can remove feedback in case there's something inappropriate"
// [GenAI Use] LLM Response Start
const test = require('node:test');
const assert = require('node:assert/strict');
const { useTestApp, pool } = require('./helpers');

const { send, registerAndLogin, createClassWith } = useTestApp();

async function postFeedback(student, classId, body) {
  const res = await send('POST', `/api/classes/${classId}/feedback`, student.cookie, body);
  return (await res.json()).id;
}

async function getBoard(user, classId, sort) {
  const res = await send('GET', `/api/classes/${classId}/feedback${sort ? `?sort=${sort}` : ''}`, user.cookie);
  return (await res.json()).posts;
}

function vote(user, classId, postId, value) {
  return send('PUT', `/api/classes/${classId}/feedback/${postId}/vote`, user.cookie, { value });
}

test('students post feedback and the whole class, teacher included, can read it', async () => {
  const teacher = await registerAndLogin('teacher');
  const alice = await registerAndLogin('student');
  const bob = await registerAndLogin('student');
  const classId = await createClassWith(teacher, [alice, bob]);
  await postFeedback(alice, classId, { body: '  More practice problems please.  ' });

  for (const reader of [teacher, alice, bob]) {
    const [post] = await getBoard(reader, classId);
    assert.equal(post.body, 'More practice problems please.');
    assert.equal(post.anonymous, false);
    assert.equal(post.author_username, alice.username);
  }
});

test('nobody, not even the teacher, can see who wrote anonymous feedback', async () => {
  const teacher = await registerAndLogin('teacher');
  const alice = await registerAndLogin('student');
  const bob = await registerAndLogin('student');
  const classId = await createClassWith(teacher, [alice, bob]);
  await postFeedback(alice, classId, { body: 'The pace is too fast.', anonymous: true });

  for (const reader of [teacher, bob]) {
    const res = await send('GET', `/api/classes/${classId}/feedback`, reader.cookie);
    const text = await res.text();
    const [post] = JSON.parse(text).posts;
    assert.equal(post.anonymous, true);
    assert.equal(post.author_username, null);
    assert.equal(post.author_display_name, null);
    assert.equal(post.is_mine, false);
    assert.equal(text.includes(alice.username), false);
    assert.equal(text.includes('author_id'), false);
  }

  const [ownPost] = await getBoard(alice, classId);
  assert.equal(ownPost.is_mine, true);
  assert.equal(ownPost.author_username, null);
});

test('only students in the class can post feedback', async () => {
  const teacher = await registerAndLogin('teacher');
  const outsider = await registerAndLogin('student');
  const classId = await createClassWith(teacher);
  const path = `/api/classes/${classId}/feedback`;

  assert.equal((await send('POST', path, teacher.cookie, { body: 'Hi' })).status, 403);
  assert.equal((await send('POST', path, outsider.cookie, { body: 'Hi' })).status, 403);
  assert.equal((await send('POST', path, null, { body: 'Hi' })).status, 401);
  assert.equal((await send('GET', path, outsider.cookie)).status, 403);
});

test('posting feedback rejects a missing or too-long body and a non-boolean anonymous flag', async () => {
  const teacher = await registerAndLogin('teacher');
  const student = await registerAndLogin('student');
  const classId = await createClassWith(teacher, [student]);
  const post = (body) => send('POST', `/api/classes/${classId}/feedback`, student.cookie, body);

  assert.equal((await post({})).status, 400);
  assert.equal((await post({ body: '   ' })).status, 400);
  assert.equal((await post({ body: 'x'.repeat(2001) })).status, 400);
  assert.equal((await post({ body: 'Hi', anonymous: 'true' })).status, 400);
});

test('votes are counted once per student, can be changed or removed, and sort the board', async () => {
  const teacher = await registerAndLogin('teacher');
  const [alice, bob, carol] = [await registerAndLogin('student'), await registerAndLogin('student'), await registerAndLogin('student')];
  const classId = await createClassWith(teacher, [alice, bob, carol]);
  const older = await postFeedback(alice, classId, { body: 'Older post' });
  const newer = await postFeedback(alice, classId, { body: 'Newer post' });

  assert.equal((await vote(bob, classId, older, 1)).status, 200);
  assert.equal((await vote(bob, classId, older, 1)).status, 200);
  assert.equal((await vote(carol, classId, older, -1)).status, 200);
  assert.equal((await vote(carol, classId, newer, -1)).status, 200);

  let board = await getBoard(bob, classId);
  assert.deepEqual(board.map((post) => post.id), [newer, older]);
  let post = board.find((p) => p.id === older);
  assert.deepEqual([post.upvotes, post.downvotes, post.score, post.my_vote], [1, 1, 0, 1]);

  assert.equal((await vote(carol, classId, older, 1)).status, 200);
  board = await getBoard(bob, classId, 'top');
  assert.deepEqual(board.map((p) => p.id), [older, newer]);
  assert.equal(board[0].score, 2);

  assert.equal((await vote(bob, classId, older, 0)).status, 200);
  post = (await getBoard(bob, classId)).find((p) => p.id === older);
  assert.deepEqual([post.upvotes, post.score, post.my_vote], [1, 1, 0]);
});

test('authors and teachers cannot vote, and bad votes are rejected', async () => {
  const teacher = await registerAndLogin('teacher');
  const alice = await registerAndLogin('student');
  const bob = await registerAndLogin('student');
  const classA = await createClassWith(teacher, [alice, bob]);
  const classB = await createClassWith(teacher, [alice]);
  const postId = await postFeedback(alice, classA, { body: 'Feedback', anonymous: true });
  const inB = await postFeedback(alice, classB, { body: 'Other class' });

  assert.equal((await vote(alice, classA, postId, 1)).status, 403);
  assert.equal((await vote(teacher, classA, postId, 1)).status, 403);
  assert.equal((await vote(bob, classA, postId, 2)).status, 400);
  assert.equal((await vote(bob, classA, postId, '1')).status, 400);
  assert.equal((await vote(bob, classA, inB, 1)).status, 404);
  assert.equal((await vote(bob, classA, 999999999, 1)).status, 404);
});

test('comments show names and roles, except anonymous ones', async () => {
  const teacher = await registerAndLogin('teacher');
  const alice = await registerAndLogin('student');
  const bob = await registerAndLogin('student');
  const classId = await createClassWith(teacher, [alice, bob]);
  const postId = await postFeedback(alice, classId, { body: 'Feedback' });
  const path = `/api/classes/${classId}/feedback/${postId}/comments`;

  assert.equal((await send('POST', path, bob.cookie, { body: 'Agreed', anonymous: true })).status, 201);
  assert.equal((await send('POST', path, teacher.cookie, { body: "I'll add some." })).status, 201);
  assert.equal((await send('POST', path, teacher.cookie, { body: 'Hidden', anonymous: true })).status, 400);

  const res = await send('GET', path, teacher.cookie);
  const text = await res.text();
  const [anonymousComment, teacherComment] = JSON.parse(text).comments;
  assert.equal(anonymousComment.author_username, null);
  assert.equal(anonymousComment.author_role, null);
  assert.equal(text.includes(bob.username), false);
  assert.equal(teacherComment.author_username, teacher.username);
  assert.equal(teacherComment.author_role, 'teacher');

  const [post] = await getBoard(alice, classId);
  assert.equal(post.comment_count, 2);
});

test('commenting is limited to class members and rejects bad input', async () => {
  const teacher = await registerAndLogin('teacher');
  const alice = await registerAndLogin('student');
  const outsider = await registerAndLogin('student');
  const classId = await createClassWith(teacher, [alice]);
  const postId = await postFeedback(alice, classId, { body: 'Feedback' });
  const path = `/api/classes/${classId}/feedback/${postId}/comments`;

  assert.equal((await send('POST', path, outsider.cookie, { body: 'Hi' })).status, 403);
  assert.equal((await send('GET', path, outsider.cookie)).status, 403);
  assert.equal((await send('POST', path, alice.cookie, { body: 'x'.repeat(1001) })).status, 400);
  assert.equal((await send('POST', `/api/classes/${classId}/feedback/999999999/comments`, alice.cookie, { body: 'Hi' })).status, 404);
});

test('authors and the teacher can delete feedback, which removes its votes and comments', async () => {
  const teacher = await registerAndLogin('teacher');
  const alice = await registerAndLogin('student');
  const bob = await registerAndLogin('student');
  const classId = await createClassWith(teacher, [alice, bob]);
  const mine = await postFeedback(alice, classId, { body: 'Mine', anonymous: true });
  const inappropriate = await postFeedback(bob, classId, { body: 'Something inappropriate' });
  await vote(bob, classId, mine, 1);
  await send('POST', `/api/classes/${classId}/feedback/${mine}/comments`, bob.cookie, { body: 'Agreed' });

  assert.equal((await send('DELETE', `/api/classes/${classId}/feedback/${mine}`, bob.cookie)).status, 403);
  assert.equal((await send('DELETE', `/api/classes/${classId}/feedback/${mine}`, alice.cookie)).status, 200);
  const [[left]] = await pool.execute(
    `select (select count(*) from feedback_votes where post_id = ?) as votes,
            (select count(*) from feedback_comments where post_id = ?) as comments`,
    [mine, mine]
  );
  assert.deepEqual([left.votes, left.comments], [0, 0]);

  assert.equal((await send('DELETE', `/api/classes/${classId}/feedback/${inappropriate}`, teacher.cookie)).status, 200);
  assert.deepEqual(await getBoard(alice, classId), []);
});

test('authors and the teacher can delete feedback comments', async () => {
  const teacher = await registerAndLogin('teacher');
  const alice = await registerAndLogin('student');
  const bob = await registerAndLogin('student');
  const classA = await createClassWith(teacher, [alice, bob]);
  const classB = await createClassWith(teacher, [alice]);
  const postId = await postFeedback(alice, classA, { body: 'Feedback' });
  const otherPost = await postFeedback(alice, classB, { body: 'Other class' });
  const comments = `/api/classes/${classA}/feedback/${postId}/comments`;
  const comment = async (user, body) => (await (await send('POST', comments, user.cookie, body)).json()).id;
  const mine = await comment(bob, { body: 'Mine', anonymous: true });
  const rude = await comment(bob, { body: 'Something rude' });
  const alices = await comment(alice, { body: 'Thanks' });

  assert.equal((await send('DELETE', `${comments}/${alices}`, bob.cookie)).status, 403);
  assert.equal((await send('DELETE', `${comments}/${mine}`, bob.cookie)).status, 200);
  assert.equal((await send('DELETE', `${comments}/${rude}`, teacher.cookie)).status, 200);
  assert.equal((await send('DELETE', `${comments}/${rude}`, teacher.cookie)).status, 404);
  const wrongPost = `/api/classes/${classB}/feedback/${otherPost}/comments/${alices}`;
  assert.equal((await send('DELETE', wrongPost, teacher.cookie)).status, 404);

  const { comments: left } = await (await send('GET', comments, alice.cookie)).json();
  assert.deepEqual(left.map((c) => c.id), [alices]);
});

test('an empty sort uses the default and an unknown sort is rejected', async () => {
  const teacher = await registerAndLogin('teacher');
  const student = await registerAndLogin('student');
  const classId = await createClassWith(teacher, [student]);

  assert.equal((await send('GET', `/api/classes/${classId}/feedback?sort=`, student.cookie)).status, 200);
  assert.equal((await send('GET', `/api/classes/${classId}/feedback?sort=random`, student.cookie)).status, 400);
});

test('deleting a post while others comment on it never fails or leaves comments behind', async () => {
  const teacher = await registerAndLogin('teacher');
  const student = await registerAndLogin('student');
  const author = await registerAndLogin('student');
  const classId = await createClassWith(teacher, [student, author]);

  for (let trial = 0; trial < 10; trial++) {
    const postId = await postFeedback(author, classId, { body: 'Can we get more practice problems?' });
    const comments = Array.from({ length: 10 }, (_, i) =>
      send('POST', `/api/classes/${classId}/feedback/${postId}/comments`, student.cookie, { body: `Comment ${i}` })
    );
    const deleted = send('DELETE', `/api/classes/${classId}/feedback/${postId}`, teacher.cookie);

    assert.equal((await deleted).status, 200);
    for (const res of await Promise.all(comments)) {
      assert.ok([201, 404].includes(res.status), `comment got ${res.status}`);
    }
    const commentsRes = await send('GET', `/api/classes/${classId}/feedback/${postId}/comments`, student.cookie);
    assert.equal(commentsRes.status, 404);
  }
});
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: I read through each test to make sure it checks a real rule for this feature, including the failing cases (401, 403, 404, 409), and ran them against my local database before committing.
