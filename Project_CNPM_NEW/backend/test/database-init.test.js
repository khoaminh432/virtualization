const { test } = require('node:test');
const assert = require('node:assert/strict');
const mysql = require('mysql2/promise');
const { initializeDatabase } = require('../db/initialize');

test('database initialization expands only undersized route address columns', async () => {
  const originalCreateConnection = mysql.createConnection;
  const originalRetries = process.env.DB_CONNECT_RETRIES;
  const originalLog = console.log;
  const queries = [];
  let routeColumns = [
    { COLUMN_NAME: 'start_point', CHARACTER_MAXIMUM_LENGTH: 150 },
    { COLUMN_NAME: 'end_point', CHARACTER_MAXIMUM_LENGTH: 2000 },
  ];
  mysql.createConnection = async () => ({
    beginTransaction: async () => {},
    commit: async () => {},
    rollback: async () => {},
    query: async (sql) => {
      queries.push(sql);
      if (sql.includes('COUNT(*) AS table_count')) return [[{ table_count: 1 }]];
      if (sql.includes('information_schema.tables')) return [[{ 1: 1 }]];
      if (sql.includes('information_schema.columns') && sql.includes('CHARACTER_MAXIMUM_LENGTH')) {
        return [routeColumns];
      }
      if (sql.includes('information_schema.columns')) {
        return [[{ COLUMN_NAME: 'latitude' }, { COLUMN_NAME: 'longitude' }]];
      }
      if (sql.includes('INSERT IGNORE INTO app_migrations')) return [{ affectedRows: 0 }];
      return [[]];
    },
    end: async () => {},
  });
  process.env.DB_CONNECT_RETRIES = '1';
  console.log = () => {};
  try {
    await initializeDatabase();
    assert.equal(queries.some(sql => sql.includes('CREATE TABLE IF NOT EXISTS auth_sessions')), true);
    assert.deepEqual(queries.filter(sql => sql.startsWith('ALTER TABLE route')), [
      'ALTER TABLE route MODIFY COLUMN `start_point` VARCHAR(1000) DEFAULT NULL',
    ]);

    queries.length = 0;
    routeColumns = [
      { COLUMN_NAME: 'start_point', CHARACTER_MAXIMUM_LENGTH: 1000 },
      { COLUMN_NAME: 'end_point', CHARACTER_MAXIMUM_LENGTH: 2000 },
    ];
    await initializeDatabase();
    assert.equal(queries.some(sql => sql.startsWith('ALTER TABLE route')), false);
  } finally {
    mysql.createConnection = originalCreateConnection;
    if (originalRetries === undefined) delete process.env.DB_CONNECT_RETRIES;
    else process.env.DB_CONNECT_RETRIES = originalRetries;
    console.log = originalLog;
  }
});

test('shared stop migration commits once and rolls back on invalid legacy references', async () => {
    const originalCreateConnection = mysql.createConnection;
    const originalRetries = process.env.DB_CONNECT_RETRIES;
    const originalLog = console.log;
    const originalWarn = console.warn;
    let marker = false;
    let pendingMarker = false;
    let orphan = true;
    let backfills = 0;
    let rollbacks = 0;
    mysql.createConnection = async () => ({
      beginTransaction: async () => {},
      commit: async () => { marker = pendingMarker; },
      rollback: async () => { pendingMarker = marker; rollbacks++; },
      end: async () => {},
      query: async (sql, params) => {
        if (sql.includes('COUNT(*) AS table_count')) return [[{ table_count: 1 }]];
        if (sql.includes('information_schema.tables')) return [[{ found: 1 }]];
        if (sql.includes('CHARACTER_MAXIMUM_LENGTH')) return [[
          { COLUMN_NAME: 'start_point', CHARACTER_MAXIMUM_LENGTH: 1000 },
          { COLUMN_NAME: 'end_point', CHARACTER_MAXIMUM_LENGTH: 1000 },
        ]];
        if (sql.includes('information_schema.columns')) {
          return [params[1] === 'student' ? [{ COLUMN_NAME: 'route_id' }] :
            [{ COLUMN_NAME: 'latitude' }, { COLUMN_NAME: 'longitude' }]];
        }
        if (sql.includes('INSERT IGNORE INTO app_migrations')) {
          pendingMarker = true;
          return [{ affectedRows: marker ? 0 : 1 }];
        }
        if (sql.includes('LEFT JOIN route r ON r.route_id = bs.route_id')) return [orphan ? [{ stop_id: 'bad' }] : []];
        if (sql.includes('INSERT INTO route_stop')) backfills++;
        return [[]];
      },
    });
    process.env.DB_CONNECT_RETRIES = '1';
    console.log = () => {};
    console.warn = () => {};
    try {
      await assert.rejects(initializeDatabase(), /not ready/);
      assert.equal(rollbacks, 1);
      assert.equal(backfills, 0);
      assert.equal(marker, false);
      orphan = false;
      await initializeDatabase();
      await initializeDatabase();
      assert.equal(backfills, 1);
    } finally {
      mysql.createConnection = originalCreateConnection;
      if (originalRetries === undefined) delete process.env.DB_CONNECT_RETRIES;
      else process.env.DB_CONNECT_RETRIES = originalRetries;
      console.log = originalLog;
      console.warn = originalWarn;
    }
});
