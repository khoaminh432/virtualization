-- Dữ liệu mẫu G5BUS (địa chỉ trong TP. Hồ Chí Minh) kèm cấu trúc bảng đầy đủ.
--
-- Cách dùng: chọn database đích rồi chạy file này, ví dụ:
--   mysql -u root -p bus_map < bus_map_sample.sql
-- File dùng CREATE TABLE IF NOT EXISTS và INSERT IGNORE nên không xóa hay ghi đè
-- dữ liệu hiện có; chạy lại trên database đã có dữ liệu sẽ bỏ qua các dòng trùng khóa.
-- Cấu trúc khớp trạng thái sau migration của backend (route_stop, student.route_id,
-- auth_sessions, app_migrations), nên backend không chuyển đổi lại khi khởi động.
--
-- Đăng nhập demo: admin / tx001..tx010 / ph001..ph010, mật khẩu chung: demo123
-- (chỉ dùng cho local/demo). Dữ liệu là một thời điểm mẫu: sáng 2026-12-10 lúc 06:50.
-- Tọa độ và địa chỉ chỉ mang tính minh họa.

SET NAMES utf8mb4;
SET SQL_MODE = 'NO_AUTO_VALUE_ON_ZERO';

-- ---------------------------------------------------------------------
-- Cấu trúc bảng
-- ---------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS `users` (
  `user_id` int(11) NOT NULL AUTO_INCREMENT,
  `username` varchar(50) NOT NULL,
  `password` varchar(255) NOT NULL,
  `role` enum('admin','driver','parent') NOT NULL,
  `linked_id` varchar(20) DEFAULT NULL COMMENT 'ID liên kết với driver hoặc parent',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`user_id`),
  UNIQUE KEY `username` (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `route` (
  `route_id` varchar(20) NOT NULL,
  `route_name` varchar(100) DEFAULT NULL,
  `start_point` varchar(1000) DEFAULT NULL,
  `end_point` varchar(1000) DEFAULT NULL,
  `planned_start` time DEFAULT NULL,
  `planned_end` time DEFAULT NULL,
  `total_students` int(11) DEFAULT 0,
  `status` enum('Đang hoạt động','Ngưng hoạt động','Bảo trì') DEFAULT 'Đang hoạt động',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`route_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `bus_stop` (
  `stop_id` varchar(20) NOT NULL,
  `route_id` varchar(20) DEFAULT NULL,
  `stop_name` varchar(100) DEFAULT NULL,
  `address` varchar(255) DEFAULT NULL,
  `stop_order` int(11) DEFAULT NULL,
  `latitude` decimal(10,7) DEFAULT NULL,
  `longitude` decimal(10,7) DEFAULT NULL,
  PRIMARY KEY (`stop_id`),
  KEY `route_id` (`route_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `route_stop` (
  `route_id` varchar(20) NOT NULL,
  `stop_id` varchar(20) NOT NULL,
  `stop_order` int(11) NULL,
  PRIMARY KEY (`route_id`, `stop_id`),
  KEY (`stop_id`),
  FOREIGN KEY (`route_id`) REFERENCES `route`(`route_id`) ON DELETE CASCADE,
  FOREIGN KEY (`stop_id`) REFERENCES `bus_stop`(`stop_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `bus` (
  `bus_id` varchar(20) NOT NULL,
  `license_plate` varchar(50) DEFAULT NULL,
  `capacity` int(11) DEFAULT NULL,
  `default_route_id` varchar(20) DEFAULT NULL,
  `status` varchar(100) DEFAULT 'Ngưng hoạt động',
  `departure_status` varchar(100) DEFAULT 'Chưa xuất phát',
  `registry` date DEFAULT NULL,
  PRIMARY KEY (`bus_id`),
  KEY `default_route_id` (`default_route_id`),
  CONSTRAINT `bus_ibfk_1` FOREIGN KEY (`default_route_id`) REFERENCES `route` (`route_id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `driver` (
  `driver_id` varchar(20) NOT NULL,
  `user_id` int(11) DEFAULT NULL,
  `name` varchar(100) DEFAULT NULL,
  `phone` varchar(15) DEFAULT NULL,
  `address` varchar(255) DEFAULT NULL,
  `email` varchar(100) DEFAULT NULL,
  `dob` date DEFAULT NULL,
  `gender` enum('Nam','Nữ','Khác') DEFAULT NULL,
  `id_card` varchar(20) DEFAULT NULL,
  `rating` decimal(2,1) DEFAULT 5.0,
  `status` varchar(50) DEFAULT 'Rảnh',
  `license_class` varchar(10) DEFAULT 'B2',
  `work_schedule` set('MON','TUE','WED','THU','FRI','SAT','SUN') DEFAULT NULL,
  `profile_image` varchar(500) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`driver_id`),
  UNIQUE KEY `id_card` (`id_card`),
  UNIQUE KEY `email` (`email`),
  KEY `user_id` (`user_id`),
  CONSTRAINT `driver_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `parent` (
  `parent_id` varchar(20) NOT NULL,
  `user_id` int(11) DEFAULT NULL,
  `name` varchar(100) DEFAULT NULL,
  `phone` varchar(15) DEFAULT NULL,
  `age` int(11) DEFAULT NULL COMMENT 'Tuổi',
  `sex` enum('Nam','Nữ','Khác') DEFAULT 'Khác',
  `email` varchar(255) DEFAULT 'Chưa nhập',
  PRIMARY KEY (`parent_id`),
  KEY `user_id` (`user_id`),
  CONSTRAINT `parent_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `student` (
  `student_id` varchar(20) NOT NULL,
  `parent_id` varchar(20) DEFAULT NULL,
  `route_id` varchar(20) DEFAULT NULL,
  `stop_id` varchar(20) DEFAULT NULL,
  `dropoff_stop_id` varchar(20) DEFAULT NULL,
  `name` varchar(100) DEFAULT NULL,
  `school_name` varchar(150) DEFAULT NULL,
  `class_name` varchar(100) DEFAULT NULL,
  `gender` enum('Nam','Nữ','Khác') DEFAULT NULL,
  PRIMARY KEY (`student_id`),
  KEY `parent_id` (`parent_id`),
  KEY `stop_id` (`stop_id`),
  KEY `dropoff_stop_id` (`dropoff_stop_id`),
  CONSTRAINT `student_ibfk_1` FOREIGN KEY (`parent_id`) REFERENCES `parent` (`parent_id`) ON DELETE CASCADE,
  CONSTRAINT `student_ibfk_2` FOREIGN KEY (`stop_id`) REFERENCES `bus_stop` (`stop_id`) ON DELETE SET NULL,
  CONSTRAINT `student_ibfk_3` FOREIGN KEY (`dropoff_stop_id`) REFERENCES `bus_stop` (`stop_id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `bus_schedule` (
  `schedule_id` varchar(50) NOT NULL,
  `route_id` varchar(20) DEFAULT NULL,
  `bus_id` varchar(20) DEFAULT NULL,
  `driver_id` varchar(20) DEFAULT NULL,
  `schedule_date` date DEFAULT NULL,
  `start_time` time DEFAULT NULL,
  `end_time` time DEFAULT NULL,
  PRIMARY KEY (`schedule_id`),
  KEY `route_id` (`route_id`),
  KEY `bus_id` (`bus_id`),
  KEY `driver_id` (`driver_id`),
  CONSTRAINT `bus_schedule_ibfk_1` FOREIGN KEY (`route_id`) REFERENCES `route` (`route_id`) ON DELETE CASCADE,
  CONSTRAINT `bus_schedule_ibfk_2` FOREIGN KEY (`bus_id`) REFERENCES `bus` (`bus_id`) ON DELETE CASCADE,
  CONSTRAINT `bus_schedule_ibfk_3` FOREIGN KEY (`driver_id`) REFERENCES `driver` (`driver_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `student_pickup` (
  `pickup_id` varchar(30) NOT NULL,
  `student_id` varchar(20) DEFAULT NULL,
  `driver_id` varchar(20) DEFAULT NULL,
  `schedule_id` varchar(50) DEFAULT NULL,
  `stop_id` varchar(20) DEFAULT NULL,
  `pickup_time` datetime DEFAULT NULL,
  `dropoff_time` datetime DEFAULT NULL,
  `status` varchar(50) DEFAULT NULL,
  PRIMARY KEY (`pickup_id`),
  KEY `student_id` (`student_id`),
  KEY `driver_id` (`driver_id`),
  KEY `schedule_id` (`schedule_id`),
  KEY `stop_id` (`stop_id`),
  CONSTRAINT `student_pickup_ibfk_1` FOREIGN KEY (`student_id`) REFERENCES `student` (`student_id`) ON DELETE CASCADE,
  CONSTRAINT `student_pickup_ibfk_2` FOREIGN KEY (`driver_id`) REFERENCES `driver` (`driver_id`) ON DELETE SET NULL,
  CONSTRAINT `student_pickup_ibfk_3` FOREIGN KEY (`schedule_id`) REFERENCES `bus_schedule` (`schedule_id`) ON DELETE CASCADE,
  CONSTRAINT `student_pickup_ibfk_4` FOREIGN KEY (`stop_id`) REFERENCES `bus_stop` (`stop_id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `bus_location` (
  `location_id` int(11) NOT NULL AUTO_INCREMENT,
  `bus_id` varchar(20) DEFAULT NULL,
  `latitude` decimal(10,8) DEFAULT NULL,
  `longitude` decimal(11,8) DEFAULT NULL,
  `vi_tri_text` varchar(255) DEFAULT NULL,
  `timestamp` datetime DEFAULT NULL,
  `is_latest` tinyint(1) DEFAULT 0,
  `nearest_stop_id` varchar(20) DEFAULT NULL,
  PRIMARY KEY (`location_id`),
  KEY `bus_id` (`bus_id`),
  KEY `nearest_stop_id` (`nearest_stop_id`),
  CONSTRAINT `bus_location_ibfk_1` FOREIGN KEY (`bus_id`) REFERENCES `bus` (`bus_id`) ON DELETE CASCADE,
  CONSTRAINT `bus_location_ibfk_2` FOREIGN KEY (`nearest_stop_id`) REFERENCES `bus_stop` (`stop_id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `bus_status_history` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `bus_id` varchar(20) NOT NULL,
  `status` enum('running','stopped','inactive') NOT NULL DEFAULT 'inactive',
  `updated_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `bus_id` (`bus_id`),
  CONSTRAINT `bus_status_history_ibfk_1` FOREIGN KEY (`bus_id`) REFERENCES `bus` (`bus_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `notification` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `recipient_type` enum('bus','driver','parent','system') NOT NULL,
  `title` varchar(255) NOT NULL,
  `content` text NOT NULL,
  `type` enum('manual','scheduled') DEFAULT 'manual',
  `scheduled_time` datetime DEFAULT NULL,
  `is_recurring` tinyint(1) DEFAULT 0,
  `recurrence_days` varchar(50) DEFAULT NULL,
  `status_sent` enum('pending','sent') DEFAULT 'sent',
  `created_at` datetime DEFAULT current_timestamp(),
  `status` enum('unread','read') NOT NULL DEFAULT 'unread',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `notification_recipients` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `notification_id` int(11) NOT NULL,
  `recipient_id` varchar(20) NOT NULL,
  `recipient_type` varchar(50) DEFAULT NULL,
  `status` enum('unread','read') DEFAULT 'unread',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `notification_id` (`notification_id`),
  CONSTRAINT `notification_recipients_ibfk_1` FOREIGN KEY (`notification_id`) REFERENCES `notification` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `auth_sessions` (
  `token_hash` CHAR(64) NOT NULL PRIMARY KEY,
  `user_id` INT NOT NULL,
  `expires_at` DATETIME NOT NULL,
  KEY `auth_sessions_user_id` (`user_id`),
  KEY `auth_sessions_expires_at` (`expires_at`),
  CONSTRAINT `auth_sessions_user_fk` FOREIGN KEY (`user_id`)
    REFERENCES `users`(`user_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `app_migrations` (
  `migration_id` VARCHAR(100) NOT NULL PRIMARY KEY
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- ---------------------------------------------------------------------
-- Dữ liệu mẫu
-- ---------------------------------------------------------------------

-- Đánh dấu migration điểm dừng dùng chung đã áp dụng (dữ liệu dưới đây đã ở dạng mới).
INSERT IGNORE INTO `app_migrations` (`migration_id`) VALUES ('shared-route-stops-v1');

-- users: 1 admin, 10 tài xế (2-11), 10 phụ huynh (12-21). Mật khẩu: demo123 (bcrypt)
INSERT IGNORE INTO `users` (`user_id`, `username`, `password`, `role`, `linked_id`, `created_at`) VALUES
(1, 'admin', '$2b$10$9LE70YM2ZKAjfooO6.wRkOorvLrtcNerOy45fGTo.LAVIRPFbT8Zi', 'admin', NULL, '2026-09-01 08:00:00'),
(2, 'tx001', '$2b$10$9LE70YM2ZKAjfooO6.wRkOorvLrtcNerOy45fGTo.LAVIRPFbT8Zi', 'driver', 'TX001', '2026-09-01 08:10:00'),
(3, 'tx002', '$2b$10$9LE70YM2ZKAjfooO6.wRkOorvLrtcNerOy45fGTo.LAVIRPFbT8Zi', 'driver', 'TX002', '2026-09-01 08:11:00'),
(4, 'tx003', '$2b$10$9LE70YM2ZKAjfooO6.wRkOorvLrtcNerOy45fGTo.LAVIRPFbT8Zi', 'driver', 'TX003', '2026-09-01 08:12:00'),
(5, 'tx004', '$2b$10$9LE70YM2ZKAjfooO6.wRkOorvLrtcNerOy45fGTo.LAVIRPFbT8Zi', 'driver', 'TX004', '2026-09-01 08:13:00'),
(6, 'tx005', '$2b$10$9LE70YM2ZKAjfooO6.wRkOorvLrtcNerOy45fGTo.LAVIRPFbT8Zi', 'driver', 'TX005', '2026-09-01 08:14:00'),
(7, 'tx006', '$2b$10$9LE70YM2ZKAjfooO6.wRkOorvLrtcNerOy45fGTo.LAVIRPFbT8Zi', 'driver', 'TX006', '2026-09-01 08:15:00'),
(8, 'tx007', '$2b$10$9LE70YM2ZKAjfooO6.wRkOorvLrtcNerOy45fGTo.LAVIRPFbT8Zi', 'driver', 'TX007', '2026-09-01 08:16:00'),
(9, 'tx008', '$2b$10$9LE70YM2ZKAjfooO6.wRkOorvLrtcNerOy45fGTo.LAVIRPFbT8Zi', 'driver', 'TX008', '2026-09-01 08:17:00'),
(10, 'tx009', '$2b$10$9LE70YM2ZKAjfooO6.wRkOorvLrtcNerOy45fGTo.LAVIRPFbT8Zi', 'driver', 'TX009', '2026-09-01 08:18:00'),
(11, 'tx010', '$2b$10$9LE70YM2ZKAjfooO6.wRkOorvLrtcNerOy45fGTo.LAVIRPFbT8Zi', 'driver', 'TX010', '2026-09-01 08:19:00'),
(12, 'ph001', '$2b$10$9LE70YM2ZKAjfooO6.wRkOorvLrtcNerOy45fGTo.LAVIRPFbT8Zi', 'parent', 'PH001', '2026-09-02 09:00:00'),
(13, 'ph002', '$2b$10$9LE70YM2ZKAjfooO6.wRkOorvLrtcNerOy45fGTo.LAVIRPFbT8Zi', 'parent', 'PH002', '2026-09-02 09:01:00'),
(14, 'ph003', '$2b$10$9LE70YM2ZKAjfooO6.wRkOorvLrtcNerOy45fGTo.LAVIRPFbT8Zi', 'parent', 'PH003', '2026-09-02 09:02:00'),
(15, 'ph004', '$2b$10$9LE70YM2ZKAjfooO6.wRkOorvLrtcNerOy45fGTo.LAVIRPFbT8Zi', 'parent', 'PH004', '2026-09-02 09:03:00'),
(16, 'ph005', '$2b$10$9LE70YM2ZKAjfooO6.wRkOorvLrtcNerOy45fGTo.LAVIRPFbT8Zi', 'parent', 'PH005', '2026-09-02 09:04:00'),
(17, 'ph006', '$2b$10$9LE70YM2ZKAjfooO6.wRkOorvLrtcNerOy45fGTo.LAVIRPFbT8Zi', 'parent', 'PH006', '2026-09-02 09:05:00'),
(18, 'ph007', '$2b$10$9LE70YM2ZKAjfooO6.wRkOorvLrtcNerOy45fGTo.LAVIRPFbT8Zi', 'parent', 'PH007', '2026-09-02 09:06:00'),
(19, 'ph008', '$2b$10$9LE70YM2ZKAjfooO6.wRkOorvLrtcNerOy45fGTo.LAVIRPFbT8Zi', 'parent', 'PH008', '2026-09-02 09:07:00'),
(20, 'ph009', '$2b$10$9LE70YM2ZKAjfooO6.wRkOorvLrtcNerOy45fGTo.LAVIRPFbT8Zi', 'parent', 'PH009', '2026-09-02 09:08:00'),
(21, 'ph010', '$2b$10$9LE70YM2ZKAjfooO6.wRkOorvLrtcNerOy45fGTo.LAVIRPFbT8Zi', 'parent', 'PH010', '2026-09-02 09:09:00');

-- route: mỗi tuyến đón học sinh ở 2 điểm đầu và trả tại trường ở điểm cuối
INSERT IGNORE INTO `route` (`route_id`, `route_name`, `start_point`, `end_point`, `planned_start`, `planned_end`, `total_students`, `status`, `created_at`) VALUES
('R01', 'Tuyến 1: Bến Thành - THPT Chuyên Trần Đại Nghĩa', 'Chợ Bến Thành, Lê Lợi, Quận 1, TP. Hồ Chí Minh', 'Trường THPT Chuyên Trần Đại Nghĩa, 20 Lý Tự Trọng, Quận 1, TP. Hồ Chí Minh', '06:00:00', '06:45:00', 2, 'Đang hoạt động', '2026-09-01 07:00:00'),
('R02', 'Tuyến 2: Hồ Con Rùa - THPT Lê Quý Đôn', 'Hồ Con Rùa, Võ Văn Tần, Quận 3, TP. Hồ Chí Minh', 'Trường THPT Lê Quý Đôn, 110 Nguyễn Thị Minh Khai, Quận 3, TP. Hồ Chí Minh', '06:05:00', '06:50:00', 2, 'Đang hoạt động', '2026-09-01 07:05:00'),
('R03', 'Tuyến 3: Chợ Bà Chiểu - THPT Gia Định', 'Chợ Bà Chiểu, Đinh Tiên Hoàng, Bình Thạnh, TP. Hồ Chí Minh', 'Trường THPT Gia Định, 195 Xô Viết Nghệ Tĩnh, Bình Thạnh, TP. Hồ Chí Minh', '06:10:00', '06:55:00', 2, 'Đang hoạt động', '2026-09-01 07:10:00'),
('R04', 'Tuyến 4: Ngã tư Phú Nhuận - THPT Phú Nhuận', 'Ngã tư Phú Nhuận, Phan Đăng Lưu, Phú Nhuận, TP. Hồ Chí Minh', 'Trường THPT Phú Nhuận, 28 Hồ Văn Huê, Phú Nhuận, TP. Hồ Chí Minh', '06:15:00', '07:00:00', 2, 'Đang hoạt động', '2026-09-01 07:15:00'),
('R05', 'Tuyến 5: Chợ Gò Vấp - THPT Nguyễn Công Trứ', 'Chợ Gò Vấp, Quang Trung, Gò Vấp, TP. Hồ Chí Minh', 'Trường THPT Nguyễn Công Trứ, 97 Quang Trung, Gò Vấp, TP. Hồ Chí Minh', '06:20:00', '07:05:00', 2, 'Đang hoạt động', '2026-09-01 07:20:00'),
('R06', 'Tuyến 6: Ngã tư Thủ Đức - THPT Thủ Đức', 'Ngã tư Thủ Đức, Võ Văn Ngân, Thủ Đức, TP. Hồ Chí Minh', 'Trường THPT Thủ Đức, 166 Kha Vạn Cân, Thủ Đức, TP. Hồ Chí Minh', '06:25:00', '07:10:00', 2, 'Đang hoạt động', '2026-09-01 07:25:00'),
('R07', 'Tuyến 7: Crescent Mall - THPT Lê Thánh Tôn', 'Crescent Mall, 101 Tôn Dật Tiên, Quận 7, TP. Hồ Chí Minh', 'Trường THPT Lê Thánh Tôn, 124 Nguyễn Thị Thập, Quận 7, TP. Hồ Chí Minh', '06:30:00', '07:15:00', 2, 'Đang hoạt động', '2026-09-01 07:30:00'),
('R08', 'Tuyến 8: Chợ Bình Tây - THPT Nguyễn Hiền', 'Chợ Bình Tây, 57A Tháp Mười, Quận 6, TP. Hồ Chí Minh', 'Trường THPT Nguyễn Hiền, 3 Dương Đình Nghệ, Quận 11, TP. Hồ Chí Minh', '06:35:00', '07:20:00', 2, 'Đang hoạt động', '2026-09-01 07:35:00'),
('R09', 'Tuyến 9: Aeon Mall Tân Phú - THPT Tân Phú', 'Aeon Mall Tân Phú, 30 Bờ Bao Tân Thắng, Tân Phú, TP. Hồ Chí Minh', 'Trường THPT Tân Phú, Tân Hương, Tân Phú, TP. Hồ Chí Minh', '06:40:00', '07:25:00', 2, 'Đang hoạt động', '2026-09-01 07:40:00'),
('R10', 'Tuyến 10: Công viên phần mềm Quang Trung - THPT Thạnh Lộc', 'Công viên phần mềm Quang Trung, Tân Chánh Hiệp, Quận 12, TP. Hồ Chí Minh', 'Trường THPT Thạnh Lộc, Thạnh Lộc 15, Quận 12, TP. Hồ Chí Minh', '06:45:00', '07:30:00', 2, 'Bảo trì', '2026-09-01 07:45:00');

-- bus_stop: route_id/stop_order để NULL như sau migration; thứ tự nằm trong route_stop
INSERT IGNORE INTO `bus_stop` (`stop_id`, `route_id`, `stop_name`, `address`, `stop_order`, `latitude`, `longitude`) VALUES
('STOP01', NULL, 'Chợ Bến Thành', 'Chợ Bến Thành, Lê Lợi, Quận 1, TP. Hồ Chí Minh', NULL, 10.7725000, 106.6980000),
('STOP02', NULL, 'Công viên 23/9', 'Công viên 23 Tháng 9, Phạm Ngũ Lão, Quận 1, TP. Hồ Chí Minh', NULL, 10.7692000, 106.6934000),
('STOP03', NULL, 'THPT Chuyên Trần Đại Nghĩa', '20 Lý Tự Trọng, Quận 1, TP. Hồ Chí Minh', NULL, 10.7782000, 106.7040000),
('STOP04', NULL, 'Hồ Con Rùa', 'Hồ Con Rùa, Võ Văn Tần, Quận 3, TP. Hồ Chí Minh', NULL, 10.7827000, 106.6958000),
('STOP05', NULL, 'Công viên Lê Văn Tám', 'Công viên Lê Văn Tám, Hai Bà Trưng, Quận 1, TP. Hồ Chí Minh', NULL, 10.7905000, 106.6921000),
('STOP06', NULL, 'THPT Lê Quý Đôn', '110 Nguyễn Thị Minh Khai, Quận 3, TP. Hồ Chí Minh', NULL, 10.7790000, 106.6890000),
('STOP07', NULL, 'Chợ Bà Chiểu', 'Chợ Bà Chiểu, Đinh Tiên Hoàng, Bình Thạnh, TP. Hồ Chí Minh', NULL, 10.8022000, 106.6963000),
('STOP08', NULL, 'Công viên Văn Thánh', 'Công viên Văn Thánh, Nguyễn Hữu Cảnh, Bình Thạnh, TP. Hồ Chí Minh', NULL, 10.7940000, 106.7110000),
('STOP09', NULL, 'THPT Gia Định', '195 Xô Viết Nghệ Tĩnh, Bình Thạnh, TP. Hồ Chí Minh', NULL, 10.8040000, 106.7117000),
('STOP10', NULL, 'Ngã tư Phú Nhuận', 'Ngã tư Phú Nhuận, Phan Đăng Lưu, Phú Nhuận, TP. Hồ Chí Minh', NULL, 10.7995000, 106.6800000),
('STOP11', NULL, 'Công viên Gia Định', 'Công viên Gia Định, Hoàng Minh Giám, Phú Nhuận, TP. Hồ Chí Minh', NULL, 10.8130000, 106.6780000),
('STOP12', NULL, 'THPT Phú Nhuận', '28 Hồ Văn Huê, Phú Nhuận, TP. Hồ Chí Minh', NULL, 10.7978000, 106.6803000),
('STOP13', NULL, 'Chợ Gò Vấp', 'Chợ Gò Vấp, Quang Trung, Gò Vấp, TP. Hồ Chí Minh', NULL, 10.8380000, 106.6650000),
('STOP14', NULL, 'Công viên Làng Hoa', 'Công viên Làng Hoa Gò Vấp, Hạnh Thông, Gò Vấp, TP. Hồ Chí Minh', NULL, 10.8340000, 106.6820000),
('STOP15', NULL, 'THPT Nguyễn Công Trứ', '97 Quang Trung, Gò Vấp, TP. Hồ Chí Minh', NULL, 10.8370000, 106.6670000),
('STOP16', NULL, 'Ngã tư Thủ Đức', 'Ngã tư Thủ Đức, Võ Văn Ngân, Thủ Đức, TP. Hồ Chí Minh', NULL, 10.8505000, 106.7655000),
('STOP17', NULL, 'Chợ Thủ Đức', 'Chợ Thủ Đức, Kha Vạn Cân, Thủ Đức, TP. Hồ Chí Minh', NULL, 10.8494000, 106.7537000),
('STOP18', NULL, 'THPT Thủ Đức', '166 Kha Vạn Cân, Thủ Đức, TP. Hồ Chí Minh', NULL, 10.8495000, 106.7545000),
('STOP19', NULL, 'Crescent Mall', '101 Tôn Dật Tiên, Quận 7, TP. Hồ Chí Minh', NULL, 10.7290000, 106.7185000),
('STOP20', NULL, 'SC VivoCity', '1058 Nguyễn Văn Linh, Quận 7, TP. Hồ Chí Minh', NULL, 10.7300000, 106.7060000),
('STOP21', NULL, 'THPT Lê Thánh Tôn', '124 Nguyễn Thị Thập, Quận 7, TP. Hồ Chí Minh', NULL, 10.7400000, 106.7020000),
('STOP22', NULL, 'Chợ Bình Tây', 'Chợ Bình Tây, 57A Tháp Mười, Quận 6, TP. Hồ Chí Minh', NULL, 10.7497000, 106.6500000),
('STOP23', NULL, 'Công viên Đầm Sen', 'Công viên Đầm Sen, 3 Hòa Bình, Quận 11, TP. Hồ Chí Minh', NULL, 10.7630000, 106.6370000),
('STOP24', NULL, 'THPT Nguyễn Hiền', '3 Dương Đình Nghệ, Quận 11, TP. Hồ Chí Minh', NULL, 10.7640000, 106.6490000),
('STOP25', NULL, 'Aeon Mall Tân Phú', '30 Bờ Bao Tân Thắng, Tân Phú, TP. Hồ Chí Minh', NULL, 10.8020000, 106.6190000),
('STOP26', NULL, 'Chợ Tân Hương', 'Chợ Tân Hương, Tân Hương, Tân Phú, TP. Hồ Chí Minh', NULL, 10.7880000, 106.6290000),
('STOP27', NULL, 'THPT Tân Phú', 'Tân Hương, Tân Phú, TP. Hồ Chí Minh', NULL, 10.7890000, 106.6270000),
('STOP28', NULL, 'Công viên phần mềm Quang Trung', 'Công viên phần mềm Quang Trung, Tân Chánh Hiệp, Quận 12, TP. Hồ Chí Minh', NULL, 10.8530000, 106.6240000),
('STOP29', NULL, 'Ngã tư Ga', 'Ngã tư Ga, Nguyễn Ảnh Thủ, Quận 12, TP. Hồ Chí Minh', NULL, 10.8440000, 106.6420000),
('STOP30', NULL, 'THPT Thạnh Lộc', 'Thạnh Lộc 15, Quận 12, TP. Hồ Chí Minh', NULL, 10.8380000, 106.6540000);

INSERT IGNORE INTO `route_stop` (`route_id`, `stop_id`, `stop_order`) VALUES
('R01', 'STOP01', 1), ('R01', 'STOP02', 2), ('R01', 'STOP03', 3),
('R02', 'STOP04', 1), ('R02', 'STOP05', 2), ('R02', 'STOP06', 3),
('R03', 'STOP07', 1), ('R03', 'STOP08', 2), ('R03', 'STOP09', 3),
('R04', 'STOP10', 1), ('R04', 'STOP11', 2), ('R04', 'STOP12', 3),
('R05', 'STOP13', 1), ('R05', 'STOP14', 2), ('R05', 'STOP15', 3),
('R06', 'STOP16', 1), ('R06', 'STOP17', 2), ('R06', 'STOP18', 3),
('R07', 'STOP19', 1), ('R07', 'STOP20', 2), ('R07', 'STOP21', 3),
('R08', 'STOP22', 1), ('R08', 'STOP23', 2), ('R08', 'STOP24', 3),
('R09', 'STOP25', 1), ('R09', 'STOP26', 2), ('R09', 'STOP27', 3),
('R10', 'STOP28', 1), ('R10', 'STOP29', 2), ('R10', 'STOP30', 3);

-- bus: XE01-XE09 chạy tuyến R01-R09; XE10 đang bảo trì cùng tuyến R10
INSERT IGNORE INTO `bus` (`bus_id`, `license_plate`, `capacity`, `default_route_id`, `status`, `departure_status`, `registry`) VALUES
('XE01', '51B-301.01', 29, 'R01', 'Đang hoạt động', 'Đã kết thúc', '2027-03-15'),
('XE02', '51B-302.02', 29, 'R02', 'Đang hoạt động', 'Đã kết thúc', '2027-04-20'),
('XE03', '51B-303.03', 16, 'R03', 'Đang hoạt động', 'Đã xuất phát', '2027-01-10'),
('XE04', '51B-304.04', 29, 'R04', 'Đang hoạt động', 'Đã xuất phát', '2027-02-18'),
('XE05', '51B-305.05', 16, 'R05', 'Đang hoạt động', 'Đã xuất phát', '2027-05-25'),
('XE06', '51B-306.06', 29, 'R06', 'Đang hoạt động', 'Đã xuất phát', '2027-06-12'),
('XE07', '51B-307.07', 16, 'R07', 'Đang hoạt động', 'Đã xuất phát', '2027-07-08'),
('XE08', '51B-308.08', 29, 'R08', 'Đang hoạt động', 'Đã xuất phát', '2027-08-19'),
('XE09', '51B-309.09', 16, 'R09', 'Đang hoạt động', 'Đã xuất phát', '2027-09-23'),
('XE10', '51B-310.10', 29, 'R10', 'Đang bảo trì', 'Chưa xuất phát', '2026-12-20');

-- driver: TX001-TX009 phụ trách XE01-XE09; TX010 nghỉ phép
INSERT IGNORE INTO `driver` (`driver_id`, `user_id`, `name`, `phone`, `address`, `email`, `dob`, `gender`, `id_card`, `rating`, `status`, `license_class`, `work_schedule`, `profile_image`, `created_at`) VALUES
('TX001', 2, 'Nguyễn Văn Hùng', '0903123401', '25 Lê Lợi, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh', 'hung.nguyen@g5bus.vn', '1985-03-15', 'Nam', '079085000101', 4.5, 'Rảnh', 'D', 'MON,TUE,WED,THU,FRI', NULL, '2026-09-01 08:10:00'),
('TX002', 3, 'Trần Văn Trí', '0903123402', '120 Võ Văn Tần, Phường 6, Quận 3, TP. Hồ Chí Minh', 'tri.tran@g5bus.vn', '1988-07-22', 'Nam', '079088000102', 4.8, 'Rảnh', 'D', 'MON,TUE,WED,THU,FRI', NULL, '2026-09-01 08:11:00'),
('TX003', 4, 'Lê Hùng Dũng', '0903123403', '45 Đinh Tiên Hoàng, Phường 1, Bình Thạnh, TP. Hồ Chí Minh', 'dung.le@g5bus.vn', '1990-12-10', 'Nam', '079090000103', 4.2, 'Đang hoạt động', 'D', 'MON,TUE,WED,THU,FRI', NULL, '2026-09-01 08:12:00'),
('TX004', 5, 'Phạm Anh Đức', '0903123404', '88 Phan Đăng Lưu, Phường 5, Phú Nhuận, TP. Hồ Chí Minh', 'duc.pham@g5bus.vn', '1987-05-08', 'Nam', '079087000104', 4.9, 'Đang hoạt động', 'D', 'MON,TUE,WED,THU,FRI', NULL, '2026-09-01 08:13:00'),
('TX005', 6, 'Ngô Minh Thi', '0903123405', '15 Quang Trung, Phường 10, Gò Vấp, TP. Hồ Chí Minh', 'thi.ngo@g5bus.vn', '1992-09-18', 'Nữ', '079092000105', 4.7, 'Đang hoạt động', 'D', 'MON,TUE,WED,THU,FRI,SAT', NULL, '2026-09-01 08:14:00'),
('TX006', 7, 'Võ Quốc Bảo', '0903123406', '60 Kha Vạn Cân, Phường Linh Chiểu, Thủ Đức, TP. Hồ Chí Minh', 'bao.vo@g5bus.vn', '1986-01-27', 'Nam', '079086000106', 4.4, 'Đang hoạt động', 'D', 'MON,TUE,WED,THU,FRI', NULL, '2026-09-01 08:15:00'),
('TX007', 8, 'Đặng Thanh Tùng', '0903123407', '210 Nguyễn Thị Thập, Phường Tân Phú, Quận 7, TP. Hồ Chí Minh', 'tung.dang@g5bus.vn', '1989-11-03', 'Nam', '079089000107', 4.6, 'Đang hoạt động', 'D', 'MON,TUE,WED,THU,FRI', NULL, '2026-09-01 08:16:00'),
('TX008', 9, 'Huỳnh Văn Long', '0903123408', '33 Tháp Mười, Phường 2, Quận 6, TP. Hồ Chí Minh', 'long.huynh@g5bus.vn', '1984-06-14', 'Nam', '079084000108', 4.3, 'Đang hoạt động', 'D', 'MON,TUE,WED,THU,FRI', NULL, '2026-09-01 08:17:00'),
('TX009', 10, 'Bùi Thị Hoa', '0903123409', '70 Tân Hương, Phường Tân Quý, Tân Phú, TP. Hồ Chí Minh', 'hoa.bui@g5bus.vn', '1991-04-30', 'Nữ', '079091000109', 4.8, 'Đang hoạt động', 'D', 'MON,TUE,WED,THU,FRI,SAT', NULL, '2026-09-01 08:18:00'),
('TX010', 11, 'Dương Văn Khải', '0903123410', '12 Nguyễn Ảnh Thủ, Phường Hiệp Thành, Quận 12, TP. Hồ Chí Minh', 'khai.duong@g5bus.vn', '1983-08-19', 'Nam', '079083000110', 4.1, 'Nghỉ phép', 'D', 'MON,TUE,WED,THU,FRI', NULL, '2026-09-01 08:19:00');

INSERT IGNORE INTO `parent` (`parent_id`, `user_id`, `name`, `phone`, `age`, `sex`, `email`) VALUES
('PH001', 12, 'Nguyễn Ngọc Lan', '0918000001', 41, 'Nữ', 'lan.nguyen@example.com'),
('PH002', 13, 'Trần Hữu Phát', '0918000002', 44, 'Nam', 'phat.tran@example.com'),
('PH003', 14, 'Hà Mỹ Hằng', '0918000003', 39, 'Nữ', 'hang.ha@example.com'),
('PH004', 15, 'Tạ Minh Thi', '0918000004', 42, 'Nữ', 'thi.ta@example.com'),
('PH005', 16, 'Lê Quang Vinh', '0918000005', 45, 'Nam', 'vinh.le@example.com'),
('PH006', 17, 'Phan Thị Thu', '0918000006', 40, 'Nữ', 'thu.phan@example.com'),
('PH007', 18, 'Đỗ Văn Khoa', '0918000007', 47, 'Nam', 'khoa.do@example.com'),
('PH008', 19, 'Vũ Thị Mai', '0918000008', 43, 'Nữ', 'mai.vu@example.com'),
('PH009', 20, 'Trịnh Công Sơn', '0918000009', 46, 'Nam', 'son.trinh@example.com'),
('PH010', 21, 'Lý Bảo Ngọc', '0918000010', 38, 'Nữ', 'ngoc.ly@example.com');

-- student: mỗi phụ huynh có 2 con cùng tuyến; đón ở điểm 1 hoặc 2, trả tại trường (điểm 3)
INSERT IGNORE INTO `student` (`student_id`, `parent_id`, `route_id`, `stop_id`, `dropoff_stop_id`, `name`, `school_name`, `class_name`, `gender`) VALUES
('HS001', 'PH001', 'R01', 'STOP01', 'STOP03', 'Nguyễn Minh Long', 'THPT Chuyên Trần Đại Nghĩa', '10A1', 'Nam'),
('HS002', 'PH001', 'R01', 'STOP02', 'STOP03', 'Nguyễn Ngọc Anh', 'THPT Chuyên Trần Đại Nghĩa', '11B2', 'Nữ'),
('HS003', 'PH002', 'R02', 'STOP04', 'STOP06', 'Trần Gia Bảo', 'THPT Lê Quý Đôn', '10A3', 'Nam'),
('HS004', 'PH002', 'R02', 'STOP05', 'STOP06', 'Trần Khánh Linh', 'THPT Lê Quý Đôn', '12A2', 'Nữ'),
('HS005', 'PH003', 'R03', 'STOP07', 'STOP09', 'Hà Thanh Tâm', 'THPT Gia Định', '11A1', 'Nữ'),
('HS006', 'PH003', 'R03', 'STOP08', 'STOP09', 'Hà Minh Quân', 'THPT Gia Định', '10A4', 'Nam'),
('HS007', 'PH004', 'R04', 'STOP10', 'STOP12', 'Tạ Hoàng Nam', 'THPT Phú Nhuận', '12A5', 'Nam'),
('HS008', 'PH004', 'R04', 'STOP11', 'STOP12', 'Tạ Bảo Châu', 'THPT Phú Nhuận', '10B1', 'Nữ'),
('HS009', 'PH005', 'R05', 'STOP13', 'STOP15', 'Lê Đức Anh', 'THPT Nguyễn Công Trứ', '11A2', 'Nam'),
('HS010', 'PH005', 'R05', 'STOP14', 'STOP15', 'Lê Phương Thảo', 'THPT Nguyễn Công Trứ', '10A2', 'Nữ'),
('HS011', 'PH006', 'R06', 'STOP16', 'STOP18', 'Phan Quốc Huy', 'THPT Thủ Đức', '12A1', 'Nam'),
('HS012', 'PH006', 'R06', 'STOP17', 'STOP18', 'Phan Thu Hà', 'THPT Thủ Đức', '11C1', 'Nữ'),
('HS013', 'PH007', 'R07', 'STOP19', 'STOP21', 'Đỗ Anh Khôi', 'THPT Lê Thánh Tôn', '10A5', 'Nam'),
('HS014', 'PH007', 'R07', 'STOP20', 'STOP21', 'Đỗ Ngọc Hân', 'THPT Lê Thánh Tôn', '12B3', 'Nữ'),
('HS015', 'PH008', 'R08', 'STOP22', 'STOP24', 'Vũ Gia Hưng', 'THPT Nguyễn Hiền', '11A3', 'Nam'),
('HS016', 'PH008', 'R08', 'STOP23', 'STOP24', 'Vũ Tuệ Minh', 'THPT Nguyễn Hiền', '10B2', 'Nữ'),
('HS017', 'PH009', 'R09', 'STOP25', 'STOP27', 'Trịnh Nhật Minh', 'THPT Tân Phú', '12A4', 'Nam'),
('HS018', 'PH009', 'R09', 'STOP26', 'STOP27', 'Trịnh Thùy Dương', 'THPT Tân Phú', '11B1', 'Nữ'),
('HS019', 'PH010', 'R10', 'STOP28', 'STOP30', 'Lý Gia Huy', 'THPT Thạnh Lộc', '10A6', 'Nam'),
('HS020', 'PH010', 'R10', 'STOP29', 'STOP30', 'Lý Khả Hân', 'THPT Thạnh Lộc', '12C2', 'Nữ');

-- bus_schedule: hôm nay (2026-12-10) và ngày mai cho R01-R09; R10 đang bảo trì nên không có lịch
INSERT IGNORE INTO `bus_schedule` (`schedule_id`, `route_id`, `bus_id`, `driver_id`, `schedule_date`, `start_time`, `end_time`) VALUES
('LT-1210-R01', 'R01', 'XE01', 'TX001', '2026-12-10', '06:00:00', '06:45:00'),
('LT-1210-R02', 'R02', 'XE02', 'TX002', '2026-12-10', '06:05:00', '06:50:00'),
('LT-1210-R03', 'R03', 'XE03', 'TX003', '2026-12-10', '06:10:00', '06:55:00'),
('LT-1210-R04', 'R04', 'XE04', 'TX004', '2026-12-10', '06:15:00', '07:00:00'),
('LT-1210-R05', 'R05', 'XE05', 'TX005', '2026-12-10', '06:20:00', '07:05:00'),
('LT-1210-R06', 'R06', 'XE06', 'TX006', '2026-12-10', '06:25:00', '07:10:00'),
('LT-1210-R07', 'R07', 'XE07', 'TX007', '2026-12-10', '06:30:00', '07:15:00'),
('LT-1210-R08', 'R08', 'XE08', 'TX008', '2026-12-10', '06:35:00', '07:20:00'),
('LT-1210-R09', 'R09', 'XE09', 'TX009', '2026-12-10', '06:40:00', '07:25:00'),
('LT-1211-R01', 'R01', 'XE01', 'TX001', '2026-12-11', '06:00:00', '06:45:00'),
('LT-1211-R02', 'R02', 'XE02', 'TX002', '2026-12-11', '06:05:00', '06:50:00'),
('LT-1211-R03', 'R03', 'XE03', 'TX003', '2026-12-11', '06:10:00', '06:55:00'),
('LT-1211-R04', 'R04', 'XE04', 'TX004', '2026-12-11', '06:15:00', '07:00:00'),
('LT-1211-R05', 'R05', 'XE05', 'TX005', '2026-12-11', '06:20:00', '07:05:00'),
('LT-1211-R06', 'R06', 'XE06', 'TX006', '2026-12-11', '06:25:00', '07:10:00'),
('LT-1211-R07', 'R07', 'XE07', 'TX007', '2026-12-11', '06:30:00', '07:15:00'),
('LT-1211-R08', 'R08', 'XE08', 'TX008', '2026-12-11', '06:35:00', '07:20:00'),
('LT-1211-R09', 'R09', 'XE09', 'TX009', '2026-12-11', '06:40:00', '07:25:00');

-- student_pickup tại 06:50 ngày 2026-12-10: có dropoff_time là đã trả; chỉ có pickup_time là đang trên xe;
-- CHO_DON là chưa đến giờ đón. Bốn dòng cuối là lịch ngày 2026-12-11 chưa chạy.
INSERT IGNORE INTO `student_pickup` (`pickup_id`, `student_id`, `driver_id`, `schedule_id`, `stop_id`, `pickup_time`, `dropoff_time`, `status`) VALUES
('DT001', 'HS001', 'TX001', 'LT-1210-R01', 'STOP01', '2026-12-10 06:08:00', '2026-12-10 06:42:00', 'DA_DON'),
('DT002', 'HS002', 'TX001', 'LT-1210-R01', 'STOP02', '2026-12-10 06:16:00', '2026-12-10 06:42:00', 'DA_DON'),
('DT003', 'HS003', 'TX002', 'LT-1210-R02', 'STOP04', '2026-12-10 06:13:00', '2026-12-10 06:47:00', 'DA_DON'),
('DT004', 'HS004', 'TX002', 'LT-1210-R02', 'STOP05', '2026-12-10 06:21:00', '2026-12-10 06:47:00', 'DA_DON'),
('DT005', 'HS005', 'TX003', 'LT-1210-R03', 'STOP07', '2026-12-10 06:18:00', NULL, 'DA_DON'),
('DT006', 'HS006', 'TX003', 'LT-1210-R03', 'STOP08', '2026-12-10 06:26:00', NULL, 'DA_DON'),
('DT007', 'HS007', 'TX004', 'LT-1210-R04', 'STOP10', '2026-12-10 06:23:00', NULL, 'DA_DON'),
('DT008', 'HS008', 'TX004', 'LT-1210-R04', 'STOP11', '2026-12-10 06:31:00', NULL, 'DA_DON'),
('DT009', 'HS009', 'TX005', 'LT-1210-R05', 'STOP13', '2026-12-10 06:28:00', NULL, 'DA_DON'),
('DT010', 'HS010', 'TX005', 'LT-1210-R05', 'STOP14', '2026-12-10 06:36:00', NULL, 'DA_DON'),
('DT011', 'HS011', 'TX006', 'LT-1210-R06', 'STOP16', '2026-12-10 06:33:00', NULL, 'DA_DON'),
('DT012', 'HS012', 'TX006', 'LT-1210-R06', 'STOP17', '2026-12-10 06:41:00', NULL, 'DA_DON'),
('DT013', 'HS013', 'TX007', 'LT-1210-R07', 'STOP19', '2026-12-10 06:38:00', NULL, 'DA_DON'),
('DT014', 'HS014', 'TX007', 'LT-1210-R07', 'STOP20', '2026-12-10 06:46:00', NULL, 'DA_DON'),
('DT015', 'HS015', 'TX008', 'LT-1210-R08', 'STOP22', '2026-12-10 06:43:00', NULL, 'DA_DON'),
('DT016', 'HS016', 'TX008', 'LT-1210-R08', 'STOP23', NULL, NULL, 'CHO_DON'),
('DT017', 'HS017', 'TX009', 'LT-1210-R09', 'STOP25', '2026-12-10 06:48:00', NULL, 'DA_DON'),
('DT018', 'HS018', 'TX009', 'LT-1210-R09', 'STOP26', NULL, NULL, 'CHO_DON'),
('DT019', 'HS001', 'TX001', 'LT-1211-R01', 'STOP01', NULL, NULL, 'CHO_DON'),
('DT020', 'HS002', 'TX001', 'LT-1211-R01', 'STOP02', NULL, NULL, 'CHO_DON'),
('DT021', 'HS003', 'TX002', 'LT-1211-R02', 'STOP04', NULL, NULL, 'CHO_DON'),
('DT022', 'HS004', 'TX002', 'LT-1211-R02', 'STOP05', NULL, NULL, 'CHO_DON');

-- bus_location: vị trí mới nhất lúc 06:50 gần điểm dừng tương ứng
INSERT IGNORE INTO `bus_location` (`location_id`, `bus_id`, `latitude`, `longitude`, `vi_tri_text`, `timestamp`, `is_latest`, `nearest_stop_id`) VALUES
(1, 'XE01', 10.77820000, 106.70400000, 'Đã đến THPT Chuyên Trần Đại Nghĩa, 20 Lý Tự Trọng, Quận 1', '2026-12-10 06:50:00', 1, 'STOP03'),
(2, 'XE02', 10.77900000, 106.68900000, 'Đã đến THPT Lê Quý Đôn, 110 Nguyễn Thị Minh Khai, Quận 3', '2026-12-10 06:50:00', 1, 'STOP06'),
(3, 'XE03', 10.80350000, 106.71100000, 'Gần THPT Gia Định, Xô Viết Nghệ Tĩnh, Bình Thạnh', '2026-12-10 06:50:00', 1, 'STOP09'),
(4, 'XE04', 10.80500000, 106.67900000, 'Gần Công viên Gia Định, Hoàng Minh Giám, Phú Nhuận', '2026-12-10 06:50:00', 1, 'STOP11'),
(5, 'XE05', 10.83450000, 106.67800000, 'Gần Công viên Làng Hoa, Hạnh Thông, Gò Vấp', '2026-12-10 06:50:00', 1, 'STOP14'),
(6, 'XE06', 10.84950000, 106.75400000, 'Gần Chợ Thủ Đức, Kha Vạn Cân, Thủ Đức', '2026-12-10 06:50:00', 1, 'STOP17'),
(7, 'XE07', 10.73050000, 106.70650000, 'Gần SC VivoCity, Nguyễn Văn Linh, Quận 7', '2026-12-10 06:50:00', 1, 'STOP20'),
(8, 'XE08', 10.76250000, 106.63800000, 'Sắp đến Công viên Đầm Sen, Hòa Bình, Quận 11', '2026-12-10 06:50:00', 1, 'STOP23'),
(9, 'XE09', 10.79900000, 106.62200000, 'Vừa rời Aeon Mall Tân Phú, Bờ Bao Tân Thắng', '2026-12-10 06:50:00', 1, 'STOP25'),
(10, 'XE10', 10.85300000, 106.62400000, 'Đỗ bảo trì tại Công viên phần mềm Quang Trung, Quận 12', '2026-12-09 17:30:00', 1, 'STOP28');

INSERT IGNORE INTO `bus_status_history` (`id`, `bus_id`, `status`, `updated_at`) VALUES
(1, 'XE01', 'running', '2026-12-10 06:00:00'),
(2, 'XE02', 'running', '2026-12-10 06:05:00'),
(3, 'XE03', 'running', '2026-12-10 06:10:00'),
(4, 'XE04', 'running', '2026-12-10 06:15:00'),
(5, 'XE05', 'running', '2026-12-10 06:20:00'),
(6, 'XE06', 'running', '2026-12-10 06:25:00'),
(7, 'XE07', 'running', '2026-12-10 06:30:00'),
(8, 'XE08', 'running', '2026-12-10 06:35:00'),
(9, 'XE09', 'running', '2026-12-10 06:40:00'),
(10, 'XE10', 'inactive', '2026-12-09 17:30:00'),
(11, 'XE01', 'stopped', '2026-12-10 06:42:00'),
(12, 'XE02', 'stopped', '2026-12-10 06:47:00');

INSERT IGNORE INTO `notification` (`id`, `recipient_type`, `title`, `content`, `type`, `scheduled_time`, `is_recurring`, `recurrence_days`, `status_sent`, `created_at`, `status`) VALUES
(1, 'driver', 'Nhắc lịch chạy buổi sáng', 'Ngày 10/12 các tuyến R01-R04 xuất phát đúng giờ, vui lòng có mặt tại bãi xe trước 05:45.', 'manual', NULL, 0, NULL, 'sent', '2026-12-09 17:00:00', 'read'),
(2, 'parent', 'Dời giờ đón do trời mưa', 'Sáng 10/12 dự báo mưa, xe có thể đến điểm đón chậm 5 phút. Vui lòng chuẩn bị áo mưa cho học sinh.', 'manual', NULL, 0, NULL, 'sent', '2026-12-09 20:00:00', 'unread'),
(3, 'bus', 'Bảo dưỡng định kỳ XE10', 'Xe XE10 (51B-310.10) đang bảo dưỡng định kỳ, tạm ngưng chạy tuyến R10.', 'manual', NULL, 0, NULL, 'sent', '2026-12-09 17:30:00', 'read'),
(4, 'driver', 'Xác nhận nghỉ phép', 'Tài xế TX010 nghỉ phép từ 09/12 đến 12/12, tuyến R10 tạm ngưng.', 'manual', NULL, 0, NULL, 'sent', '2026-12-08 15:00:00', 'read'),
(5, 'system', 'Bảo trì hệ thống', 'Hệ thống sẽ bảo trì từ 23:00 đến 23:30 ngày 12/12.', 'manual', NULL, 0, NULL, 'sent', '2026-12-10 08:00:00', 'unread'),
(6, 'parent', 'Họp phụ huynh cuối học kỳ', 'Họp phụ huynh sử dụng dịch vụ đưa đón lúc 08:00 ngày 15/12 tại các trường.', 'scheduled', '2026-12-15 08:00:00', 0, NULL, 'pending', '2026-12-10 09:00:00', 'unread'),
(7, 'driver', 'Kiểm tra xe trước giờ chạy', 'Kiểm tra lốp, đèn, phanh và thiết bị định vị trước mỗi chuyến.', 'scheduled', '2026-12-11 05:30:00', 1, '1,2,3,4,5', 'pending', '2026-12-10 09:30:00', 'unread'),
(8, 'parent', 'Tuyến R10 tạm ngưng', 'Tuyến R10 tạm ngưng để bảo trì, vui lòng tự đưa đón học sinh đến khi có thông báo mới.', 'manual', NULL, 0, NULL, 'sent', '2026-12-09 18:00:00', 'unread'),
(9, 'bus', 'Đăng kiểm XE10 đến hạn', 'Xe XE10 hết hạn đăng kiểm ngày 20/12/2026, cần đưa đi đăng kiểm trước ngày này.', 'manual', NULL, 0, NULL, 'sent', '2026-12-09 17:45:00', 'unread'),
(10, 'driver', 'Tuyến R10 đang bảo trì', 'Tuyến R10 và xe XE10 đang bảo trì, chưa có lịch chạy mới.', 'manual', NULL, 0, NULL, 'sent', '2026-12-09 18:15:00', 'unread');

INSERT IGNORE INTO `notification_recipients` (`id`, `notification_id`, `recipient_id`, `recipient_type`, `status`, `created_at`) VALUES
(1, 1, 'TX001', 'driver', 'read', '2026-12-09 10:00:00'),
(2, 1, 'TX002', 'driver', 'read', '2026-12-09 10:00:00'),
(3, 1, 'TX003', 'driver', 'read', '2026-12-09 10:00:00'),
(4, 1, 'TX004', 'driver', 'unread', '2026-12-09 10:00:00'),
(5, 2, 'PH003', 'parent', 'unread', '2026-12-09 13:00:00'),
(6, 2, 'PH004', 'parent', 'unread', '2026-12-09 13:00:00'),
(7, 2, 'PH005', 'parent', 'read', '2026-12-09 13:00:00'),
(8, 3, 'XE10', 'bus', 'read', '2026-12-09 10:30:00'),
(9, 4, 'TX010', 'driver', 'read', '2026-12-08 08:00:00'),
(10, 6, 'PH001', 'parent', 'unread', '2026-12-10 02:00:00'),
(11, 6, 'PH002', 'parent', 'unread', '2026-12-10 02:00:00'),
(12, 7, 'TX005', 'driver', 'unread', '2026-12-10 02:30:00'),
(13, 8, 'PH010', 'parent', 'unread', '2026-12-09 11:00:00'),
(14, 9, 'XE10', 'bus', 'unread', '2026-12-09 10:45:00'),
(15, 10, 'TX010', 'driver', 'unread', '2026-12-09 11:15:00');

-- auth_sessions: phiên mẫu còn hạn 12 giờ; token gốc không được lưu nên không dùng để đăng nhập
INSERT IGNORE INTO `auth_sessions` (`token_hash`, `user_id`, `expires_at`) VALUES
(SHA2('seed-session-01', 256), 1, DATE_ADD(NOW(), INTERVAL 12 HOUR)),
(SHA2('seed-session-02', 256), 2, DATE_ADD(NOW(), INTERVAL 12 HOUR)),
(SHA2('seed-session-03', 256), 3, DATE_ADD(NOW(), INTERVAL 12 HOUR)),
(SHA2('seed-session-04', 256), 4, DATE_ADD(NOW(), INTERVAL 12 HOUR)),
(SHA2('seed-session-05', 256), 5, DATE_ADD(NOW(), INTERVAL 12 HOUR)),
(SHA2('seed-session-06', 256), 12, DATE_ADD(NOW(), INTERVAL 12 HOUR)),
(SHA2('seed-session-07', 256), 13, DATE_ADD(NOW(), INTERVAL 12 HOUR)),
(SHA2('seed-session-08', 256), 14, DATE_ADD(NOW(), INTERVAL 12 HOUR)),
(SHA2('seed-session-09', 256), 15, DATE_ADD(NOW(), INTERVAL 12 HOUR)),
(SHA2('seed-session-10', 256), 16, DATE_ADD(NOW(), INTERVAL 12 HOUR));
