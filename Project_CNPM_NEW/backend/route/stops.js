const express = require('express');
const { randomBytes } = require('node:crypto');
const pool = require('../db');

const router = express.Router();

function validateStop(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      Object.keys(body).some(key => !['stop_name', 'address', 'lat', 'lng'].includes(key)) ||
      typeof body.stop_name !== 'string' || !body.stop_name.trim() || body.stop_name.trim().length > 100) {
    return 'Tên điểm dừng không hợp lệ';
  }
  if (body.address != null && (typeof body.address !== 'string' || body.address.trim().length > 255)) {
    return 'Địa chỉ không hợp lệ hoặc vượt quá 255 ký tự';
  }
  const hasLat = body.lat != null;
  const hasLng = body.lng != null;
  if (hasLat !== hasLng || (hasLat &&
      (typeof body.lat !== 'number' || !Number.isFinite(body.lat) || body.lat < -90 || body.lat > 90 ||
       typeof body.lng !== 'number' || !Number.isFinite(body.lng) || body.lng < -180 || body.lng > 180))) {
    return 'Tọa độ không hợp lệ';
  }
  if (!hasLat && !body.address?.trim()) return 'Cần địa chỉ hoặc tọa độ điểm dừng';
  return null;
}

router.get('/', async (req, res) => {
  try {
    const [stops] = await pool.query(`
      SELECT bs.stop_id, bs.stop_name, bs.address, bs.latitude, bs.longitude,
        GROUP_CONCAT(r.route_name ORDER BY r.route_name SEPARATOR ', ') AS route_names,
        COUNT(DISTINCT rs.route_id) AS route_count,
        (SELECT COUNT(DISTINCT s.student_id) FROM student s
         WHERE s.stop_id = bs.stop_id OR s.dropoff_stop_id = bs.stop_id) AS student_count
      FROM bus_stop bs
      LEFT JOIN route_stop rs ON rs.stop_id = bs.stop_id
      LEFT JOIN route r ON r.route_id = rs.route_id
      GROUP BY bs.stop_id, bs.stop_name, bs.address, bs.latitude, bs.longitude
      ORDER BY bs.stop_name, bs.stop_id
    `);
    res.json({ success: true, data: stops });
  } catch (error) {
    console.error('Không thể tải điểm dừng:', error);
    res.status(500).json({ success: false, message: 'Không thể tải danh sách điểm dừng' });
  }
});

router.post('/', async (req, res) => {
  const error = validateStop(req.body);
  if (error) return res.status(400).json({ success: false, message: error });
  const { stop_name, address, lat, lng } = req.body;
  const id = `S${randomBytes(9).toString('hex')}`;
  try {
    await pool.query(
      'INSERT INTO bus_stop (stop_id, stop_name, address, latitude, longitude) VALUES (?, ?, ?, ?, ?)',
      [id, stop_name.trim(), address?.trim() || null, lat ?? null, lng ?? null]
    );
    res.status(201).json({ success: true, stop_id: id });
  } catch (err) {
    console.error('Không thể tạo điểm dừng:', err);
    res.status(500).json({ success: false, message: 'Không thể tạo điểm dừng' });
  }
});

router.put('/:id', async (req, res) => {
  const error = validateStop(req.body);
  if (error) return res.status(400).json({ success: false, message: error });
  const { stop_name, address, lat, lng } = req.body;
  try {
    const [result] = await pool.query(
      'UPDATE bus_stop SET stop_name = ?, address = ?, latitude = ?, longitude = ? WHERE stop_id = ?',
      [stop_name.trim(), address?.trim() || null, lat ?? null, lng ?? null, req.params.id]
    );
    if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Không tìm thấy điểm dừng' });
    res.json({ success: true, message: 'Đã cập nhật điểm dừng' });
  } catch (err) {
    console.error('Không thể cập nhật điểm dừng:', err);
    res.status(500).json({ success: false, message: 'Không thể cập nhật điểm dừng' });
  }
});

router.delete('/:id', async (req, res) => {
  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [stops] = await connection.query('SELECT stop_id FROM bus_stop WHERE stop_id = ? FOR UPDATE', [req.params.id]);
    if (!stops.length) {
      await connection.rollback();
      return res.status(404).json({ success: false, message: 'Không tìm thấy điểm dừng' });
    }
    for (const sql of [
      'SELECT stop_id FROM route_stop WHERE stop_id = ? LIMIT 1 FOR UPDATE',
      'SELECT student_id FROM student WHERE stop_id = ? OR dropoff_stop_id = ? LIMIT 1 FOR UPDATE',
      'SELECT pickup_id FROM student_pickup WHERE stop_id = ? LIMIT 1 FOR UPDATE',
    ]) {
      const [rows] = await connection.query(sql, sql.includes('dropoff_stop_id') ? [req.params.id, req.params.id] : [req.params.id]);
      if (rows.length) {
        await connection.rollback();
        return res.status(409).json({ success: false, message: 'Không thể xóa điểm dừng đang liên kết với tuyến hoặc học sinh' });
      }
    }
    await connection.query('DELETE FROM bus_stop WHERE stop_id = ?', [req.params.id]);
    await connection.commit();
    res.json({ success: true, message: 'Đã xóa điểm dừng' });
  } catch (err) {
    if (connection) {
      try { await connection.rollback(); } catch (rollbackError) { console.error('Lỗi hoàn tác xóa điểm dừng:', rollbackError); }
    }
    console.error('Không thể xóa điểm dừng:', err);
    res.status(500).json({ success: false, message: 'Không thể xóa điểm dừng' });
  } finally {
    if (connection) connection.release();
  }
});

module.exports = router;
