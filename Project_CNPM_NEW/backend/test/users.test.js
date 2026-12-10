const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const bcrypt = require('bcrypt');
const pool = require('../db');
const app = require('../server');
const { mockAdminSession } = require('../testSupport/auth-test-helper');

test('user management requires admin and stores a linked account with a password hash', async () => {
  const restoreAuthSession = mockAdminSession(pool);
  const originalGetConnection = pool.getConnection;
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}/api/users`;
  let insertedValues;
  let committed = false;

  try {
    let response = await fetch(url);
    assert.equal(response.status, 401);

    pool.getConnection = async () => ({
      beginTransaction: async () => {},
      query: async (sql, values) => {
        if (sql.includes('FROM driver')) return [[{ driver_id: 'TX999', user_id: null }]];
        if (sql.includes('FROM users WHERE role')) return [[]];
        assert.match(sql, /INSERT INTO users/);
        insertedValues = values;
        return [{ insertId: 99 }];
      },
      commit: async () => { committed = true; },
      rollback: async () => {},
      release: () => {},
    });

    const nonAdminSession = mockAdminSession(pool, {
      user_id: 8, username: 'test-parent', role: 'parent', linked_id: 'PH001',
    });
    response = await fetch(url, {
      headers: { Cookie: 'g5bus_session=test-session' },
      method: 'POST',
      body: JSON.stringify({ username: 'new-driver', password: 'strongpass8', role: 'driver', linked_id: 'TX999' }),
    });
    assert.equal(response.status, 403);
    nonAdminSession();

    response = await fetch(url, {
      headers: { Cookie: 'g5bus_session=test-session', 'Content-Type': 'application/json' },
      method: 'POST',
      body: JSON.stringify({ username: 'new-driver', password: 'strongpass8', role: 'driver', linked_id: 'TX999' }),
    });
    assert.equal(response.status, 201);
    assert.equal(committed, true);
    assert.equal(insertedValues[0], 'new-driver');
    assert.equal(insertedValues[2], 'driver');
    assert.equal(insertedValues[3], 'TX999');
    assert.match(insertedValues[1], /^\$2[aby]\$/);
    assert.equal(await bcrypt.compare('strongpass8', insertedValues[1]), true);
    assert.deepEqual(await response.json(), {
      user_id: 99, username: 'new-driver', role: 'driver', linked_id: 'TX999',
    });
  } finally {
    pool.getConnection = originalGetConnection;
    restoreAuthSession();
    await new Promise(resolve => server.close(resolve));
  }
});
