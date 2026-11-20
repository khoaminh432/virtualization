const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const pool = require('../db');
const studentRoutes = require('../route/student');

test('student stop lookup returns stops and reports database errors', async () => {
  const originalQuery = pool.query;
  const stops = [
    { stop_id: 'STOP1', stop_name: 'School', route_id: 'R1', route_name: 'Route 1', address: 'Street A' },
    { stop_id: 'STOP2', stop_name: 'School', route_id: null, route_name: null, address: null },
  ];
  const app = express();
  app.use('/api/students', studentRoutes);
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}/api/students/options/stops`;
  try {
    pool.query = async () => [stops];
    let response = await fetch(url);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { success: true, data: stops });

    pool.query = async () => { throw new Error('Database unavailable'); };
    const originalError = console.error;
    console.error = () => {};
    try {
      response = await fetch(url);
      assert.equal(response.status, 500);
      assert.deepEqual(await response.json(), { success: false, message: 'Lỗi server khi lấy danh sách điểm dừng' });
    } finally {
      console.error = originalError;
    }
  } finally {
    pool.query = originalQuery;
    await new Promise(resolve => server.close(resolve));
  }
});
