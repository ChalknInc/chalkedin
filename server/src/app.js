require('dotenv').config({ quiet: true });
const express = require('express');
const cookieParser = require('cookie-parser');
const pool = require('./db');
const authRouter = require('./routes/auth');
const classesRouter = require('./routes/classes');

const app = express();

app.use(express.json());
app.use(cookieParser());
app.use('/api/auth', authRouter);
app.use('/api/classes', classesRouter);

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('select 1');
    res.json({ status: 'ok', database: 'connected' });
  } catch {
    res.json({ status: 'ok', database: 'not connected' });
  }
});

module.exports = app;
