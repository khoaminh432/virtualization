const fs = require('node:fs');
const mysql = require('mysql2/promise');
const { getDatabaseOptions } = require('./config');

const delay = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

async function ensureBusStopCoordinates(connection, databaseName) {
  const [columns] = await connection.query(
    `SELECT COLUMN_NAME
     FROM information_schema.columns
     WHERE table_schema = ? AND table_name = ? AND column_name IN (?, ?)`,
    [databaseName, 'bus_stop', 'latitude', 'longitude']
  );
  const existingColumns = new Set(columns.map(({ COLUMN_NAME }) => COLUMN_NAME));

  if (!existingColumns.has('latitude')) {
    await connection.query('ALTER TABLE bus_stop ADD COLUMN latitude DECIMAL(10, 7) NULL');
  }
  if (!existingColumns.has('longitude')) {
    await connection.query('ALTER TABLE bus_stop ADD COLUMN longitude DECIMAL(10, 7) NULL');
  }
}

async function ensureRouteAddressCapacity(connection, databaseName) {
  const [columns] = await connection.query(
    `SELECT COLUMN_NAME, CHARACTER_MAXIMUM_LENGTH
     FROM information_schema.columns
     WHERE table_schema = ? AND table_name = ? AND column_name IN (?, ?)`,
    [databaseName, 'route', 'start_point', 'end_point']
  );
  for (const columnName of ['start_point', 'end_point']) {
    const column = columns.find(item => item.COLUMN_NAME === columnName);
    if (!column || column.CHARACTER_MAXIMUM_LENGTH == null) {
      throw new Error(`Missing or invalid route column: ${columnName}`);
    }
    if (Number(column.CHARACTER_MAXIMUM_LENGTH) < 1000) {
      await connection.query(`ALTER TABLE route MODIFY COLUMN ${mysql.escapeId(columnName)} VARCHAR(1000) DEFAULT NULL`);
    }
  }
}

