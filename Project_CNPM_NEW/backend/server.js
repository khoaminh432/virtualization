const express = require('express');
const cors = require('cors');

// 1. Import file route
const studentRoutes = require('./route/student.js');
const parentRoutes = require('./route/parent.js');
const signinRoute = require('./signinRoute');
const vehicleRoutes = require('./routes/vehicleRoutes');
const thongKeRoutes = require('./routes/thongKeRoutes'); // import route thống kê
const driverRoutes = require('./route/driver.js');
const busRoutes = require('./route/bus.js');
const scheduleRoutes = require('./route/schedule.js');
const routeRoutes = require('./route/route.js');
const stopRoutes = require('./route/stops.js');
const notificationRoutes = require('./route/notification.js');
const { initializeDatabase } = require('./db/initialize');
const { authenticate, authorizeApiAccess } = require('./auth');
const app = express();
const PORT = process.env.PORT||5000; 
const corsOrigins = [
  "http://localhost:3000",
  "http://localhost:5001",
  "http://localhost:5173",
  "http://localhost:5000",
  ...(process.env.CORS_ORIGIN || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
];

// Middleware
app.use(cors({
  origin: corsOrigins,
  credentials: true
}));
app.use(express.json());

// 2. Chỉ dẫn cho server: 
app.use('/api', signinRoute);
app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
});
app.use('/api', authenticate, authorizeApiAccess);
// http://localhost:5000/api/vehicle/routes
// http://localhost:5000/api/vehicle/route/TD1
// http://localhost:5000/api/thongke

app.use('/api/vehicle', vehicleRoutes);
app.use('/api/thongke', thongKeRoutes);
app.use('/api/drivers', driverRoutes);
app.use('/api/buses', busRoutes);
app.use('/api/schedules', scheduleRoutes);
app.use('/api/routes', routeRoutes);
app.use('/api/stops', stopRoutes);
app.use('/api/notifications', notificationRoutes);

app.use('/api/students', studentRoutes);
app.use('/api/parents', parentRoutes);

app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
});

/* ==================================================================
 * CRON JOB: TỰ ĐỘNG QUÉT VÀ GỬI THÔNG BÁO (CHẠY MỖI PHÚT)
 * ================================================================== */

async function startServer() {
  await initializeDatabase();
  return app.listen(PORT, () => {
    console.log(`Backend server đang chạy tại http://localhost:${PORT}`);
  });
}

if (require.main === module) {
  startServer().catch((error) => {
    console.error('Không thể khởi động backend:', error);
    process.exitCode = 1;
  });
}

module.exports = app;
module.exports.startServer = startServer;
