const mysql = require('mysql2/promise');

// Shared connection pool. Connections use UTC so dates are stored and read consistently.
const pool = mysql.createPool({
  uri: process.env.DATABASE_URL,
  timezone: 'Z',
  decimalNumbers: true,
});

// Transactions use read committed. Each one that changes a group, post or class locks that row
// first, so they still run one at a time. MySQL's default (repeatable read) also locks the gaps
// next to the rows it reads, which made two students joining different study groups at the
// same moment deadlock.
pool.pool.on('connection', (connection) => {
  connection.query("set time_zone = '+00:00'");
  connection.query('set session transaction isolation level read committed');
});

module.exports = pool;
