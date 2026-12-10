# API phụ huynh

## Docker chỉ dùng để kiểm thử local

Chạy `docker compose up --build` trong thư mục `Project_CNPM_NEW`. Compose tạo
MySQL local, nạp `bus_map.sql` và chờ database sẵn sàng trước khi chạy backend.
Backend kết nối tới service `db:3306`; cấu hình Aiven trong `DB_*` không được
dùng trong Docker local. Đặt `LOCAL_DB_ROOT_PASSWORD` hoặc `LOCAL_DB_NAME` nếu
cần thay đổi thông tin database local; mặc định là `local_bus_password` và
`bus_map`. MySQL từ máy host có thể truy cập tại `localhost:3307`.

Image backend chạy bằng user `node` (không phải root).
hello you
## Aiven cho backend trên Vercel

Chỉ cấu hình thông tin Aiven trong Environment Variables của Vercel backend
project, không đưa chúng vào cấu hình Docker local. Xem hướng dẫn tại
`../deploy/README.md`.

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
được gán tuyến. Các trường `route_id`, `route_name`, `start_point`,
`end_point` vẫn dùng được với những màn hình hiện tại.

`POST /api/routes` nhận `route_id`, `route_name`, các trường tùy chọn
`start_point`, `end_point`, `planned_start`, `planned_end`, `status` và
`stop_ids` (mảng không rỗng các mã trạm có sẵn theo thứ tự). Một trạm có thể
thuộc nhiều tuyến; nếu trạm không tồn tại API trả 409 và không tạo tuyến.
Địa chỉ điểm đầu và điểm cuối có thể dài tối đa 1000 ký tự. Khi backend khởi
động, các cột tương ứng trong database cũ được mở rộng nếu cần.
`GET /api/routes/:id/stops` trả danh sách điểm dừng theo thứ tự.
`POST /api/routes/:id/stops` nhận `stop_id`, `position` (bắt đầu
từ 1) và `expected_stop_ids` (mảng mã điểm dừng theo thứ tự đã tải). Nếu danh
sách đã thay đổi API trả 409 để người dùng tải lại trước khi chèn. Việc thêm
và sắp xếp được thực hiện trong một giao dịch.
`PUT /api/routes/:id` cập nhật các trường thông tin tuyến được gửi.
`DELETE /api/routes/:id` trả 409 nếu tuyến còn học sinh, xe buýt hoặc lịch
trình liên kết; xóa tuyến không xóa các trạm dùng chung.

# API trạm xe buýt

`GET /api/stops`, `POST /api/stops`, `PUT /api/stops/:id` và
`DELETE /api/stops/:id` quản lý trạm. POST/PUT nhận `stop_name`, `address`,
`lat`, `lng`; cần tên và địa chỉ hoặc cặp tọa độ hợp lệ. Không thể xóa trạm
đang gắn với tuyến, học sinh hoặc lịch sử đón trả.

Học sinh có thể chọn `route_id`; khi gán hoặc thay đổi tuyến/điểm đón trả,
các điểm đã chọn phải thuộc tuyến đó. Học sinh chưa chọn tuyến vẫn được phép
để trống. Dữ liệu cũ có điểm đón/trả khác tuyến vẫn được giữ nguyên khi sửa
những thông tin khác.

Khi backend khởi động, migration tạo `route_stop` và `student.route_id`, chuyển
liên kết trạm cũ sang bảng mới và gán tuyến học sinh theo trạm đón. Các cột
`bus_stop.route_id` và `stop_order` cũ được đặt NULL sau chuyển đổi; sao lưu
database trước khi nâng cấp và nâng cấp đồng thời các ứng dụng đọc các cột
này. Migration cần quyền CREATE, ALTER, SELECT, INSERT và UPDATE; nếu có trạm
tham chiếu tuyến không tồn tại, backend dừng và cần sửa dữ liệu trước.

# Theo dõi xe buýt

`GET /api/vehicle/tracking?route_id=...` trả các xe có tuyến mặc định hoặc có
lịch trình cho tuyến trong ngày, kèm bản ghi vị trí mới nhất và thời điểm ghi
nhận. Các liên kết này không xác nhận xe đang thực sự chạy trên tuyến; vị trí
chỉ có khi thiết bị hoặc hệ thống khác đã ghi vào `bus_location`.

Trang **Theo dõi xe buýt** hiển thị trạm theo thứ tự, đường đi và hướng dẫn từ
OSRM. Điểm chưa lưu tọa độ phải được xác nhận từ gợi ý OpenStreetMap trước khi
đưa vào đường đi; các lựa chọn gợi ý chỉ có hiệu lực trên màn hình hiện tại.
Nếu thiếu điểm hoặc OSRM không phản hồi, trang sẽ cảnh báo rõ đường đi không đầy
đủ hoặc chỉ là đường nối thẳng.

# Tài khoản và phân quyền

Đăng nhập tại `POST /api/signin` bằng `tai_khoan` và `matkhau`. Backend đặt
cookie phiên HttpOnly; `GET /api/me` khôi phục phiên và `POST /api/signout`
kết thúc phiên. API trả về Bearer token để frontend lưu và đính kèm trong mọi
request (hỗ trợ frontend/backend khác domain); token chỉ được lưu dạng băm
trong `auth_sessions` và hết hạn sau 12 giờ. Khi khởi động, backend tự tạo
bảng phiên cho database hiện có. Mật khẩu tài khoản mới được băm bằng bcrypt;
mật khẩu cũ dạng văn bản được băm lại sau lần đăng nhập thành công đầu tiên.

Chỉ `admin` được truy cập toàn bộ màn hình quản trị và các API quản lý dữ liệu,
bao gồm `GET/POST /api/users` để xem và thêm tài khoản. Tạo tài khoản cần
`username`, `password`, `role` (`admin`, `driver` hoặc `parent`) và `linked_id`
cho hồ sơ tài xế/phụ huynh. Mật khẩu mới cần ít nhất 8 ký tự. Tên đăng nhập
không được trùng; danh sách tài khoản không trả về mật khẩu.

Tài xế chỉ xem lịch và tuyến được gán cho hồ sơ của mình qua
`GET /api/drivers/dashboard`, cùng dữ liệu điểm dừng/vị trí thuộc tuyến đó.
Phụ huynh chỉ xem dashboard, điểm dừng và vị trí tuyến có học sinh liên kết
với tài khoản. Các API nghiệp vụ khác yêu cầu quyền admin. `/health` và
`/api/health` vẫn công khai để health check.
