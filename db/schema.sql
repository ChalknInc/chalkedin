create table users (
  id            bigint auto_increment primary key,
  username      varchar(30) not null unique,
  password_hash varchar(255) not null,
  -- Answer to "Who is your childhood favorite superhero?", used to reset a forgotten password.
  -- Trimmed and lowercased before hashing, so capitals don't matter. Sign up requires it;
  -- the column allows null only so older code that doesn't send an answer still works.
  security_answer_hash varchar(255),
  role          enum('student', 'teacher') not null default 'student',
  -- Teachers start inactive and can't use teacher routes until they use a teacher code.
  teacher_active boolean not null default false,
  display_name  varchar(100),
  bio           text,
  pronouns      varchar(30),
  grade         varchar(30),
  school        varchar(100),
  created_at    datetime not null default current_timestamp
);

create table classes (
  id         bigint auto_increment primary key,
  name       varchar(100) not null,
  teacher_id bigint not null,
  join_code  char(8) not null unique,
  created_at datetime not null default current_timestamp,
  unique (teacher_id, name),
  foreign key (teacher_id) references users(id)
);

-- Which students belong to which class.
create table enrollments (
  class_id    bigint not null,
  student_id  bigint not null,
  enrolled_at datetime not null default current_timestamp,
  primary key (class_id, student_id),
  foreign key (class_id) references classes(id),
  foreign key (student_id) references users(id)
);

create table assignments (
  id              bigint auto_increment primary key,
  class_id        bigint not null,
  title           varchar(200) not null,
  description     text,
  due_date        datetime,
  points_possible int not null default 100 check (points_possible between 1 and 10000),
  created_at      datetime not null default current_timestamp,
  foreign key (class_id) references classes(id)
);

-- One row per student per assignment. Resubmitting overwrites the text until
-- the work is graded. score and graded_at are always set together.
create table submissions (
  id            bigint auto_increment primary key,
  assignment_id bigint not null,
  student_id    bigint not null,
  text          mediumtext not null,
  submitted_at  datetime not null default current_timestamp,
  score         decimal(7, 2) check (score >= 0),
  feedback      text,
  graded_at     datetime,
  unique (assignment_id, student_id),
  check ((score is null) = (graded_at is null)),
  foreign key (assignment_id) references assignments(id),
  foreign key (student_id) references users(id)
);

-- [GenAI Use] Prompt: "For the SQL table scheme, the future prospect of the tables should have the capability to store data for posting assignments to the class/students, student commenting on posts like assignments or sending private comments, a feedback chatbox to give feedback to the professor (being able to send anonymously or not and other upvoting it and being able to comment), study groups for the students, and profile building for students and teachers. Using the requirements document, create tables for each feature for data storage."
-- [GenAI Use] LLM Response Start
-- Posts from the teacher to the whole class. The title is optional.
-- updated_at is set when the post is edited, so it stays null until then.
create table announcements (
  id         bigint auto_increment primary key,
  class_id   bigint not null,
  author_id  bigint not null,
  title      varchar(200),
  body       text not null,
  created_at datetime not null default current_timestamp,
  updated_at datetime,
  foreign key (class_id) references classes(id),
  foreign key (author_id) references users(id)
);

-- Feedback students post on their class's feedback board. When is_anonymous is
-- set, the API never shows who wrote it, not even to the teacher. author_id is
-- still stored so authors can delete their own posts and can't vote on them.
create table feedback_posts (
  id           bigint auto_increment primary key,
  class_id     bigint not null,
  author_id    bigint not null,
  is_anonymous boolean not null default false,
  body         text not null,
  created_at   datetime not null default current_timestamp,
  foreign key (class_id) references classes(id),
  foreign key (author_id) references users(id)
);

-- One vote per student per post: 1 is an upvote, -1 a downvote.
create table feedback_votes (
  post_id  bigint not null,
  voter_id bigint not null,
  value    tinyint not null check (value in (-1, 1)),
  primary key (post_id, voter_id),
  foreign key (post_id) references feedback_posts(id),
  foreign key (voter_id) references users(id)
);

-- Comments on a feedback post. Anonymous comments work like anonymous posts.
create table feedback_comments (
  id           bigint auto_increment primary key,
  post_id      bigint not null,
  author_id    bigint not null,
  is_anonymous boolean not null default false,
  body         text not null,
  created_at   datetime not null default current_timestamp,
  foreign key (post_id) references feedback_posts(id),
  foreign key (author_id) references users(id)
);

-- Study groups that students make in a class, or that the class teacher makes to
-- assign students. Whoever creates a group owns it. When a student owner leaves, the
-- member who joined earliest becomes the owner. A group is teacher-made when its
-- owner teaches the class; those are locked, so only the teacher adds or removes members.
-- max_members is chosen by the creator; null means no limit.
create table study_groups (
  id          bigint auto_increment primary key,
  class_id    bigint not null,
  owner_id    bigint not null,
  name        varchar(100) not null,
  description varchar(500),
  max_members int check (max_members between 2 and 50),
  created_at  datetime not null default current_timestamp,
  unique (class_id, name),
  foreign key (class_id) references classes(id),
  foreign key (owner_id) references users(id)
);

-- Which students are in which study group. A student can be in several groups.
create table study_group_members (
  group_id   bigint not null,
  student_id bigint not null,
  joined_at  datetime not null default current_timestamp,
  primary key (group_id, student_id),
  foreign key (group_id) references study_groups(id),
  foreign key (student_id) references users(id)
);
-- [GenAI Use] LLM Response End
-- [GenAI Use] Reflection: I checked each table against the rules I set for these features: one vote per student per post, one membership per student per group, and foreign keys so rows can't point at missing classes or users. The profile columns on users (display_name to school) are also mine. Boris wrote the tables above this one.

-- One-time codes that turn an account into a teacher. used_by is null until a code is used.
create table teacher_codes (
  code       varchar(8) primary key,
  used_by    bigint unique,
  used_at    datetime,
  created_at datetime not null default current_timestamp,
  foreign key (used_by) references users(id)
);
