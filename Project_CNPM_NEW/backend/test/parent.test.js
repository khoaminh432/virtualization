const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const pool = require('../db');
const app = require('../server');
const { mockAdminSession } = require('../testSupport/auth-test-helper');

test('parent CRUD API', async (t) => {
  const restoreAuthSession = mockAdminSession(pool);
  const originalGetConnection = pool.getConnection;
  const originalError = console.error;
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/parents`;
  const request = async (path = '', method = 'GET', body) => {
    const response = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', Cookie: 'g5bus_session=test-session' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: response.status, body: await response.json() };
  };
  const parent = { parent_id: 'PH001', user_id: null, name: 'An', phone: null, age: 30, sex: 'Nam', email: null };
  console.error = () => {};
  try {
    await t.test('lists and retrieves parents, including missing IDs', async () => {
      pool.query = async (sql, values) => {
        assert.match(sql, /FROM parent/);
        return [values && values[0] === 'missing' ? [] : [parent]];
      };
      assert.deepEqual(await request(), { status: 200, body: { success: true, data: [parent], count: 1 } });
      assert.deepEqual(await request('/PH001'), { status: 200, body: { success: true, data: parent } });
      assert.equal((await request('/missing')).status, 404);
    });

    await t.test('returns a parent dashboard scoped by linked parent or account', async () => {
      const student = { student_id: 'HS001', name: 'Bé An', route_id: 'R01' };
      const route = { route_id: 'R01', route_name: 'Tuyến 1', bus_id: 'BUS01' };
      const notification = { id: 1, title: 'Nhắc nhở', content: 'Chuẩn bị đến trạm', status: 'unread' };
      pool.query = async (sql) => {
        if (sql.includes('FROM parent p')) return [[parent]];
        if (sql.includes('FROM student s')) return [[student]];
        if (sql.includes('FROM route r')) return [[route]];
        if (sql.includes('FROM notification n')) return [[notification]];
        throw new Error(`unexpected dashboard query: ${sql}`);
      };
      assert.deepEqual(await request('/dashboard?parentId=PH001'), {
        status: 200,
        body: { parent, students: [{ ...student, route }], notifications: [notification] },
      });
      assert.equal((await request('/dashboard')).status, 400);
      assert.equal((await request('/dashboard?userId=0')).status, 400);
    });

    await t.test('creates and partially updates using supported fields', async () => {
      const queries = [];
      pool.query = async (sql, values) => {
        queries.push({ sql, values });
        if (sql.startsWith('INSERT')) return [{ affectedRows: 1 }];
        if (sql.startsWith('UPDATE')) return [{ affectedRows: 1 }];
        return [[parent]];
      };
      const created = await request('', 'POST', { parent_id: ' PH001 ', name: ' An ', age: 30 });
      assert.equal(created.status, 201);
      assert.deepEqual(created.body.data, parent);
      assert.deepEqual(queries[0].values, ['PH001', 'An', 30]);
      assert.match(queries[0].sql, /INSERT INTO parent \(parent_id, name, age\)/);
      const updated = await request('/PH001', 'PUT', { phone: null, name: ' An ' });
      assert.equal(updated.status, 200);
      assert.deepEqual(queries[2].values, ['An', null, 'PH001']);
      assert.match(queries[2].sql, /SET name = \?, phone = \?/);
    });

    await t.test('rejects invalid input without querying', async () => {
      pool.query = async () => { throw new Error('unexpected query'); };
      for (const [method, body] of [
        ['POST', { parent_id: 'PH001', name: ' ' }],
        ['POST', { parent_id: 'PH001', name: 'An', sex: 'male' }],
        ['POST', { parent_id: 'PH001', name: 'An', user_id: '1' }],
        ['PUT', { age: -1 }],
        ['PUT', { parent_id: 'other' }],
        ['PUT', {}],
      ]) {
        assert.equal((await request(method === 'POST' ? '' : '/PH001', method, body)).status, 400);
      }
    });

    await t.test('reports duplicate IDs, missing accounts, missing parents and database errors', async () => {
      pool.query = async () => { throw Object.assign(new Error('duplicate'), { code: 'ER_DUP_ENTRY' }); };
      assert.equal((await request('', 'POST', { parent_id: 'PH001', name: 'An' })).status, 409);
      pool.query = async () => { throw Object.assign(new Error('bad reference'), { code: 'ER_NO_REFERENCED_ROW_2' }); };
      assert.equal((await request('', 'POST', { parent_id: 'PH002', name: 'An', user_id: 1 })).status, 400);
      pool.query = async () => [{ affectedRows: 0 }];
      assert.equal((await request('/missing', 'PUT', { name: 'An' })).status, 404);
      pool.query = async () => { throw new Error('database unavailable'); };
      assert.equal((await request()).status, 500);
    });

    await t.test('locks parent, blocks linked students and deletes only unlinked parents', async () => {
      let linked = true;
      let exists = true;
      let deleted = false;
      let committed = false;
      let released = false;
      const connection = {
        beginTransaction: async () => {},
        query: async (sql) => {
          if (sql.startsWith('SELECT parent_id')) {
            assert.match(sql, /FOR UPDATE/);
            return [exists ? [{ parent_id: 'PH001' }] : []];
          }
          if (sql.startsWith('SELECT student_id')) {
            assert.match(sql, /FOR UPDATE/);
            return [linked ? [{ student_id: 'HS001' }] : []];
          }
          assert.match(sql, /^DELETE FROM parent/);
          deleted = true;
          return [{ affectedRows: 1 }];
        },
        commit: async () => { committed = true; },
        rollback: async () => {},
        release: () => { released = true; },
      };
      pool.getConnection = async () => connection;
      assert.equal((await request('/PH001', 'DELETE')).status, 409);
      assert.equal(deleted, false);
      assert.equal(committed, true);
      assert.equal(released, true);
      linked = false;
      committed = false;
      released = false;
      assert.equal((await request('/PH001', 'DELETE')).status, 200);
      assert.equal(deleted, true);
      assert.equal(committed, true);
      assert.equal(released, true);
      exists = false;
      deleted = false;
      assert.equal((await request('/missing', 'DELETE')).status, 404);
      assert.equal(deleted, false);
    });

    await t.test('rolls back and releases the connection on delete failure', async () => {
      let rolledBack = false;
      let released = false;
      pool.getConnection = async () => ({
        beginTransaction: async () => {},
        query: async () => { throw new Error('database unavailable'); },
        rollback: async () => { rolledBack = true; },
        release: () => { released = true; },
      });
      assert.equal((await request('/PH001', 'DELETE')).status, 500);
      assert.equal(rolledBack, true);
      assert.equal(released, true);
    });
  } finally {
    restoreAuthSession();
    pool.getConnection = originalGetConnection;
    console.error = originalError;
    await new Promise(resolve => server.close(resolve));
  }
});
