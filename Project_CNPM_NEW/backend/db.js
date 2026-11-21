
const mysql = require('mysql2/promise');
const path = require('node:path');
const { getDatabaseOptions } = require('./db/config');

require('dotenv').config({ path: path.join(__dirname, '.env') });

const pool = mysql.createPool(getDatabaseOptions());

module.exports = pool;
