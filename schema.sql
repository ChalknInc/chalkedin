create table users (
  id       bigint generated always as identity primary key,
  username text unique not null,
  password text not null
);
