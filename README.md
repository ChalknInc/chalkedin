# ChalkedIn

CS 35L group project. React client, Node.js/Express server, and a local MySQL database.

## Project structure

```
client/   React app (Vite)
server/   Express API
db/       SQL schema
scripts/  Project setup script
e2e/      End-to-end tests (Playwright)
```

## Architecture

![Component diagram of ChalkedIn](docs/diagrams/components.svg)

Component diagram (run-time view). The React web client calls the Express API server over HTTP with JSON and the login cookie (a JWT), and the server reads and writes the MySQL database. Made with the [SE Book UML Editor](https://tobiasduerschmid.github.io/SEBook/tools/uml-editor.html); the source is `docs/diagrams/components.archuml`.

### Joining a class

![Sequence diagram of a student joining a class](docs/diagrams/join-class-sequence.svg)

Sequence diagram of a student joining a class with a join code. The teacher gives the student the class's code, and the student enters it in `JoinClassForm`, which sends `POST /api/classes/join` through `api/classes.js`. On the server, `requireAuth` checks the login cookie (401 if there's no valid token) and `requireRole('student')` turns away teachers (403). The `joinClass` handler then looks the code up in MySQL (404 if no class has it) and adds the enrollment (409 if the student is already in the class). On 201 the form shows "You joined &lt;name&gt;." and the student's calendar (from `GET /api/classes/todo`) and class table reload; on an error it shows the server's message.

