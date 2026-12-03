require('dotenv').config({ quiet: true });
const express = require('express');
const cookieParser = require('cookie-parser');
const pool = require('./db');
const authRouter = require('./routes/auth');
const classesRouter = require('./routes/classes');
const feedbackRouter = require('./routes/feedback');
const studyGroupsRouter = require('./routes/studyGroups');
const teachersRouter = require('./routes/teachers');

const app = express();

app.use(express.json());
app.use(cookieParser());
app.use('/api/auth', authRouter);
app.use('/api/classes', classesRouter);
app.use('/api/classes/:classId/feedback', feedbackRouter);
app.use('/api/classes/:classId/study-groups', studyGroupsRouter);
app.use('/api/teachers', teachersRouter);

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('select 1');
    res.json({ status: 'ok', database: 'connected' });
  } catch {
    res.json({ status: 'ok', database: 'not connected' });
  }
});

// Returns JSON for anything a route didn't handle, such as a malformed request body.
app.use((error, req, res, next) => {
  res.status(error.status ?? 500).json({ error: 'Could not process request' });
});

module.exports = app;
