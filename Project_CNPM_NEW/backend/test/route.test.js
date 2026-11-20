const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const pool = require('../db');
const app = require('../server');

test('route API uses real records and protects related data', async t => {
  const originalQuery = pool.query;
  const originalGetConnection = pool.getConnection;
  const originalError = console.error;
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/routes`;
  const request = async (path = '', method = 'GET', body) => {
    const response = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: response.status, body: await response.json() };
  };
  console.error = () => {};
  try {
    await t.test('returns existing route fields and student count without changing array shape', async () => {
      pool.query = async sql => {
        assert.match(sql, /COUNT\(\*\)/);
        assert.match(sql, /s\.stop_id = bs\.stop_id/);
        return [[{ route_id: 'TD1', route_name: 'Tuyến 1', student_count: 2 }]];
      };
      assert.deepEqual(await request(), { status: 200, body: [{ route_id: 'TD1', route_name: 'Tuyến 1', student_count: 2 }] });
    });

    await t.test('creates route and assigns only unassigned stops transactionally', async () => {
      let committed = false;
      let released = false;
      let stopRows = 1;
      let rolledBack = false;
      pool.getConnection = async () => ({
        beginTransaction: async () => {},
        query: async (sql, values) => {
          if (sql.startsWith('INSERT')) {
            assert.deepEqual(values, ['TD3', 'Tuyến mới']);
            return [{ affectedRows: 1 }];
          }
          if (sql.startsWith('UPDATE bus_stop SET stop_order')) {
            assert.deepEqual(values, [1, 'TD3', 'S1']);
            return [{ affectedRows: 1 }];
          }
          assert.match(sql, /WHERE route_id IS NULL/);
          assert.deepEqual(values, ['TD3', 'S1']);
          return [{ affectedRows: stopRows }];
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

    await t.test('creates new stops in sequence in the route transaction and rolls back on failure', async () => {
      const queries = [];
      let failed = false;
      let rolledBack = false;
      pool.getConnection = async () => ({
        beginTransaction: async () => {},
        query: async (sql, values) => {
          queries.push({ sql, values });
          if (failed && sql.startsWith('INSERT INTO bus_stop')) throw new Error('insert failed');
          return [{ affectedRows: 1 }];
        },
        commit: async () => {},
        rollback: async () => { rolledBack = true; },
        release: () => {},
      });
      const body = { route_id: 'TD3', route_name: 'Tuyến mới', new_stops: [
        { stop_name: ' Trạm A ', address: ' Đường A ' }, { stop_name: 'Trạm B', address: 'Đường B' },
      ] };
      assert.equal((await request('', 'POST', body)).status, 201);
      const inserts = queries.filter(item => item.sql.startsWith('INSERT INTO bus_stop'));
      assert.deepEqual(inserts.map(item => item.values.slice(1)), [
        ['TD3', 'Trạm A', 'Đường A', 1], ['TD3', 'Trạm B', 'Đường B', 2],
      ]);
      assert.match(inserts[0].values[0], /^S[0-9a-f]{18}$/);
      failed = true;
      assert.equal((await request('', 'POST', body)).status, 500);
      assert.equal(rolledBack, true);
      assert.equal((await request('', 'POST', { route_id: 'TD3', route_name: 'Tên', new_stops: [{ stop_name: 'A', address: ' ' }] })).status, 400);
    });

    await t.test('inserts a stop at the requested position and rejects stale lists', async () => {
      const orderedUpdates = [];
      let committed = false;
      let rolledBack = false;
      pool.getConnection = async () => ({
        beginTransaction: async () => {},
        query: async (sql, values) => {
          if (sql.startsWith('SELECT route_id')) return [[{ route_id: 'TD1' }]];
          if (sql.startsWith('SELECT stop_id')) return [[{ stop_id: 'A' }, { stop_id: 'B' }]];
          if (sql.startsWith('UPDATE')) orderedUpdates.push(values);
          return [{ affectedRows: 1 }];
        },
        commit: async () => { committed = true; },
        rollback: async () => { rolledBack = true; },
        release: () => {},
      });
      const body = { stop_name: 'Trạm mới', address: 'Địa chỉ', position: 2, expected_stop_ids: ['A', 'B'] };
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
        assert.match(sql, /ORDER BY stop_order IS NULL, stop_order, stop_id/);
        return [[{ stop_id: 'S1', stop_order: 1 }]];
      };
      assert.deepEqual((await request('/TD1/stops')).body, [{ stop_id: 'S1', stop_order: 1 }]);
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
      assert.equal((await request('', 'POST', { route_id: 'TD3', route_name: 'Tuyến mới' })).status, 500);
      assert.equal(rolledBack, true);
      assert.equal(released, true);
    });

    await t.test('blocks deletion when any related stops, buses or schedules exist', async () => {
      for (const relatedTable of ['bus_stop', 'bus ', 'bus_schedule']) {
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
    pool.query = originalQuery;
    pool.getConnection = originalGetConnection;
    console.error = originalError;
    await new Promise(resolve => server.close(resolve));
  }
});