Made with the [SE Book UML Editor](https://tobiasduerschmid.github.io/SEBook/tools/uml-editor.html); the source is `docs/diagrams/components.archuml`. //Reviewed by claude opus 5.5 to ensure nothing is missed

## Prerequisites

- [Node.js](https://nodejs.org/) 20.19+ or 22.12+ (includes npm; check with `node -v`)
- [MySQL](https://dev.mysql.com/downloads/) 8.0.16+ running locally. On macOS: `brew install mysql`, then `brew services start mysql`

## Setup

1. Clone the repo:

   ```bash
   git clone https://github.com/ChalknInc/chalkedin.git
   cd chalkedin
   ```

2. Run the setup script. It installs the server and client dependencies, downloads the browser for the end-to-end tests and creates `server/.env`:

   ```bash
   npm run setup
   ```

3. Create the database and its tables:

   ```bash
   mysql -u root -e "create database chalkedin"
   mysql -u root chalkedin < db/schema.sql
   ```

   For windows-
   ```bash
   mysql -u root -p -e "create database chalkedin"
   mysql -u root -p chalkedin < db/schema.sql
   ```

   Each developer has their own local database. `db/schema.sql` is the source of truth for the tables.

   If your database was made before teacher codes were added, run the `create table teacher_codes` statement from `db/schema.sql` once to add it, then add the `teacher_active` column and keep your existing teachers active:
   ```bash
   mysql -u root chalkedin -e "alter table users add column teacher_active boolean not null default false after role; update users set teacher_active = true where role = 'teacher'"
   ```

   If your database was made before security questions were added, run this once to add the `security_answer_hash` column. Existing accounts never chose an answer, so it sets every one of them to `spider-man`:
   ```bash
   mysql -u root chalkedin < db/add-security-answer.sql
   ```

   To add dummy users, run `mysql -u root chalkedin < db/seed.sql`. Log in as a teacher with `ms_rivera` or a student with `alex_kim`; every dummy password is `password123` and every security answer is `spider-man`.

4. If your MySQL `root` user has a password, set it in `DATABASE_URL` in `server/.env`: `mysql://root:PASSWORD@127.0.0.1:3306/chalkedin`. Do not commit `.env`.

   `JWT_SECRET` can stay empty: the server generates one on first run and saves it to `server/.jwt-secret` (ignored by Git).

## Running locally

From the repo root, start the server (http://localhost:3000) and the client (http://localhost:5173) together:

```bash
npm run dev
```

Press Ctrl+C to stop both. Open http://localhost:5173 to use the app. It starts at the login page (`/login`), which links to the sign-up page (`/signup`).

To try the backend directly, open http://localhost:5173/api-tester. The page has a button and input fields for every backend endpoint, and shows each response. Logging in sets the login cookie for the other buttons.

## API

| Method | Route         | Description                                    |
| ------ | ------------- | ---------------------------------------------- |
| GET    | `/api/health` | Returns server status and database connection status |
| POST   | `/api/auth/register` | Creates an account and logs in. Body: `{ "username", "password", "role"?, "security_answer" }`. `security_answer` answers "Who is your childhood favorite superhero?" (required, up to 100 characters; capitals don't matter). Teachers start inactive (`teacher_active: false`) and can't use teacher routes until they use a teacher code. Username 3-30 letters, numbers, underscores, dots or hyphens (no spaces); password at least 8 characters with at least one capital letter, one number and one special character, and no spaces |
| POST   | `/api/auth/login`    | Logs in. Body: `{ "username", "password" }` |
| GET    | `/api/auth/me`       | Returns the logged-in user with `role` and `teacher_active`, or 401 if not logged in |
| POST   | `/api/auth/logout`   | Logs out (clears the login cookie) |
| GET    | `/api/auth/security-question` | Returns `{ question }`, the security question to show on the sign up and forgot password pages |
| POST   | `/api/auth/reset-password` | Resets a forgotten password. Body: `{ "username", "security_answer", "new_password" }`. Capitals in the answer don't matter. 401 if the username or answer is wrong (same error for both), 400 if a field is missing or the new password is too weak. Doesn't log in |
| POST   | `/api/teachers/activate` | Activates the logged-in teacher with a one-time code. Body: `{ "key" }`. Codes expire 24 hours after they are made. 403 for students, 404 if the code is invalid, used or expired, 409 if already active |
| POST   | `/api/teachers/codes` | Active teachers only. Creates a one-time teacher code and returns `{ code }`. 403 if not an active teacher |
| POST   | `/api/classes`       | Active teachers only. Creates a class and returns it with a join code. Body: `{ "name" }`, up to 100 characters |
| GET    | `/api/classes`       | Gets the classes the user teaches |
| GET    | `/api/classes/enrolled` | Gets the classes the user is enrolled in |
| GET    | `/api/classes/todo`  | Students only. Gets every assignment in the student's classes, soonest due first (no due date last), each with a `status`: `graded`, `submitted`, `missing` (past due, not turned in) or `to_do` |
| POST   | `/api/classes/join`  | Students only. Joins a class with its join code. Body: `{ "join_code" }`. 404 if no class has that code, 409 if already in it |
| GET    | `/api/classes/:classId` | Members only. Gets a class, its teacher and the user's role in it |
| PUT    | `/api/classes/:classId` | Role restricted to class teacher. Renames the class. Body: `{ "name" }`, up to 100 characters. 409 if you already have a class with that name |
| DELETE | `/api/classes/:classId` | Role restricted to class teacher. Deletes the class. 409 if it still has students or content |
| DELETE | `/api/classes/:classId/enrollment` | Role restricted to class students. Leaves the class |
| POST   | `/api/classes/:classId/students` | Role restricted to class teacher. Adds a student. Body: `{ "username" }`. 404 if no student has that username, 409 if they're already in the class |
| GET    | `/api/classes/:classId/students` | Role restricted to class teacher. Gets the class's students |
| GET    | `/api/classes/:classId/students/search?q=` | Role restricted to class teacher. Searches students by username or display name. `q` is required, up to 100 characters |
| DELETE | `/api/classes/:classId/students/:studentId` | Role restricted to class teacher. Removes a student from the class and its study groups (ownership passes on; empty student-made groups are deleted). Their submissions and grades are kept |
| GET    | `/api/classes/:classId/search?q=` | Members only. Searches the class's assignments, announcements and feedback posts. `q` is required, up to 100 characters. Anonymous posts never show who wrote them |
| POST   | `/api/classes/:classId/assignments` | Role restricted to class teacher. Creates an assignment. Body: `{ "title", "description"?, "due_date"?, "points_possible"? }`. Title up to 200 characters, description up to 5000, points a whole number from 1 to 10000 (default 100) |
| GET    | `/api/classes/:classId/assignments` | Members only. Gets the class's assignments, soonest due first; ones with no due date come last |
| GET    | `/api/classes/:classId/assignments/:assignmentId` | Members only. Gets one assignment |
| PUT    | `/api/classes/:classId/assignments/:assignmentId` | Role restricted to class teacher. Edits an assignment; only the fields sent change. Same body and checks as creating; `""` or `null` clears the description or due date. A due date that has passed can be resent unchanged. 409 if the new `points_possible` is below a score already given |
| DELETE | `/api/classes/:classId/assignments/:assignmentId` | Role restricted to class teacher. Deletes an assignment. 409 if any student has submitted it |
| POST   | `/api/classes/:classId/announcements` | Role restricted to class teacher. Posts an announcement to the whole class. Body: `{ "title"?, "body" }`. Title up to 200 characters, body up to 5000 |
| GET    | `/api/classes/:classId/announcements` | Members only. Gets the class's announcements and who posted them, newest first. `updated_at` is set once an announcement is edited |
| PUT    | `/api/classes/:classId/announcements/:announcementId` | Role restricted to class teacher. Edits an announcement; only the fields sent change. `""` or `null` clears the title |
| DELETE | `/api/classes/:classId/announcements/:announcementId` | Role restricted to class teacher. Deletes an announcement |
| PUT    | `/api/classes/:classId/assignments/:assignmentId/submission` | Enrolled students only. Saves their text. Body: `{ "text" }`. Returns 403 after the due date and 409 once the work is graded |
| GET    | `/api/classes/:classId/my-submissions` | Members only. Gets the user's own submissions and grades |
| GET    | `/api/classes/:classId/assignments/:assignmentId/submissions` | Role restricted to class teacher. Gets every submission for an assignment |
| PUT    | `/api/classes/:classId/assignments/:assignmentId/submissions/:submissionId/grade` | Role restricted to class teacher. Saves a grade. Body: `{ "score", "feedback"? }`, with score from 0 to the points possible. Returns 404 if there's no such submission |
| GET    | `/api/classes/:classId/gradebook` | Role restricted to class teacher. Gets each student's `submitted`, `graded` and `missing` counts and `average_percent` (their average grade as a percentage, or null if nothing is graded) |
| GET    | `/api/auth/profile`  | Gets the logged-in user's profile |
| PUT    | `/api/auth/profile`  | Saves the logged-in user's profile. Only the fields sent change; `""` or `null` clears one. Body: `{ "display_name"?, "bio"?, "pronouns"?, "grade"?, "school"? }` |
| GET    | `/api/auth/profile/:userId` | Gets another user's profile. Only for yourself or someone you share a class with; otherwise 404 |
| POST   | `/api/classes/:classId/feedback` | Role restricted to class students. Posts feedback to the class's feedback board. Body: `{ "body", "anonymous"? }`. Body up to 2000 characters; `anonymous` is `true` or `false` (default) |
| GET    | `/api/classes/:classId/feedback?sort=` | Members only. Gets the feedback board with vote totals, the user's own vote (`my_vote`), comment counts and `is_mine`. `sort` is `new` (default) or `top`. Anonymous posts never show who wrote them, not even to the teacher |
| DELETE | `/api/classes/:classId/feedback/:postId` | The post's author or the class teacher. Deletes the post with its votes and comments |
| PUT    | `/api/classes/:classId/feedback/:postId/vote` | Role restricted to class students, not on their own post. Body: `{ "value" }`: `1` upvote, `-1` downvote, `0` removes the vote |
| POST   | `/api/classes/:classId/feedback/:postId/comments` | Members only. Comments on a feedback post. Body: `{ "body", "anonymous"? }`. Body up to 1000 characters; only students can comment anonymously |
| GET    | `/api/classes/:classId/feedback/:postId/comments` | Members only. Gets a post's comments, oldest first, with each named author's role. Anonymous comments never show who wrote them |
| DELETE | `/api/classes/:classId/feedback/:postId/comments/:commentId` | The comment's author or the class teacher. Deletes a comment |
| POST   | `/api/classes/:classId/study-groups` | Class students and the class teacher. Creates a study group. Body: `{ "name", "description"?, "max_members"? }`. Name up to 100 characters (unique in the class), description up to 500, `max_members` 2 to 50 or left out for no limit. The creator owns the group, and a student creator joins automatically; groups the teacher makes are locked (see below) |
| GET    | `/api/classes/:classId/study-groups` | Members only. Gets the class's study groups with `member_count`, `is_full`, `is_member`, `teacher_made` and the owner's name |
| GET    | `/api/classes/:classId/study-groups/:groupId` | Members only. Gets a study group and its members |
| DELETE | `/api/classes/:classId/study-groups/:groupId` | The group's owner or the class teacher. Deletes the group |
| POST   | `/api/classes/:classId/study-groups/:groupId/join` | Role restricted to class students. Joins a group. 409 if it's full or you're already in it; 403 for teacher-made groups |
| POST   | `/api/classes/:classId/study-groups/:groupId/leave` | Role restricted to class students. Leaves a group; the group is deleted if you were the last member. If you owned it, the member who joined earliest becomes the owner. 403 for teacher-made groups |
| POST   | `/api/classes/:classId/study-groups/:groupId/members` | Role restricted to class teacher. Assigns a student in the class to any group. Body: `{ "username" }`. 409 if the group is full |
| DELETE | `/api/classes/:classId/study-groups/:groupId/members/:userId` | Role restricted to class teacher. Removes a student from a group. A teacher-made group stays even if it becomes empty; a student-made group works like leaving (deleted once empty, ownership passes on) |

## Tests

Server tests run from `server/`:

```bash
npm test
```

These run against the real database in `DATABASE_URL`, using randomly generated test usernames and cleaning up after themselves.

Client tests run from `client/`:

```bash
npm test
```

These use Vitest and React Testing Library. They fake the server's responses, so they don't need the database or `npm run dev`. `npm test` reruns them whenever you save a file; use `npm test -- --run` to run them once.

End-to-end tests run from the repo root and live in `e2e/`. They use Playwright: a real browser clicks through the app, which talks to the real server and your local database. `npm run setup` downloads the browser; if you set up before that, download it once:

```bash
npx playwright install chromium
```

Then, with MySQL running, `server/.env` set up and the dummy users from `db/seed.sql` loaded:

```bash
npm run test:e2e
```

This starts the server and the client, or uses them if `npm run dev` is already running. The tests delete everything they create afterwards.

- `npm run test:e2e -- --headed` shows the browser while the tests run.
- `npm run test:e2e -- --ui` lets you step through each action.

The tests:

- `e2e/teacher-onboarding.spec.js` signs up a new teacher, checks that a wrong teacher code is refused, activates the account with a real code, creates a class and checks its join code.
- `e2e/student-onboarding.spec.js` signs up a new student, sets up their profile, joins a class made by the dummy teacher `ms_rivera`, submits an assignment and opens their grades.
