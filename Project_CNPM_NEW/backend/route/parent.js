const express = require('express');
const pool = require('../db.js');

const router = express.Router();
const fields = ['user_id', 'name', 'phone', 'age', 'sex', 'email'];
const textLimits = { name: 100, phone: 15, email: 255 };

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
