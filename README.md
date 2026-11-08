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
| POST   | `/api/classes/:classId/assignments` | Role restricted to class teacher. Creates an assignment. Body: `{ "title", "description"?, "due_date"?, "points_possible"? }`. Title up to 200 characters, description up to 5000, points a whole number from 1 to 10000 (default 100) |
| GET    | `/api/classes/:classId/assignments` | Members only. Gets the class's assignments, soonest due first; ones with no due date come last |
| GET    | `/api/classes/:classId/assignments/:assignmentId` | Members only. Gets one assignment |
| PUT    | `/api/classes/:classId/assignments/:assignmentId` | Role restricted to class teacher. Edits an assignment; only the fields sent change. Same body and checks as creating; `""` or `null` clears the description or due date |
| DELETE | `/api/classes/:classId/assignments/:assignmentId` | Role restricted to class teacher. Deletes an assignment. 409 if any student has submitted it |
| POST   | `/api/classes/:classId/announcements` | Role restricted to class teacher. Posts an announcement to the whole class. Body: `{ "title"?, "body" }`. Title up to 200 characters, body up to 5000 |
| GET    | `/api/classes/:classId/announcements` | Members only. Gets the class's announcements and who posted them, newest first. `updated_at` is set once an announcement is edited |
| PUT    | `/api/classes/:classId/announcements/:announcementId` | Role restricted to class teacher. Edits an announcement; only the fields sent change. `""` or `null` clears the title |
| DELETE | `/api/classes/:classId/announcements/:announcementId` | Role restricted to class teacher. Deletes an announcement |
| GET    | `/api/auth/profile`  | Gets the logged-in user's profile |
| PUT    | `/api/auth/profile`  | Saves the logged-in user's profile. Body: `{ "display_name"?, "bio"? }` |

## Tests

Run from `server/`:

```bash
npm test
```

These run against the real database in `DATABASE_URL`, using randomly generated test usernames and cleaning up after themselves.
