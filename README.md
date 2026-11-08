# ChalkedIn

CS 35L group project. React client, Node.js/Express server, and a local MySQL database.

## Project structure

```
client/   React app (Vite)
server/   Express API
db/       SQL schema
scripts/  Project setup script
```

## Prerequisites

- [Node.js](https://nodejs.org/) 20.19+ or 22.12+ (includes npm; check with `node -v`)
- [MySQL](https://dev.mysql.com/downloads/) 8.0.16+ running locally. On macOS: `brew install mysql`, then `brew services start mysql`

## Setup

1. Clone the repo:

   ```bash
   git clone https://github.com/ChalknInc/chalkedin.git
   cd chalkedin
   ```

2. Run the setup script. It installs the server and client dependencies and creates `server/.env`:

   ```bash
   npm run setup
   ```

3. Create the database and its tables:

   ```bash
   mysql -u root -e "create database chalkedin"
   mysql -u root chalkedin < db/schema.sql
   ```

   Each developer has their own local database. `db/schema.sql` is the source of truth for the tables.

   To add dummy users, run `mysql -u root chalkedin < db/seed.sql`. Log in as a teacher with `ms_rivera` or a student with `alex_kim`; every dummy password is `password123`.

4. If your MySQL `root` user has a password, set it in `DATABASE_URL` in `server/.env`: `mysql://root:PASSWORD@127.0.0.1:3306/chalkedin`. Do not commit `.env`.

   `JWT_SECRET` can stay empty: the server generates one on first run and saves it to `server/.jwt-secret` (ignored by Git).

## Running locally

From the repo root, start the server (http://localhost:3000) and the client (http://localhost:5173) together:

```bash
npm run dev
```

Press Ctrl+C to stop both. Open http://localhost:5173. The page has a button and input fields for every backend endpoint, and shows each response. Logging in sets the login cookie for the other buttons.

## API

| Method | Route         | Description                                    |
| ------ | ------------- | ---------------------------------------------- |
| GET    | `/api/health` | Returns server status and database connection status |
| POST   | `/api/auth/register` | Creates an account and logs in. Body: `{ "username", "password" }` |
| POST   | `/api/auth/login`    | Logs in. Body: `{ "username", "password" }` |
| GET    | `/api/auth/me`       | Returns the logged-in user, or 401 if not logged in |
| POST   | `/api/auth/logout`   | Logs out (clears the login cookie) |
| POST   | `/api/classes`       | Teacher only. Creates a class and returns it with a join code. Body: `{ "name" }` |
| GET    | `/api/classes`       | Gets the classes the user teaches |
| GET    | `/api/classes/enrolled` | Gets the classes the user is enrolled in |
| GET    | `/api/classes/:classId` | Members only. Gets a class, its teacher and the user's role in it |
| POST   | `/api/classes/:classId/students` | Role restricted to class teacher. Adds a student. Body: `{ "username" }`. Returns `{ "added" }`: 0 if there's no such student |
| GET    | `/api/classes/:classId/students` | Role restricted to class teacher. Gets the class's students |
| GET    | `/api/classes/:classId/students/search?q=` | Role restricted to class teacher. Searches students by username or display name |
| POST   | `/api/classes/:classId/assignments` | Role restricted to class teacher. Creates an assignment. Body: `{ "title", "description"?, "due_date"?, "points_possible"? }` |
| GET    | `/api/classes/:classId/assignments` | Members only. Gets the class's assignments |
| GET    | `/api/auth/profile`  | Gets the logged-in user's profile |
| PUT    | `/api/auth/profile`  | Saves the logged-in user's profile. Only the fields sent change; `""` or `null` clears one. Body: `{ "display_name"?, "bio"?, "pronouns"?, "grade"?, "school"? }` |
| GET    | `/api/auth/profile/:userId` | Gets another user's profile. Only for yourself or someone you share a class with; otherwise 404 |
| POST   | `/api/classes/:classId/study-groups` | Class students and the class teacher. Creates a study group. Body: `{ "name", "description"?, "max_members"? }`. Name up to 100 characters (unique in the class), description up to 500, `max_members` 2 to 50 or left out for no limit. A student creator joins automatically; groups the teacher makes are locked (see below) |
| GET    | `/api/classes/:classId/study-groups` | Members only. Gets the class's study groups with `member_count`, `is_full`, `is_member` and `teacher_made` |
| GET    | `/api/classes/:classId/study-groups/:groupId` | Members only. Gets a study group and its members |
| DELETE | `/api/classes/:classId/study-groups/:groupId` | The group's creator or the class teacher. Deletes the group |
| POST   | `/api/classes/:classId/study-groups/:groupId/join` | Role restricted to class students. Joins a group. 409 if it's full or you're already in it; 403 for teacher-made groups |
| POST   | `/api/classes/:classId/study-groups/:groupId/leave` | Role restricted to class students. Leaves a group; the group is deleted if you were the last member. 403 for teacher-made groups |
| POST   | `/api/classes/:classId/study-groups/:groupId/members` | Role restricted to class teacher. Assigns a student in the class to any group. Body: `{ "username" }`. 409 if the group is full |
| DELETE | `/api/classes/:classId/study-groups/:groupId/members/:userId` | Role restricted to class teacher. Removes a student from a group; the group stays even if it becomes empty |

## Tests

Run from `server/`:

```bash
npm test
```

These run against the real database in `DATABASE_URL`, using randomly generated test usernames and cleaning up after themselves.
