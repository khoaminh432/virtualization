# API phụ huynh

Các endpoint dùng JSON và trả về `{ success, data }` khi thành công:

| Phương thức | Đường dẫn | Chức năng |
| --- | --- | --- |
| GET | `/api/parents` | Danh sách phụ huynh (`data` là mảng, có thêm `count`) |
| GET | `/api/parents/:id` | Thông tin một phụ huynh |
| POST | `/api/parents` | Tạo phụ huynh |
| PUT | `/api/parents/:id` | Cập nhật các trường được gửi |
| DELETE | `/api/parents/:id` | Xóa phụ huynh |

Khi tạo cần `parent_id` và `name`; các trường tùy chọn là `user_id`, `phone`,
`age`, `sex` và `email`. `user_id` là số nguyên dương của tài khoản đã tồn tại;
`age` là số nguyên không âm; `sex` là `Nam`, `Nữ`, `Khác` hoặc `null`. Các
trường tùy chọn có thể đặt thành `null`. Với PUT, chỉ gửi các trường cần thay
đổi; không thể đổi `parent_id`.

Lỗi trả về `{ success: false, message }` với mã HTTP 400 cho dữ liệu không hợp
lệ, 404 nếu không tìm thấy, hoặc 409 nếu mã bị trùng hay phụ huynh còn liên
kết với học sinh. Cần chuyển hoặc gỡ liên kết học sinh trước khi xóa phụ huynh;
API không xóa học sinh dây chuyền.

Giao diện quản trị có mục **Quản lý phụ huynh** để xem, tìm kiếm, thêm, sửa
và xóa phụ huynh qua các endpoint này.

# API tuyến xe

`GET /api/routes` trả về mảng tuyến, bao gồm `student_count` là số học sinh
có điểm đón thuộc tuyến. Các trường `route_id`, `route_name`, `start_point`,
`end_point` vẫn dùng được với những màn hình hiện tại.

`POST /api/routes` nhận `route_id`, `route_name`, các trường tùy chọn
`start_point`, `end_point`, `planned_start`, `planned_end`, `status` và
`stop_ids` (mảng mã điểm dừng). Chỉ được chọn điểm dừng chưa thuộc tuyến;
nếu một điểm đã được gán hoặc không tồn tại, API trả 409 và không tạo tuyến.
Có thể gửi thêm `new_stops` là mảng `{ "stop_name", "address" }`; các điểm
mới được tạo cùng giao dịch với tuyến, theo thứ tự sau các `stop_ids`.
`GET /api/routes/:id/stops` trả danh sách điểm dừng theo thứ tự.
`POST /api/routes/:id/stops` nhận `stop_name`, `address`, `position` (bắt đầu
từ 1) và `expected_stop_ids` (mảng mã điểm dừng theo thứ tự đã tải). Nếu danh
sách đã thay đổi API trả 409 để người dùng tải lại trước khi chèn. Mã điểm dừng
được tạo tự động; việc thêm và sắp xếp được thực hiện trong một giao dịch.
`PUT /api/routes/:id` cập nhật các trường thông tin tuyến được gửi.
`DELETE /api/routes/:id` trả 409 nếu tuyến còn điểm dừng, xe buýt hoặc lịch
trình liên kết, tránh xóa dây chuyền.
