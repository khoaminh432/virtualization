const express = require('express');
const router = express.Router();
const { getRoute, getAllRoutes } = require('../controllers/vehicleController');
const pool = require('../db');

router.get('/tracking', async (req, res) => {
  const routeId = req.query.route_id;
  if (typeof routeId !== 'string' || !routeId.trim() || routeId.length > 20) {
    return res.status(400).json({ message: 'Mã tuyến không hợp lệ' });
  }
  try {
    const [routes] = await pool.query('SELECT route_id FROM route WHERE route_id = ?', [routeId]);
    if (!routes.length) return res.status(404).json({ message: 'Không tìm thấy tuyến' });
    const [buses] = await pool.query(`
      SELECT b.bus_id, b.license_plate, b.status, b.departure_status, b.default_route_id,
        EXISTS(SELECT 1 FROM bus_schedule s WHERE s.bus_id = b.bus_id
               AND s.route_id = ? AND s.schedule_date = CURDATE()) AS scheduled_today,
        l.latitude, l.longitude, l.timestamp AS location_time, l.vi_tri_text
      FROM bus b
      LEFT JOIN bus_location l ON l.location_id = (
        SELECT l2.location_id FROM bus_location l2 WHERE l2.bus_id = b.bus_id
        ORDER BY l2.timestamp DESC, l2.location_id DESC LIMIT 1
      )
      WHERE b.default_route_id = ? OR EXISTS (
        SELECT 1 FROM bus_schedule s WHERE s.bus_id = b.bus_id
        AND s.route_id = ? AND s.schedule_date = CURDATE()
      )
      ORDER BY b.bus_id
    `, [routeId, routeId, routeId]);
    res.json(buses);
  } catch (error) {
    console.error('Không thể tải xe theo tuyến:', error);
    res.status(500).json({ message: 'Không thể tải xe theo tuyến' });
  }
});

// API lấy tuyến theo route_id
router.get('/route/:route_id', getRoute);

// API lấy tất cả tuyến
router.get('/routes', getAllRoutes);

module.exports = router;
