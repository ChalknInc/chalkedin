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
- Access to the team's PostgreSQL database (Supabase connection string)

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

3. Open `server/.env` and set `DATABASE_URL` to the team's Supabase connection string. Do not commit `.env`.

   `JWT_SECRET` can stay empty: the server generates one on first run and saves it to `server/.jwt-secret` (ignored by Git).

4. Create the database tables (first time only): open the Supabase SQL editor, paste in `db/schema.sql`, and run it.

## Running locally

Start the server and the client in two separate terminals.

Terminal 1, the server (runs on http://localhost:3000):

```bash
cd server
npm run dev
```

Terminal 2, the client (runs on http://localhost:5173):

```bash
cd client
npm run dev
```

Open http://localhost:5173. The page shows whether the client can reach the server and whether the server can reach the database.

## API

| Method | Route         | Description                                    |
| ------ | ------------- | ---------------------------------------------- |
| GET    | `/api/health` | Returns server status and database connection status |
| POST   | `/api/auth/register` | Creates an account and logs in. Body: `{ "username", "password" }` |
| POST   | `/api/auth/login`    | Logs in. Body: `{ "username", "password" }` |
| GET    | `/api/auth/me`       | Returns the logged-in user, or 401 if not logged in |
| POST   | `/api/auth/logout`   | Logs out (clears the login cookie) |
