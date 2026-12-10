const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const pool = require('../db');
const app = require('../server');
const { mockAdminSession } = require('../testSupport/auth-test-helper');

test('stop and student APIs protect shared stop relationships', async t => {
  const restoreAuthSession = mockAdminSession(pool);
  const originalConnection = pool.getConnection;
  const originalError = console.error;
  console.error = () => {};
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const request = async (path, method, body) => {
    const response = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', Cookie: 'g5bus_session=test-session' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: response.status, body: await response.json() };
  };
  try {
    await t.test('creates stops from coordinates and rejects malformed coordinates', async () => {
      let values;
      pool.query = async (sql, params) => { values = params; return [{ affectedRows: 1 }]; };
      const result = await request('/stops', 'POST', { stop_name: 'A', lat: 10.1, lng: 106.1 });
      assert.equal(result.status, 201);
      assert.match(result.body.stop_id, /^S[0-9a-f]{18}$/);
      assert.deepEqual(values.slice(1), ['A', null, 10.1, 106.1]);
      assert.equal((await request('/stops', 'POST', { stop_name: 'A', lat: 91, lng: 106 })).status, 400);
      assert.equal((await request('/stops', 'POST', { stop_name: 'A', lat: 10 })).status, 400);
    });
    await t.test('blocks deletion for route, student and pickup history references', async () => {
      for (const table of ['route_stop', 'student ', 'student_pickup']) {
        let deleted = false;
        pool.getConnection = async () => ({
          beginTransaction: async () => {},
          query: async sql => {
            if (sql.startsWith('SELECT stop_id FROM bus_stop')) return [[{ stop_id: 'S1' }]];
            if (sql.startsWith('DELETE')) { deleted = true; return [{ affectedRows: 1 }]; }
            return [sql.includes(`FROM ${table}`) ? [{ id: 'linked' }] : []];
          },
          commit: async () => {}, rollback: async () => {}, release: () => {},
        });
        assert.equal((await request('/stops/S1', 'DELETE')).status, 409);
        assert.equal(deleted, false);
      }
    });
    await t.test('validates student route membership and permits a shared stop', async () => {
      let members = ['S1', 'S2'];
      let inserted;
      let rolledBack = false;
      let studentReads = 0;
      pool.getConnection = async () => ({
        beginTransaction: async () => {},
        query: async (sql, values) => {
          if (sql.startsWith('SELECT route_id')) return [[{ route_id: 'R2' }]];
          if (sql.startsWith('SELECT stop_id FROM route_stop')) return [members.map(stop_id => ({ stop_id }))];
          if (sql.startsWith('SELECT * FROM student')) return [studentReads++ ? [{ student_id: 'H1', route_id: 'R2' }] : []];
          if (sql.includes('INSERT INTO student')) inserted = values;
          return [{ affectedRows: 1 }];
        },
        commit: async () => {}, rollback: async () => { rolledBack = true; }, release: () => {},
      });
      const student = { student_id: 'H1', name: 'A', class_name: '1A', school_name: 'School', route_id: 'R2', stop_id: 'S1', dropoff_stop_id: 'S2' };
      assert.equal((await request('/students', 'POST', student)).status, 201);
      assert.deepEqual(inserted.slice(2, 5), ['S1', 'S2', 'R2']);
      members = ['S1'];
      assert.equal((await request('/students', 'POST', student)).status, 400);
      assert.equal(rolledBack, true);
    });
    await t.test('generates a student ID when the client omits it', async () => {
      let inserted;
      pool.getConnection = async () => ({
        beginTransaction: async () => {},
        query: async (sql, values) => {
          if (sql.startsWith('SELECT route_id')) return [[]];
          if (sql.includes('INSERT INTO student')) {
            inserted = values;
            return [{ affectedRows: 1 }];
          }
          if (sql.startsWith('SELECT * FROM student')) return [[{ student_id: inserted[0] }]];
          return [[]];
        },
        commit: async () => {}, rollback: async () => {}, release: () => {},
      });
      const result = await request('/students', 'POST', {
        name: 'Bé Bình', class_name: '1A', school_name: 'School A',
      });
      assert.equal(result.status, 201);
      assert.match(result.body.data.student_id, /^HS[0-9A-F]{12}$/);
      assert.equal(inserted[0], result.body.data.student_id);
    });
  } finally {
    restoreAuthSession();
    pool.getConnection = originalConnection;
    console.error = originalError;
    await new Promise(resolve => server.close(resolve));
  }
});
