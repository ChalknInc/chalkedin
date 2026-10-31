create table users (
  id            bigint generated always as identity primary key,
  username      text unique not null,
  password_hash text not null,
  created_at    timestamptz not null default now()
);
