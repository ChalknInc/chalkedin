# ChalkedIn

CS 35L group project. React client, Node.js/Express server, and a PostgreSQL database (hosted on Supabase).

## Project structure

```
client/   React app (Vite)
server/   Express API
db/       SQL schema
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

2. Install dependencies for both the server and the client:

   ```bash
   cd server
   npm install
   cd ../client
   npm install
   ```

3. Configure the server's environment variables:

   ```bash
   cd ../server
   cp .env.example .env
   ```

   Open `server/.env` and fill in:

   - `DATABASE_URL`: the team's Supabase connection string
   - `JWT_SECRET`: any long random string (used to sign login tokens). Generate one with:

     ```bash
     node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
     ```

   Do not commit `.env`.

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
