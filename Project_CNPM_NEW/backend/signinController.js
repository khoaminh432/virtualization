const { getUserByUsername } = require('./signinModel');
const bcrypt = require('bcrypt');
const pool = require('./db');
const { createSession } = require('./auth');

const login = async (req, res) => {
  try {
    const { tai_khoan, matkhau } = req.body || {};
    if (typeof tai_khoan !== 'string' || typeof matkhau !== 'string') {
      return res.status(400).json({ message: 'Vui lòng nhập đầy đủ thông tin' });
    }

    const rows = await getUserByUsername(tai_khoan);

    if (rows.length === 0) {
      return res.status(401).json({ message: "Tài khoản không tồn tại" });
    }
    const user = rows[0];
    const hashedPassword = /^\$2[aby]\$/.test(user.password);
    const passwordMatches = hashedPassword
      ? await bcrypt.compare(matkhau, user.password)
      : matkhau === user.password;
    if (!passwordMatches) {
      return res.status(401).json({ message: "Mật khẩu sai" });
    }
    if (!hashedPassword) {
      const passwordHash = await bcrypt.hash(matkhau, 12);
      await pool.query('UPDATE users SET password = ? WHERE user_id = ?', [passwordHash, user.user_id]);
    }
    const token = await createSession(res, user);
    return res.json({
      message: "Đăng nhập thành công",
      token,
      user: {
        id: user.user_id,
        username: user.username,
        role: user.role,
        linked_id: user.linked_id,
      }
    });
  } catch (err) {
    console.error("LOGIN ERROR:", err.code || err.name, err.message);
    return res.status(500).json({ message: "Lỗi server" });
  }
};


module.exports = { login };