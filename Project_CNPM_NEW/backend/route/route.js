// File: backend/route/route.js
const express = require('express');
const { randomBytes } = require('node:crypto');
const router = express.Router();
const pool = require('../db.js');

/* ==========================================================
 * LẤY DANH SÁCH TUYẾN (GET /api/routes)
 * Dùng cho dropdown
 * ========================================================== */
router.get('/', async (req, res) => {
  try {
    // Lấy tất cả thông tin để hiển thị dropdown rõ ràng
    const sql = `
      SELECT r.*,
        (SELECT COUNT(*) FROM student s
         JOIN bus_stop bs ON s.stop_id = bs.stop_id
         WHERE bs.route_id = r.route_id) AS student_count
      FROM route r
      ORDER BY r.route_id ASC
    `;
    const [routes] = await pool.query(sql);
    res.json(routes);
  } catch (err) {
    console.error("Lỗi khi lấy danh sách tuyến:", err.sqlMessage || err.message);
    res.status(500).json({ error: 'Lỗi máy chủ' });
  }
});

const fields = ['route_name', 'start_point', 'end_point', 'planned_start', 'planned_end', 'status'];

function validateRoute(body, creating) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return 'Dữ liệu tuyến không hợp lệ';
  const allowed = creating ? ['route_id', 'stop_ids', 'new_stops', ...fields] : fields;
  if (Object.keys(body).some(key => !allowed.includes(key))) return 'Dữ liệu chứa trường không được hỗ trợ';
  if (creating && (typeof body.route_id !== 'string' || !body.route_id.trim() || body.route_id.trim().length > 20)) {
    return 'Mã tuyến là bắt buộc và không quá 20 ký tự';
  }
  if ((creating || Object.prototype.hasOwnProperty.call(body, 'route_name')) &&
      (typeof body.route_name !== 'string' || !body.route_name.trim() || body.route_name.trim().length > 100)) {
    return 'Tên tuyến là bắt buộc và không quá 100 ký tự';
  }
  for (const field of ['start_point', 'end_point']) {
    if (body[field] != null && (typeof body[field] !== 'string' || body[field].trim().length > 150)) {
      return `${field} không hợp lệ hoặc vượt quá 150 ký tự`;
    }
  }
  for (const field of ['planned_start', 'planned_end']) {
    if (body[field] != null && (typeof body[field] !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(body[field]))) {
      return `${field} phải có định dạng giờ HH:MM`;
    }
  }
  if (body.status != null && !['Đang hoạt động', 'Ngưng hoạt động', 'Bảo trì'].includes(body.status)) {
    return 'Trạng thái tuyến không hợp lệ';
  }
  if (creating && body.stop_ids !== undefined &&
      (!Array.isArray(body.stop_ids) || body.stop_ids.some(id => typeof id !== 'string' || !id.trim() || id.length > 20) ||
       new Set(body.stop_ids).size !== body.stop_ids.length)) {
    return 'Danh sách điểm dừng không hợp lệ';
  }
  if (creating && body.new_stops !== undefined &&
      (!Array.isArray(body.new_stops) || body.new_stops.some(stop => !validStop(stop)))) {
    return 'Tên và địa chỉ điểm dừng là bắt buộc';
  }
  if (!creating && !fields.some(field => Object.prototype.hasOwnProperty.call(body, field))) {
    return 'Cần ít nhất một trường để cập nhật';
  }
  return null;
}

function validStop(stop) {
  return stop && typeof stop === 'object' && !Array.isArray(stop) &&
    Object.keys(stop).every(key => ['stop_name', 'address'].includes(key)) &&
    typeof stop.stop_name === 'string' && stop.stop_name.trim().length > 0 && stop.stop_name.trim().length <= 100 &&
    typeof stop.address === 'string' && stop.address.trim().length > 0 && stop.address.trim().length <= 255;
}

async function insertStop(connection, routeId, stop, order) {
  const id = `S${randomBytes(9).toString('hex')}`;
  await connection.query(
    'INSERT INTO bus_stop (stop_id, route_id, stop_name, address, stop_order) VALUES (?, ?, ?, ?, ?)',
    [id, routeId, stop.stop_name.trim(), stop.address.trim(), order]
  );
  return id;
}

function routeError(res, error, action) {
  console.error(`Lỗi khi ${action} tuyến:`, error);
  if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'Mã tuyến đã tồn tại' });
  return res.status(500).json({ message: `Lỗi server khi ${action} tuyến` });
}

router.post('/', async (req, res) => {
  const validationError = validateRoute(req.body, true);
  if (validationError) return res.status(400).json({ message: validationError });

  const columns = ['route_id', ...fields.filter(field => Object.prototype.hasOwnProperty.call(req.body, field))];
  const values = columns.map(field => typeof req.body[field] === 'string' ? req.body[field].trim() : req.body[field]);
  const stopIds = req.body.stop_ids || [];
  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    await connection.query(`INSERT INTO route (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`, values);
    if (stopIds.length) {
      const [result] = await connection.query(
        `UPDATE bus_stop SET route_id = ? WHERE route_id IS NULL AND stop_id IN (${stopIds.map(() => '?').join(', ')})`,
        [values[0], ...stopIds]
      );
      if (result.affectedRows !== stopIds.length) {
        await connection.rollback();
        return res.status(409).json({ message: 'Điểm dừng không tồn tại hoặc đã thuộc tuyến khác. Vui lòng tải lại danh sách.' });
      }
      for (let i = 0; i < stopIds.length; i++) {
        await connection.query('UPDATE bus_stop SET stop_order = ? WHERE route_id = ? AND stop_id = ?', [i + 1, values[0], stopIds[i]]);
      }
    }
    for (const [index, stop] of (req.body.new_stops || []).entries()) {
      await insertStop(connection, values[0], stop, stopIds.length + index + 1);
    }
    await connection.commit();
    res.status(201).json({ message: 'Tạo tuyến thành công' });
  } catch (error) {
    if (connection) {
      try { await connection.rollback(); } catch (rollbackError) { console.error('Lỗi hoàn tác tạo tuyến:', rollbackError); }
    }
    routeError(res, error, 'tạo');
  } finally {
    if (connection) connection.release();
  }
});

