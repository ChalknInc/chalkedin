const mysql = require('mysql2/promise');

// Shared connection pool. Connections use UTC so dates are stored and read consistently.
const pool = mysql.createPool({
  uri: process.env.DATABASE_URL,
  timezone: 'Z',
  decimalNumbers: true,
});

pool.pool.on('connection', (connection) => {
  connection.query("set time_zone = '+00:00'");
});

module.exports = pool;
