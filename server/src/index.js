require('dotenv').config({ quiet: true });
const express = require('express');
const cookieParser = require('cookie-parser');
const pool = require('./db');
const authRouter = require('./routes/auth');

if (!process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET is not set. Copy server/.env.example to server/.env and fill it in.');
}

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(cookieParser());
app.use('/api/auth', authRouter);

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('select 1');
    res.json({ status: 'ok', database: 'connected' });
  } catch {
    res.json({ status: 'ok', database: 'not connected' });
  }
});

app.listen(PORT, (error) => {
  if (error) {
    throw error;
  }
  console.log(`Server running at http://localhost:${PORT}`);
});
