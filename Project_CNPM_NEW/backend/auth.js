const { createHash, randomBytes } = require('node:crypto');
const pool = require('./db');

const SESSION_COOKIE = 'g5bus_session';
const SESSION_DURATION_SECONDS = 12 * 60 * 60;

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function getSessionToken(req) {
  const authorization = req.headers.authorization || '';
  const bearerMatch = authorization.match(/^Bearer ([a-f0-9]{64})$/i);
  if (bearerMatch) return bearerMatch[1];
  const cookies = (req.headers.cookie || '').split(';');
  const sessionCookie = cookies.find(cookie => cookie.trim().startsWith(`${SESSION_COOKIE}=`));
  return sessionCookie ? sessionCookie.trim().slice(SESSION_COOKIE.length + 1) : null;
}

async function createSession(res, user) {
  const token = randomBytes(32).toString('hex');
  const tokenHash = hashToken(token);
  await pool.query(
    `INSERT INTO auth_sessions (token_hash, user_id, expires_at)
     VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ${SESSION_DURATION_SECONDS} SECOND))`,
    [tokenHash, user.user_id]
  );
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/api; Max-Age=${SESSION_DURATION_SECONDS}${secure}`
  );
  return token;
}

async function destroySession(req, res) {
  const token = getSessionToken(req);
  if (token) {
    await pool.query('DELETE FROM auth_sessions WHERE token_hash = ?', [hashToken(token)]);
  }
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/api; Max-Age=0${secure}`);
}

async function authenticate(req, res, next) {
  const token = getSessionToken(req);
  if (!token) return res.status(401).json({ message: 'Vui lòng đăng nhập' });

  try {
    const [rows] = await pool.query(
      `SELECT u.user_id, u.username, u.role, u.linked_id
       FROM auth_sessions s
       JOIN users u ON u.user_id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > NOW()
       LIMIT 1`,
      [hashToken(token)]
    );
    if (!rows.length) return res.status(401).json({ message: 'Phiên đăng nhập đã hết hạn' });
    req.user = {
      id: rows[0].user_id,
      username: rows[0].username,
      role: rows[0].role,
      linked_id: rows[0].linked_id,
    };
    return next();
  } catch (error) {
    console.error('Không thể xác thực phiên đăng nhập:', error);
    return res.status(500).json({ message: 'Không thể xác thực phiên đăng nhập' });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Bạn không có quyền thực hiện chức năng này' });
    }
    return next();
  };
}

async function canAccessRoute(user, routeId) {
  if (user.role === 'admin') return true;
  if (user.role === 'parent') {
    const [rows] = await pool.query(
      `SELECT 1
       FROM student s
       LEFT JOIN bus_stop pickup_stop ON pickup_stop.stop_id = s.stop_id
       LEFT JOIN bus_stop dropoff_stop ON dropoff_stop.stop_id = s.dropoff_stop_id
       JOIN parent p ON p.parent_id = s.parent_id
       WHERE (s.route_id = ? OR pickup_stop.route_id = ? OR dropoff_stop.route_id = ?)
         AND (p.parent_id = ? OR p.user_id = ?)
       LIMIT 1`,
      [routeId, routeId, routeId, user.linked_id || '', user.id]
    );
    return rows.length > 0;
  }
  if (user.role === 'driver') {
    const [rows] = await pool.query(
      `SELECT 1 FROM bus_schedule s
       JOIN driver d ON d.driver_id = s.driver_id
       WHERE s.route_id = ? AND (d.driver_id = ? OR d.user_id = ?)
       LIMIT 1`,
      [routeId, user.linked_id || '', user.id]
    );
    return rows.length > 0;
  }
  return false;
}

async function authorizeApiAccess(req, res, next) {
  if (!req.user) return res.status(401).json({ message: 'Vui lòng đăng nhập' });
  if (req.user.role === 'admin') return next();

  const method = req.method;
  const apiPath = `${req.baseUrl}${req.path}`;
  if (req.user.role === 'parent' &&
      method === 'GET' &&
      apiPath === '/api/parents/dashboard') {
    return next();
  }
  if ((req.user.role === 'parent' || req.user.role === 'driver') &&
      method === 'GET' &&
      apiPath === '/api/drivers/dashboard' &&
      req.user.role === 'driver') {
    return next();
  }

  const routeMatch = method === 'GET' && apiPath.match(/^\/api\/routes\/([^/]+)\/stops$/);
  const trackingMatch = method === 'GET' && apiPath === '/api/vehicle/tracking';
  if (routeMatch || trackingMatch) {
    const routeId = routeMatch ? decodeURIComponent(routeMatch[1]) : req.query.route_id;
    if (typeof routeId !== 'string' || !routeId.trim()) {
      return res.status(400).json({ message: 'Mã tuyến không hợp lệ' });
    }
    try {
      if (await canAccessRoute(req.user, routeId)) return next();
      return res.status(403).json({ message: 'Bạn không có quyền xem tuyến này' });
    } catch (error) {
      console.error('Không thể kiểm tra quyền truy cập tuyến:', error);
      return res.status(500).json({ message: 'Không thể kiểm tra quyền truy cập tuyến' });
    }
  }

  return res.status(403).json({ message: 'Vai trò của bạn không được phép truy cập chức năng này' });
}

module.exports = {
  authenticate,
  authorizeApiAccess,
  createSession,
  destroySession,
  requireRole,
};
