// =============================================
// db.js — MySQL2 connection pool
// =============================================
const mysql = require('mysql2/promise');

const pool = mysql.createPool({
    host:     'localhost',
    user:     'root',        // change if needed
    password: '',            // change if needed
    database: 'academic_tracker',
    waitForConnections: true,
    connectionLimit: 10,
});

module.exports = pool;
