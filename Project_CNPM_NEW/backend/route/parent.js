const express = require('express');
const pool = require('../db.js');

const router = express.Router();
const fields = ['user_id', 'name', 'phone', 'age', 'sex', 'email'];
const textLimits = { name: 100, phone: 15, email: 255 };

function validIdentifier(value) {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= 20;
}

function validateParent(body, creating) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return 'Dữ liệu phụ huynh không hợp lệ';
  }
  const allowedFields = creating ? ['parent_id', ...fields] : fields;
  if (Object.keys(body).some(key => !allowedFields.includes(key))) {
    return 'Dữ liệu chứa trường không được hỗ trợ';
  }
  if (creating && (typeof body.parent_id !== 'string' || !body.parent_id.trim() || body.parent_id.length > 20)) {
    return 'Mã phụ huynh là bắt buộc và không quá 20 ký tự';
  }
  if ((creating || Object.prototype.hasOwnProperty.call(body, 'name')) &&
      (typeof body.name !== 'string' || !body.name.trim())) {
    return 'Tên phụ huynh là bắt buộc';
  }
  for (const [field, limit] of Object.entries(textLimits)) {
    if (body[field] != null && (typeof body[field] !== 'string' || body[field].length > limit)) {
      return `${field} không hợp lệ hoặc vượt quá ${limit} ký tự`;
    }
  }
  for (const field of ['user_id', 'age']) {
    if (body[field] != null && (!Number.isInteger(body[field]) || body[field] < (field === 'user_id' ? 1 : 0) || body[field] > 2147483647)) {
      return `${field} phải là số nguyên hợp lệ`;
    }
  }
  if (body.sex != null && !['Nam', 'Nữ', 'Khác'].includes(body.sex)) {
    return 'Giới tính phải là Nam, Nữ, Khác hoặc null';
  }
  if (!creating && !fields.some(field => Object.prototype.hasOwnProperty.call(body, field))) {
    return 'Cần ít nhất một trường để cập nhật';
  }
  return null;
}

function handleDatabaseError(res, error, action) {
  console.error(`Lỗi khi ${action} phụ huynh:`, error);
  if (error.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ success: false, message: 'Mã phụ huynh đã tồn tại' });
  }
  if (error.code === 'ER_NO_REFERENCED_ROW_2') {
    return res.status(400).json({ success: false, message: 'Tài khoản liên kết không tồn tại' });
  }
  return res.status(500).json({ success: false, message: `Lỗi server khi ${action} phụ huynh` });
}

router.get('/', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT parent_id, user_id, name, phone, age, sex, email FROM parent ORDER BY parent_id');
    res.json({ success: true, data: rows, count: rows.length });
  } catch (error) {
    handleDatabaseError(res, error, 'lấy danh sách');
  }
});

router.get('/dashboard', async (req, res) => {
  const { parentId, userId } = req.query;
  const isParent = req.user?.role === 'parent';
  if ((!isParent && ((!validIdentifier(parentId) && parentId != null) ||
      ((!Number.isInteger(Number(userId)) || Number(userId) <= 0) && userId != null) ||
      (parentId == null && userId == null)))) {
    return res.status(400).json({ message: 'Thiếu thông tin phụ huynh hợp lệ' });
  }

  try {
    const values = [];
    let where;
    if (isParent && req.user.linked_id) {
      where = 'p.parent_id = ?';
      values.push(req.user.linked_id);
    } else if (isParent) {
      where = 'p.user_id = ?';
      values.push(req.user.id);
    } else if (validIdentifier(parentId)) {
      where = 'p.parent_id = ?';
      values.push(parentId.trim());
    } else {
      where = 'p.user_id = ?';
      values.push(Number(userId));
    }
    const [parents] = await pool.query(
      `SELECT p.parent_id, p.user_id, p.name, p.phone, p.email
       FROM parent p WHERE ${where} LIMIT 1`,
      values
    );
    if (!parents.length) return res.status(404).json({ message: 'Không tìm thấy thông tin phụ huynh' });

    const parent = parents[0];
    const [students] = await pool.query(
      `SELECT s.student_id, s.name, s.school_name, s.class_name, s.gender,
        COALESCE(s.route_id, pickup_stop.route_id, dropoff_stop.route_id) AS route_id,
        pickup_stop.stop_name AS pickup_stop_name, pickup_stop.address AS pickup_address,
        dropoff_stop.stop_name AS dropoff_stop_name, dropoff_stop.address AS dropoff_address,
        sp.status AS pickup_status, sp.pickup_time, sp.dropoff_time
       FROM student s
       LEFT JOIN bus_stop pickup_stop ON pickup_stop.stop_id = s.stop_id
       LEFT JOIN bus_stop dropoff_stop ON dropoff_stop.stop_id = s.dropoff_stop_id
       LEFT JOIN student_pickup sp ON sp.pickup_id = (
         SELECT sp2.pickup_id FROM student_pickup sp2
         WHERE sp2.student_id = s.student_id
         ORDER BY COALESCE(sp2.pickup_time, sp2.dropoff_time) DESC, sp2.pickup_id DESC LIMIT 1
       )
       WHERE s.parent_id = ?
       ORDER BY s.name, s.student_id`,
      [parent.parent_id]
    );

    const routeIds = [...new Set(students.map(student => student.route_id).filter(Boolean))];
    let routes = [];
    if (routeIds.length) {
      [routes] = await pool.query(
        `SELECT r.route_id, r.route_name, r.start_point, r.end_point,
          r.planned_start, r.planned_end, r.status AS route_status,
          b.bus_id, b.license_plate, b.status AS bus_status,
          b.departure_status, d.name AS driver_name, d.phone AS driver_phone,
          l.latitude, l.longitude, l.vi_tri_text, l.timestamp AS location_time
         FROM route r
         LEFT JOIN bus b ON b.bus_id = (
           SELECT b2.bus_id FROM bus b2
           WHERE b2.default_route_id = r.route_id OR EXISTS (
             SELECT 1 FROM bus_schedule bs2
             WHERE bs2.bus_id = b2.bus_id AND bs2.route_id = r.route_id
               AND bs2.schedule_date = CURDATE()
           )
           ORDER BY EXISTS (
             SELECT 1 FROM bus_schedule bs3
             WHERE bs3.bus_id = b2.bus_id AND bs3.route_id = r.route_id
               AND bs3.schedule_date = CURDATE()
           ) DESC, b2.bus_id LIMIT 1
         )
         LEFT JOIN driver d ON d.driver_id = (
           SELECT bs.driver_id FROM bus_schedule bs
           WHERE bs.bus_id = b.bus_id AND bs.route_id = r.route_id
             AND bs.schedule_date = CURDATE()
           ORDER BY bs.start_time LIMIT 1
         )
         LEFT JOIN bus_location l ON l.location_id = (
           SELECT l2.location_id FROM bus_location l2
           WHERE l2.bus_id = b.bus_id
           ORDER BY l2.timestamp DESC, l2.location_id DESC LIMIT 1
         )
         WHERE r.route_id IN (?)`,
        [routeIds]
      );
    }

    const [notifications] = await pool.query(
      `SELECT n.id, n.title, n.content, n.created_at, COALESCE(nr.status, n.status) AS status
       FROM notification n
       LEFT JOIN notification_recipients nr
         ON nr.notification_id = n.id AND nr.recipient_type = 'parent' AND nr.recipient_id = ?
       WHERE n.status_sent = 'sent' AND n.recipient_type = 'parent'
         AND (nr.id IS NOT NULL OR NOT EXISTS (
           SELECT 1 FROM notification_recipients all_nr
           WHERE all_nr.notification_id = n.id AND all_nr.recipient_type = 'parent'
         ))
       ORDER BY n.created_at DESC LIMIT 8`,
      [parent.parent_id]
    );

    const routesById = new Map(routes.map(route => [route.route_id, route]));
    res.json({
      parent,
      students: students.map(student => ({
        ...student,
        route: routesById.get(student.route_id) || null,
      })),
      notifications,
    });
  } catch (error) {
    console.error('Lỗi khi lấy bảng điều khiển phụ huynh:', error);
    res.status(500).json({ message: 'Không thể tải dữ liệu theo dõi học sinh' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT parent_id, user_id, name, phone, age, sex, email FROM parent WHERE parent_id = ?',
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ success: false, message: 'Không tìm thấy phụ huynh' });
    res.json({ success: true, data: rows[0] });
  } catch (error) {
    handleDatabaseError(res, error, 'lấy thông tin');
  }
});