async function ensureSharedStops(connection, databaseName) {
  await connection.query(`
    CREATE TABLE IF NOT EXISTS route_stop (
      route_id VARCHAR(20) NOT NULL,
      stop_id VARCHAR(20) NOT NULL,
      stop_order INT NULL,
      PRIMARY KEY (route_id, stop_id),
      KEY (stop_id),
      FOREIGN KEY (route_id) REFERENCES route(route_id) ON DELETE CASCADE,
      FOREIGN KEY (stop_id) REFERENCES bus_stop(stop_id) ON DELETE RESTRICT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  `);
  const [columns] = await connection.query(
    'SELECT COLUMN_NAME FROM information_schema.columns WHERE table_schema = ? AND table_name = ? AND column_name = ?',
    [databaseName, 'student', 'route_id']
  );
  if (!columns.length) {
    await connection.query('ALTER TABLE student ADD COLUMN route_id VARCHAR(20) DEFAULT NULL');
  }
  await connection.query(`
    CREATE TABLE IF NOT EXISTS app_migrations (
      migration_id VARCHAR(100) NOT NULL PRIMARY KEY
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  `);
  await connection.beginTransaction();
  try {
    const [result] = await connection.query(
      'INSERT IGNORE INTO app_migrations (migration_id) VALUES (?)',
      ['shared-route-stops-v1']
    );
    if (result.affectedRows) {
      const [orphans] = await connection.query(`
        SELECT bs.stop_id FROM bus_stop bs
        LEFT JOIN route r ON r.route_id = bs.route_id
        WHERE bs.route_id IS NOT NULL AND r.route_id IS NULL LIMIT 1
      `);
      if (orphans.length) throw new Error(`Điểm dừng ${orphans[0].stop_id} tham chiếu tuyến không tồn tại; cần sửa dữ liệu trước khi chuyển đổi`);
      await connection.query(`
        INSERT INTO route_stop (route_id, stop_id, stop_order)
        SELECT bs.route_id, bs.stop_id, bs.stop_order
        FROM bus_stop bs JOIN route r ON r.route_id = bs.route_id
        WHERE bs.route_id IS NOT NULL
      `);
      await connection.query(`
        UPDATE student s
        JOIN bus_stop bs ON bs.stop_id = s.stop_id
        JOIN route r ON r.route_id = bs.route_id
        SET s.route_id = bs.route_id
        WHERE s.route_id IS NULL
      `);
      await connection.query('UPDATE bus_stop SET route_id = NULL, stop_order = NULL WHERE route_id IS NOT NULL');
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  }
}

async function ensureAuthSessions(connection) {
  await connection.query(`
    CREATE TABLE IF NOT EXISTS auth_sessions (
      token_hash CHAR(64) NOT NULL PRIMARY KEY,
      user_id INT NOT NULL,
      expires_at DATETIME NOT NULL,
      KEY auth_sessions_user_id (user_id),
      KEY auth_sessions_expires_at (expires_at),
      CONSTRAINT auth_sessions_user_fk FOREIGN KEY (user_id)
        REFERENCES users(user_id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  `);
}

async function prepareDatabase(connection, schemaPath, databaseName) {
  const escapedDatabaseName = mysql.escapeId(databaseName);
  await connection.query(`CREATE DATABASE IF NOT EXISTS ${escapedDatabaseName}`);
  await connection.query(`USE ${escapedDatabaseName}`);

  const [schemaRows] = await connection.query(
    'SELECT COUNT(*) AS table_count FROM information_schema.tables WHERE table_schema = ?',
    [databaseName]
  );
  const tableCount = Number(schemaRows[0].table_count);

  if (tableCount === 0) {
    if (!schemaPath) {
      return false;
    }
    if (!fs.existsSync(schemaPath)) {
      throw new Error(`Database schema file not found: ${schemaPath}`);
    }

    await connection.query(fs.readFileSync(schemaPath, 'utf8'));
    console.log(`Đã khởi tạo database "${databaseName}" từ ${schemaPath}.`);
    return true;
  }

  const [requiredTables] = await connection.query(
    'SELECT 1 FROM information_schema.tables WHERE table_schema = ? AND table_name = ?',
    [databaseName, 'users']
  );
  if (requiredTables.length === 0) {
    return false;
  }

  return true;
}

async function initializeDatabase() {
  const databaseName = process.env.DB_NAME || 'bus_map';
  const schemaPath = process.env.DB_INIT_SQL || '';
  const maxAttempts = Number(process.env.DB_CONNECT_RETRIES || 30);
  const retryDelay = Number(process.env.DB_CONNECT_RETRY_DELAY_MS || 2000);
  let lastError;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    let connection;
    try {
      connection = await mysql.createConnection(
        getDatabaseOptions({ includeDatabase: false, multipleStatements: true })
      );
      const ready = await prepareDatabase(connection, schemaPath, databaseName);
      if (!ready) {
        throw new Error(
          `Database "${databaseName}" is partially initialized; required table "users" is missing.`
        );
      }
      await ensureBusStopCoordinates(connection, databaseName);
      await ensureRouteAddressCapacity(connection, databaseName);
      await ensureSharedStops(connection, databaseName);
      await ensureAuthSessions(connection);
      await connection.query('SELECT 1');
      console.log(`Database "${databaseName}" đã sẵn sàng.`);
      return;
    } catch (error) {
      lastError = error;
      console.warn(
        `Chờ database (${attempt}/${maxAttempts}): ${error.message}`
      );
      if (attempt < maxAttempts) {
        await delay(retryDelay);
      }
    } finally {
      if (connection) {
        await connection.end().catch(() => {});
      }
    }
  }

  throw new Error(
    `Database "${databaseName}" is not ready after ${maxAttempts} attempts.`,
    { cause: lastError }
  );
}

module.exports = { initializeDatabase };
