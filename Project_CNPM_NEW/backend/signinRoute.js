// signinRoute.js: Nhận request từ client theo URL + method.
const express = require('express');
const router = express.Router();
const { login } = require('./signinController');
const { authenticate, destroySession, requireRole } = require('./auth');
const { createUser, listUsers } = require('./userController');

router.post('/signin', login);
router.get('/me', authenticate, (req, res) => res.json({ user: req.user }));
router.post('/signout', authenticate, async (req, res) => {
  try {
    await destroySession(req, res);
    res.json({ message: 'Đã đăng xuất' });
  } catch (error) {
    console.error('Không thể kết thúc phiên đăng nhập:', error);
    res.status(500).json({ message: 'Không thể đăng xuất' });
  }
});
router.get('/users', authenticate, requireRole('admin'), listUsers);
router.post('/users', authenticate, requireRole('admin'), createUser);

module.exports = router;