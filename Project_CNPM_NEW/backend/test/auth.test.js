const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const bcrypt = require('bcrypt');
const pool = require('../db');
const app = require('../server');
const { mockAdminSession } = require('../testSupport/auth-test-helper');

test('sign-in upgrades legacy passwords and issues a hashed server session', async () => {
  const restoreAuthSession = mockAdminSession(pool);
  const user = { user_id: 17, username: 'legacy-user', password: 'legacy-pass', role: 'parent', linked_id: 'PH017' };
  let updatedPassword;
  let savedSession;
  pool.query = async (sql, values) => {
    if (sql.includes('FROM users WHERE username')) return [[user]];
    if (sql.startsWith('UPDATE users SET password')) {
      updatedPassword = values[0];
      return [{ affectedRows: 1 }];
    }
    if (sql.includes('INSERT INTO auth_sessions')) {
      savedSession = values;
      return [{ affectedRows: 1 }];
    }
    throw new Error(`Unexpected query: ${sql}`);
  };

  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/signin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tai_khoan: user.username, matkhau: user.password }),
    });

    assert.equal(response.status, 200);
    const body = await response.json();
    assert.deepEqual(body.user, {
      id: user.user_id,
      username: user.username,
      role: user.role,
      linked_id: user.linked_id,
    });
    assert.match(body.token, /^[a-f0-9]{64}$/);
    assert.match(response.headers.get('set-cookie'), /HttpOnly; SameSite=Lax; Path=\/api/);
    assert.match(response.headers.get('set-cookie'), /Max-Age=43200/);
    assert.equal(await bcrypt.compare(user.password, updatedPassword), true);
    assert.equal(savedSession[1], user.user_id);
    assert.match(savedSession[0], /^[a-f0-9]{64}$/);
    assert.notEqual(savedSession[0], body.token);
  } finally {
    restoreAuthSession();
    await new Promise(resolve => server.close(resolve));
  }
});

test('sign-in rejects requests without a JSON body', async () => {
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/signin`, {
      method: 'POST',
    });
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { message: 'Vui lòng nhập đầy đủ thông tin' });
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
