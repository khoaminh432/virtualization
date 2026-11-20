
const mysql = require('mysql2/promise');

// Đảm bảo .env được load trước khi sử dụng
if (!process.env.DB_HOST) {
  require('dotenv').config();
}

// Disable SSL certificate validation cho self-signed certs
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

// mysql2 sẽ dùng NODE_TLS_REJECT_UNAUTHORIZED environment var
const ssl = process.env.DB_SSL?.toLowerCase() === 'required'
  ? true
  : false;

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'bus_map',
  port: process.env.DB_PORT || 3306,
  ssl,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  charset: 'utf8mb4'
});

pool.on('error', (err) => {
  console.error('Pool error:', err);
});

module.exports = pool;
