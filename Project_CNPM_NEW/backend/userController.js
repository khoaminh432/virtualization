const bcrypt = require('bcrypt');
const pool = require('./db');

const ROLES = new Set(['admin', 'driver', 'parent']);

async function listUsers(req, res) {
  try {
    const [users] = await pool.query(
      'SELECT user_id, username, role, linked_id, created_at FROM users ORDER BY user_id DESC'
    );
    res.json(users);
  } catch (error) {
    console.error('Không thể lấy danh sách tài khoản:', error);
    res.status(500).json({ message: 'Không thể lấy danh sách tài khoản' });
  }
}

async function createUser(req, res) {
  const { username, password, role, linked_id } = req.body || {};
  if (typeof username !== 'string' || !/^[a-zA-Z0-9._-]{3,50}$/.test(username.trim())) {
    return res.status(400).json({ message: 'Tên tài khoản cần từ 3-50 ký tự (chữ, số, ., _, -)' });
  }
  if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
    return res.status(400).json({ message: 'Mật khẩu cần từ 8-72 ký tự' });
  }
  if (!ROLES.has(role)) {
    return res.status(400).json({ message: 'Vai trò không hợp lệ' });
  }
  if (linked_id != null && (typeof linked_id !== 'string' || !linked_id.trim() || linked_id.trim().length > 20)) {
    return res.status(400).json({ message: 'Mã liên kết không hợp lệ' });
  }
  if (role !== 'admin' && !linked_id) {
    return res.status(400).json({ message: 'Tài khoản tài xế/phụ huynh cần mã hồ sơ liên kết' });
  }
  if (role === 'admin' && linked_id) {
    return res.status(400).json({ message: 'Tài khoản admin không cần mã liên kết' });
  }

  const normalizedUsername = username.trim();
  const linkedId = linked_id ? linked_id.trim() : null;
  const profileTable = role === 'driver' ? 'driver' : role === 'parent' ? 'parent' : null;
  const profileKey = role === 'driver' ? 'driver_id' : role === 'parent' ? 'parent_id' : null;

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    if (linkedId && profileTable) {
      const [profiles] = await connection.query(
        `SELECT ${profileKey}, user_id FROM ${profileTable} WHERE ${profileKey} = ? FOR UPDATE`,
        [linkedId]
      );
      if (!profiles.length) {
        await connection.rollback();
        return res.status(400).json({ message: 'Không tìm thấy hồ sơ liên kết theo vai trò đã chọn' });
      }
      if (profiles[0].user_id != null) {
        await connection.rollback();
        return res.status(409).json({ message: 'Hồ sơ này đã được liên kết với tài khoản khác' });
      }
      const [linkedAccounts] = await connection.query(
        'SELECT user_id FROM users WHERE role = ? AND linked_id = ? FOR UPDATE',
        [role, linkedId]
      );
      if (linkedAccounts.length) {
        await connection.rollback();
        return res.status(409).json({ message: 'Hồ sơ này đã được liên kết với tài khoản khác' });
      }
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const [result] = await connection.query(
      'INSERT INTO users (username, password, role, linked_id) VALUES (?, ?, ?, ?)',
      [normalizedUsername, passwordHash, role, linkedId]
    );
    await connection.commit();
    res.status(201).json({
      user_id: result.insertId,
      username: normalizedUsername,
      role,
      linked_id: linkedId,
    });
  } catch (error) {
    if (connection) await connection.rollback();
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'Tên tài khoản đã tồn tại' });
    }
    console.error('Không thể tạo tài khoản:', error);
    return res.status(500).json({ message: 'Không thể tạo tài khoản' });
  } finally {
    if (connection) connection.release();
  }
}

module.exports = { createUser, listUsers };
