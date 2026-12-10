const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const pool = require('../db');
const app = require('../server');
const { mockAdminSession } = require('../testSupport/auth-test-helper');

test('route API uses real records and protects related data', async t => {
  const restoreAuthSession = mockAdminSession(pool);
  const originalGetConnection = pool.getConnection;
  const originalError = console.error;
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/routes`;
  const request = async (path = '', method = 'GET', body) => {
    const response = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', Cookie: 'g5bus_session=test-session' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: response.status, body: await response.json() };
  };
  console.error = () => {};
  try {
    await t.test('returns existing route fields and student count without changing array shape', async () => {
      pool.query = async sql => {
        assert.match(sql, /COUNT\(\*\)/);
        assert.match(sql, /s\.route_id = r\.route_id/);
        return [[{ route_id: 'TD1', route_name: 'Tuyến 1', student_count: 2 }]];
      };
      assert.deepEqual(await request(), { status: 200, body: [{ route_id: 'TD1', route_name: 'Tuyến 1', student_count: 2 }] });
    });

    await t.test('creates routes using existing stops, including shared stops', async () => {
      let committed = false;
      let released = false;
      let stopRows = 1;
      let rolledBack = false;
      pool.getConnection = async () => ({
        beginTransaction: async () => {},
        query: async (sql, values) => {
          if (sql.startsWith('INSERT INTO route (')) {
            assert.deepEqual(values, ['TD3', 'Tuyến mới']);
            return [{ affectedRows: 1 }];
          }
          if (sql.startsWith('INSERT INTO route_stop')) {
            assert.deepEqual(values, ['TD3', 'S1', 1]);
            return [{ affectedRows: 1 }];
          }
          assert.match(sql, /SELECT stop_id FROM bus_stop/);
          assert.deepEqual(values, ['S1']);
          return [stopRows ? [{ stop_id: 'S1' }] : []];
        },
        commit: async () => { committed = true; },
        rollback: async () => { rolledBack = true; },
        release: () => { released = true; },
      });
      assert.equal((await request('', 'POST', { route_id: 'TD3', route_name: 'Tuyến mới', stop_ids: ['S1'] })).status, 201);
      assert.equal(committed, true);
      assert.equal(released, true);
      committed = false;
      stopRows = 0;
      assert.equal((await request('', 'POST', { route_id: 'TD3', route_name: 'Tuyến mới', stop_ids: ['S1'] })).status, 409);
      assert.equal(rolledBack, true);
      assert.equal(committed, false);
    });

    await t.test('preserves long OSM addresses and rejects values beyond the schema limit', async () => {
      const start = 'Đường bắt đầu, '.repeat(14);
      const end = 'Đường kết thúc, '.repeat(15);
      let insertedValues;
      pool.getConnection = async () => ({
        beginTransaction: async () => {},
        query: async (sql, values) => {
          if (sql.startsWith('INSERT INTO route (')) insertedValues = values;
          if (sql.startsWith('SELECT stop_id')) return [[{ stop_id: 'S1' }]];
          return [{ affectedRows: 1 }];
        },
        commit: async () => {},
        rollback: async () => {},
        release: () => {},
      });
      assert.equal((await request('', 'POST', {
        route_id: 'TD9', route_name: 'Tuyến dài', start_point: start, end_point: end, stop_ids: ['S1'],
      })).status, 201);
      assert.deepEqual(insertedValues, ['TD9', 'Tuyến dài', start.trim(), end.trim()]);
      assert.equal((await request('', 'POST', {
        route_id: 'TD9', route_name: 'Tuyến dài', end_point: 'a'.repeat(1000), stop_ids: ['S1'],
      })).status, 201);
      const rejected = await request('', 'POST', {
        route_id: 'TD9', route_name: 'Tuyến dài', end_point: 'a'.repeat(1001), stop_ids: ['S1'],
      });
      assert.equal(rejected.status, 400);
      assert.match(rejected.body.message, /Điểm kết thúc.*1000/);
    });

    await t.test('rejects new stops and empty routes', async () => {
      assert.equal((await request('', 'POST', { route_id: 'TD3', route_name: 'Tên', stop_ids: [] })).status, 400);
      assert.equal((await request('', 'POST', { route_id: 'TD3', route_name: 'Tên', stop_ids: ['S1'], new_stops: [{ stop_name: 'A' }] })).status, 400);
    });

    await t.test('inserts a stop at the requested position and rejects stale lists', async () => {
      const orderedUpdates = [];
      let committed = false;
      let rolledBack = false;
      pool.getConnection = async () => ({
        beginTransaction: async () => {},
        query: async (sql, values) => {
          if (sql.startsWith('SELECT route_id')) return [[{ route_id: 'TD1' }]];
          if (sql.includes('FROM route_stop')) return [[{ stop_id: 'A' }, { stop_id: 'B' }]];
          if (sql.includes('FROM bus_stop')) return [[{ stop_id: 'C' }]];
          if (sql.startsWith('UPDATE')) orderedUpdates.push(values);
          return [{ affectedRows: 1 }];
        },
        commit: async () => { committed = true; },
        rollback: async () => { rolledBack = true; },
        release: () => {},
      });
      const body = { stop_id: 'C', position: 2, expected_stop_ids: ['A', 'B'] };
      const result = await request('/TD1/stops', 'POST', body);
      assert.equal(result.status, 201);
      assert.equal(committed, true);
      assert.deepEqual(orderedUpdates, [[1, 'TD1', 'A'], [2, 'TD1', result.body.stop_id], [3, 'TD1', 'B']]);
      committed = false;
      assert.equal((await request('/TD1/stops', 'POST', { ...body, expected_stop_ids: ['B', 'A'] })).status, 409);
      assert.equal(committed, false);
      assert.equal(rolledBack, true);
      assert.equal((await request('/TD1/stops', 'POST', { ...body, position: 0 })).status, 400);
    });

    await t.test('returns ordered stops and rejects unknown routes', async () => {
      let exists = true;
      pool.query = async sql => {
        if (sql.startsWith('SELECT route_id')) return [exists ? [{ route_id: 'TD1' }] : []];
        assert.match(sql, /ORDER BY rs\.stop_order IS NULL, rs\.stop_order, bs\.stop_id/);
        return [[{ stop_id: 'S1', stop_order: 1, latitude: 10.1, longitude: 106.1 }]];
      };
      assert.deepEqual((await request('/TD1/stops')).body, [
        { stop_id: 'S1', stop_order: 1, latitude: 10.1, longitude: 106.1 },
      ]);
      exists = false;
      assert.equal((await request('/TD1/stops')).status, 404);
    });

    await t.test('validates input and updates specified fields only', async () => {
      pool.query = async (sql, values) => {
        assert.match(sql, /UPDATE route SET route_name = \?, status = \?/);
        assert.deepEqual(values, ['Tên mới', 'Bảo trì', 'TD1']);
        return [{ affectedRows: 1 }];
      };
      assert.equal((await request('/TD1', 'PUT', { route_name: 'Tên mới', status: 'Bảo trì' })).status, 200);
      assert.equal((await request('', 'POST', { route_id: 'TD3', route_name: 'Tên', stop_ids: ['S1', 'S1'] })).status, 400);
      assert.equal((await request('/TD1', 'PUT', { planned_start: '25:00' })).status, 400);
      assert.equal((await request('/TD1', 'PUT', { distance_km: 3 })).status, 400);
    });

    await t.test('rolls back and releases the connection when creation fails', async () => {
      let rolledBack = false;
      let released = false;
      pool.getConnection = async () => ({
        beginTransaction: async () => {},
        query: async () => { throw new Error('database unavailable'); },
        rollback: async () => { rolledBack = true; },
        release: () => { released = true; },
      });
      assert.equal((await request('', 'POST', { route_id: 'TD3', route_name: 'Tuyến mới', stop_ids: ['S1'] })).status, 500);
      assert.equal(rolledBack, true);
      assert.equal(released, true);
    });

    await t.test('blocks deletion when related students, buses or schedules exist', async () => {
      for (const relatedTable of ['student', 'bus ', 'bus_schedule']) {
        let deleted = false;
        let released = false;
        pool.getConnection = async () => ({
          beginTransaction: async () => {},
          query: async sql => {
            if (sql.startsWith('SELECT route_id')) return [[{ route_id: 'TD1' }]];
            if (sql.startsWith('DELETE')) { deleted = true; return [{ affectedRows: 1 }]; }
            return [sql.includes(`FROM ${relatedTable}`) ? [{ id: 'linked' }] : []];
          },
          commit: async () => {},
          rollback: async () => {},
          release: () => { released = true; },
        });
        assert.equal((await request('/TD1', 'DELETE')).status, 409);
        assert.equal(deleted, false);
        assert.equal(released, true);
      }
    });

    await t.test('deletes an unlinked route and returns 404 when missing', async () => {
      let exists = true;
      let deleted = false;
      pool.getConnection = async () => ({
        beginTransaction: async () => {},
        query: async sql => {
          if (sql.startsWith('SELECT route_id')) return [exists ? [{ route_id: 'TD1' }] : []];
          if (sql.startsWith('DELETE')) { deleted = true; return [{ affectedRows: 1 }]; }
          return [[]];
        },
        commit: async () => {},
        rollback: async () => {},
        release: () => {},
      });
      assert.equal((await request('/TD1', 'DELETE')).status, 200);
      assert.equal(deleted, true);
      exists = false;
      deleted = false;
      assert.equal((await request('/TD1', 'DELETE')).status, 404);
      assert.equal(deleted, false);
    });
  } finally {
    restoreAuthSession();
    pool.getConnection = originalGetConnection;
    console.error = originalError;
    await new Promise(resolve => server.close(resolve));
  }
});
