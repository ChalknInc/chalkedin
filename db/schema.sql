create table users (
  id            bigint generated always as identity primary key,
  username      text unique not null,
  password_hash text not null,
  role          text not null default 'student' check (role in ('student', 'teacher')),
  created_at    timestamptz not null default now()
);