router.post('/', async (req, res) => {
  const validationError = validateParent(req.body, true);
  if (validationError) return res.status(400).json({ success: false, message: validationError });

  const columns = ['parent_id', ...fields.filter(field => Object.prototype.hasOwnProperty.call(req.body, field))];
  const values = columns.map(field => typeof req.body[field] === 'string' ? req.body[field].trim() : req.body[field]);
  try {
    await pool.query(
      `INSERT INTO parent (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
      values
    );
    const [rows] = await pool.query('SELECT parent_id, user_id, name, phone, age, sex, email FROM parent WHERE parent_id = ?', [values[0]]);
    res.status(201).json({ success: true, message: 'Tạo phụ huynh thành công', data: rows[0] });
  } catch (error) {
    handleDatabaseError(res, error, 'tạo');
  }
});

router.put('/:id', async (req, res) => {
  const validationError = validateParent(req.body, false);
  if (validationError) return res.status(400).json({ success: false, message: validationError });

  const columns = fields.filter(field => Object.prototype.hasOwnProperty.call(req.body, field));
  const values = columns.map(field => typeof req.body[field] === 'string' ? req.body[field].trim() : req.body[field]);
  try {
    const [result] = await pool.query(
      `UPDATE parent SET ${columns.map(field => `${field} = ?`).join(', ')} WHERE parent_id = ?`,
      [...values, req.params.id]
    );
    if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Không tìm thấy phụ huynh' });
    const [rows] = await pool.query('SELECT parent_id, user_id, name, phone, age, sex, email FROM parent WHERE parent_id = ?', [req.params.id]);
    res.json({ success: true, message: 'Cập nhật phụ huynh thành công', data: rows[0] });
  } catch (error) {
    handleDatabaseError(res, error, 'cập nhật');
  }
});

router.delete('/:id', async (req, res) => {
  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [parents] = await connection.query('SELECT parent_id FROM parent WHERE parent_id = ? FOR UPDATE', [req.params.id]);
    if (!parents.length) {
      await connection.commit();
      return res.status(404).json({ success: false, message: 'Không tìm thấy phụ huynh' });
    }
    const [students] = await connection.query('SELECT student_id FROM student WHERE parent_id = ? LIMIT 1 FOR UPDATE', [req.params.id]);
    if (students.length) {
      await connection.commit();
      return res.status(409).json({ success: false, message: 'Không thể xóa phụ huynh đang liên kết với học sinh' });
    }
    await connection.query('DELETE FROM parent WHERE parent_id = ?', [req.params.id]);
    await connection.commit();
    res.json({ success: true, message: 'Xóa phụ huynh thành công' });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error('Lỗi khi hoàn tác xóa phụ huynh:', rollbackError);
      }
    }
    handleDatabaseError(res, error, 'xóa');
  } finally {
    if (connection) connection.release();
  }
});

module.exports = router;
