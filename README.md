# ChalkedIn

CS 35L group project. React client, Node.js/Express server, and a PostgreSQL database (hosted on Supabase).

## Project structure

```
client/   React app (Vite)
server/   Express API
db/       SQL schema
scripts/  Project setup script
```

## Prerequisites

- [Node.js](https://nodejs.org/) 20.19+ or 22.12+ (includes npm; check with `node -v`)
- A Supabase account invited to the team project, and the database connection string (ask a team lead for both — never commit it to the repo)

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

3. Ask a team lead for the Supabase connection string (and to be added to the Supabase project, under Project Settings → Team). Open `server/.env` and set `DATABASE_URL` to it. Do not commit `.env`.

   If your password has special characters, they need to be [URL-encoded](https://developer.mozilla.org/en-US/docs/Glossary/Percent-encoding) in the connection string (for example `@` becomes `%40`), or the connection will fail to parse.

   `JWT_SECRET` can stay empty: the server generates one on first run and saves it to `server/.jwt-secret` (ignored by Git).

4. The database tables already exist in the shared Supabase project — you don't need to run `db/schema.sql` yourself. It's kept in the repo as the source of truth for the schema; if you change it, also apply the matching change in the Supabase SQL editor and tell the team.

## Running locally

From the repo root, start the server (http://localhost:3000) and the client (http://localhost:5173) together:

```bash
npm run dev
```

Press Ctrl+C to stop both. Open http://localhost:5173. The page shows whether the client can reach the server and whether the server can reach the database.

## API

| Method | Route         | Description                                    |
| ------ | ------------- | ---------------------------------------------- |
| GET    | `/api/health` | Returns server status and database connection status |
| POST   | `/api/auth/register` | Creates an account and logs in. Body: `{ "username", "password" }` |
| POST   | `/api/auth/login`    | Logs in. Body: `{ "username", "password" }` |
| GET    | `/api/auth/me`       | Returns the logged-in user, or 401 if not logged in |
| POST   | `/api/auth/logout`   | Logs out (clears the login cookie) |
| POST   | `/api/classes`       | Teacher only. Creates a class and returns it with a join code. Body: `{ "name" }` |
| GET    | `/api/classes`       | Returns the logged-in teacher's classes |

## Tests

Run from `server/`:

```bash
npm test
```

These run against the real database in `DATABASE_URL`, using randomly generated test usernames and cleaning up after themselves.
