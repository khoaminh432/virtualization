const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const pool = require('../db');
const app = require('../server');
const { mockAdminSession } = require('../testSupport/auth-test-helper');

test('tracking returns route buses and latest recorded location', async () => {
  const restoreAuthSession = mockAdminSession(pool);
  const originalError = console.error;
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/vehicle`;
  console.error = () => {};
  try {
    let routeExists = true;
    pool.query = async (sql, params) => {
      if (sql.startsWith('SELECT route_id FROM route')) return [routeExists ? [{ route_id: 'R1' }] : []];
      assert.match(sql, /ORDER BY l2\.timestamp DESC, l2\.location_id DESC/);
      assert.match(sql, /s\.schedule_date = CURDATE\(\)/);
      assert.deepEqual(params, ['R1', 'R1', 'R1']);
      return [[{ bus_id: 'B1', default_route_id: 'R1', latitude: null, longitude: null, location_time: null }]];
    };
    const invalid = await fetch(`${base}/tracking`, { headers: { Cookie: 'g5bus_session=test-session' } });
    assert.equal(invalid.status, 400);
    const response = await fetch(`${base}/tracking?route_id=R1`, { headers: { Cookie: 'g5bus_session=test-session' } });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), [{ bus_id: 'B1', default_route_id: 'R1', latitude: null, longitude: null, location_time: null }]);
    routeExists = false;
    assert.equal((await fetch(`${base}/tracking?route_id=R1`, { headers: { Cookie: 'g5bus_session=test-session' } })).status, 404);
  } finally {
    restoreAuthSession();
    console.error = originalError;
    await new Promise(resolve => server.close(resolve));
  }
});

test('vehicle route API uses saved stop coordinates', async () => {
  const restoreAuthSession = mockAdminSession(pool);
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    pool.query = async sql => sql.includes('FROM route_stop')
      ? [[{ stop_id: 'S1', latitude: '10.5', longitude: '106.5' }, { stop_id: 'S2', latitude: null, longitude: null, address: null }]]
      : [[]];
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/vehicle/route/R1`, {
      headers: { Cookie: 'g5bus_session=test-session' },
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.deepEqual(body.stops.map(stop => [stop.lat, stop.lng]), [[10.5, 106.5], [null, null]]);
  } finally {
    restoreAuthSession();
    await new Promise(resolve => server.close(resolve));
  }
});