router.get('/:id/stops', async (req, res) => {
  try {
    const [routes] = await pool.query('SELECT route_id FROM route WHERE route_id = ?', [req.params.id]);
    if (!routes.length) return res.status(404).json({ message: 'Không tìm thấy tuyến' });
    const [stops] = await pool.query(
      'SELECT stop_id, stop_name, address, stop_order FROM bus_stop WHERE route_id = ? ORDER BY stop_order IS NULL, stop_order, stop_id',
      [req.params.id]
    );
    res.json(stops);
  } catch (error) {
    routeError(res, error, 'lấy điểm dừng của');
  }
});

router.post('/:id/stops', async (req, res) => {
  const { stop_name, address, position, expected_stop_ids } = req.body || {};
  if (!validStop({ stop_name, address }) || !Number.isInteger(position) || position < 1 ||
      !Array.isArray(expected_stop_ids) || expected_stop_ids.some(id => typeof id !== 'string') ||
      Object.keys(req.body || {}).some(key => !['stop_name', 'address', 'position', 'expected_stop_ids'].includes(key))) {
    return res.status(400).json({ message: 'Tên, địa chỉ và vị trí điểm dừng không hợp lệ' });
  }
  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [routes] = await connection.query('SELECT route_id FROM route WHERE route_id = ? FOR UPDATE', [req.params.id]);
    if (!routes.length) {
      await connection.rollback();
      return res.status(404).json({ message: 'Không tìm thấy tuyến' });
    }
    const [stops] = await connection.query(
      'SELECT stop_id FROM bus_stop WHERE route_id = ? ORDER BY stop_order IS NULL, stop_order, stop_id FOR UPDATE',
      [req.params.id]
    );
    if (position > stops.length + 1 || stops.length !== expected_stop_ids.length ||
        stops.some((stop, index) => stop.stop_id !== expected_stop_ids[index])) {
      await connection.rollback();
      return res.status(409).json({ message: 'Danh sách điểm dừng đã thay đổi. Vui lòng tải lại.' });
    }
    const id = await insertStop(connection, req.params.id, { stop_name, address }, position);
    stops.splice(position - 1, 0, { stop_id: id });
    for (const [index, stop] of stops.entries()) {
      await connection.query('UPDATE bus_stop SET stop_order = ? WHERE route_id = ? AND stop_id = ?', [index + 1, req.params.id, stop.stop_id]);
    }
    await connection.commit();
    res.status(201).json({ message: 'Thêm điểm dừng thành công', stop_id: id });
  } catch (error) {
    if (connection) {
      try { await connection.rollback(); } catch (rollbackError) { console.error('Lỗi hoàn tác thêm điểm dừng:', rollbackError); }
    }
    routeError(res, error, 'thêm điểm dừng cho');
  } finally {
    if (connection) connection.release();
  }
});

router.put('/:id', async (req, res) => {
  const validationError = validateRoute(req.body, false);
  if (validationError) return res.status(400).json({ message: validationError });
  const columns = fields.filter(field => Object.prototype.hasOwnProperty.call(req.body, field));
  const values = columns.map(field => typeof req.body[field] === 'string' ? req.body[field].trim() : req.body[field]);
  try {
    const [result] = await pool.query(`UPDATE route SET ${columns.map(field => `${field} = ?`).join(', ')} WHERE route_id = ?`, [...values, req.params.id]);
    if (!result.affectedRows) return res.status(404).json({ message: 'Không tìm thấy tuyến' });
    res.json({ message: 'Cập nhật tuyến thành công' });
  } catch (error) {
    routeError(res, error, 'cập nhật');
  }
});

router.delete('/:id', async (req, res) => {
  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [routes] = await connection.query('SELECT route_id FROM route WHERE route_id = ? FOR UPDATE', [req.params.id]);
    if (!routes.length) {
      await connection.commit();
      return res.status(404).json({ message: 'Không tìm thấy tuyến' });
    }
    for (const sql of [
      'SELECT stop_id FROM bus_stop WHERE route_id = ? LIMIT 1 FOR UPDATE',
      'SELECT bus_id FROM bus WHERE default_route_id = ? LIMIT 1 FOR UPDATE',
      'SELECT schedule_id FROM bus_schedule WHERE route_id = ? LIMIT 1 FOR UPDATE',
    ]) {
      const [rows] = await connection.query(sql, [req.params.id]);
      if (rows.length) {
        await connection.commit();
        return res.status(409).json({ message: 'Không thể xóa tuyến đang có điểm dừng, xe buýt hoặc lịch trình liên kết' });
      }
    }
    await connection.query('DELETE FROM route WHERE route_id = ?', [req.params.id]);
    await connection.commit();
    res.json({ message: 'Xóa tuyến thành công' });
  } catch (error) {
    if (connection) {
      try { await connection.rollback(); } catch (rollbackError) { console.error('Lỗi hoàn tác xóa tuyến:', rollbackError); }
    }
    routeError(res, error, 'xóa');
  } finally {
    if (connection) connection.release();
  }
});

module.exports = router;