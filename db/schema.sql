create table users (
  id            bigint generated always as identity primary key,
  username      text unique not null,
  password_hash text not null,
  role          text not null default 'student' check (role in ('student', 'teacher')),
  created_at    timestamptz not null default now()
);

create table classes (
  id         bigint generated always as identity primary key,
  name       text not null,
  teacher_id bigint not null references users(id),
  join_code  text unique not null,
  created_at timestamptz not null default now()
);
