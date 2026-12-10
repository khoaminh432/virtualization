# Triển khai G5BUS trên Windows IIS (mẫu)

## Triển khai frontend và backend lên Vercel

Frontend và backend là **hai Vercel project riêng**. Đặt Root Directory lần lượt là `Project_CNPM_NEW/my-app` (frontend) và `Project_CNPM_NEW/backend` (backend).

Nếu gặp lỗi `MISSING_SERVICE_CONFIG` cho container `app`, kiểm tra **Settings → General → Root Directory** của frontend là `Project_CNPM_NEW/my-app`, chọn framework **Create React App**, rồi deploy commit có cấu hình frontend mới. Không dùng cấu hình container hoặc Root Directory `Project_CNPM_NEW` cho project frontend riêng.

1. Ở Vercel project **frontend**, đặt biến môi trường `REACT_APP_API_URL=https://virtualization-4xwk.vercel.app/api` cho Production (và Preview nếu cần). CRA đóng gói biến này lúc build. Nếu không đặt, frontend dùng `/api` cùng origin, nhưng project frontend riêng không proxy tới backend.
2. Ở Vercel project **backend**, đặt các biến môi trường sau. Với Aiven, lấy
   host, port, user, password và database từ thông tin kết nối của service:

   | Biến | Giá trị |
   | --- | --- |
   | `CORS_ORIGIN` | Origin frontend, ví dụ `https://<frontend>.vercel.app` (nhiều origin cách nhau bằng dấu phẩy) |
   | `DB_HOST` | Host MySQL công khai của bạn |
   | `DB_PORT` | Port MySQL của nhà cung cấp |
   | `DB_USER` | Tài khoản MySQL |
   | `DB_PASSWORD` | Mật khẩu MySQL |
   | `DB_NAME` | Tên database |
   | `DB_SSL` | `true` |
   | `DB_SSL_REJECT_UNAUTHORIZED` | `true` |
   | `DB_SSL_CA` | PEM CA nếu Aiven yêu cầu CA riêng (tùy chọn) |

Không dùng `localhost`, `db` của Docker hoặc `DB_PORT_HOST` cho `DB_HOST`/`DB_PORT` trên Vercel. Vercel cần truy cập được database qua mạng; database phải cho phép kết nối từ ứng dụng Vercel.
Trước khi deploy, chạy `backend/db/auth-sessions.sql` trên đúng database Aiven
đã có bảng `users`, bằng MySQL client với tài khoản có quyền tạo bảng và khóa
ngoại. Ví dụ trong MySQL client đã kết nối và chọn đúng database:

```sql
SOURCE backend\db\auth-sessions.sql;
```

Đường dẫn `SOURCE` được tính từ thư mục chạy MySQL client; điều chỉnh cho phù
hợp hoặc mở file và chạy nội dung trong công cụ quản trị database. Lệnh có thể
chạy lại và không xóa phiên hiện có. Vercel không chạy bước khởi tạo database,
nên nếu thiếu bảng này, đăng nhập đúng mật khẩu sẽ lỗi 500. Các migration khác
vẫn phải được thực hiện riêng trước khi deploy.

3. Redeploy cả hai project sau khi đổi Root Directory hoặc Environment Variables. File `.env.example` trong repository không tự trở thành Environment Variables của Vercel.
4. Kiểm tra API backend, ví dụ `https://virtualization-4xwk.vercel.app/api/routes`. Domain backend chỉ phục vụ API (truy cập `/` có thể trả `Cannot GET /`); frontend phải được triển khai ở project/domain riêng. Sau đó có thể kiểm tra lịch bằng `GET https://virtualization-4xwk.vercel.app/api/schedules?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD`.

Nếu API dữ liệu trả lỗi `ECONNREFUSED 127.0.0.1:3306`, backend chưa được cấu hình MySQL trên Vercel. Hãy đặt `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` và `DB_NAME` trong **backend project**, dùng địa chỉ MySQL có thể truy cập từ Internet; sau đó redeploy backend. Để frontend gọi backend khác domain, đặt `CORS_ORIGIN` bằng origin chính xác của frontend (ví dụ `https://<frontend>.vercel.app`, không kèm `/` hoặc đường dẫn), rồi redeploy backend.

Nếu đăng nhập vẫn trả 500, xem `LOGIN ERROR` trong Vercel Functions logs.
`ER_NO_SUCH_TABLE` có thể cho biết thiếu bảng; kiểm tra tên bảng trong log và
chạy migration phù hợp. Lỗi kết nối, xác thực hoặc TLS cần được xử lý trong
cấu hình Aiven/Vercel; không đưa thông tin đăng nhập database vào log công khai.

Không đưa mật khẩu database vào Git hoặc vào biến `REACT_APP_*`; những biến có tiền tố này được đóng gói vào frontend.

## Truy vấn Aiven bằng Docker

Image này chỉ khởi chạy MySQL client; không khởi động backend, database local,
không nạp schema và không gắn volume MySQL local. Dùng tài khoản Aiven chỉ có
quyền đọc để tránh vô tình sửa dữ liệu: client không tự giới hạn câu lệnh SQL.
Lấy host, port, user, tên database và chứng chỉ CA từ Aiven Console. Không dùng
user quản trị nếu chỉ cần xem dữ liệu.

Từ thư mục `Project_CNPM_NEW`, build image:

```powershell
docker build -f .\deploy\Dockerfile.aiven-client -t g5bus-aiven-client:local .\deploy
```

Tải CA của Aiven vào một đường dẫn trên máy, ví dụ `C:\aiven\ca.pem`, rồi chạy
(thay các giá trị trong dấu `<>`):

```powershell
docker run --rm -it `
  --mount "type=bind,source=C:\aiven\ca.pem,target=/certs/ca.pem,readonly" `
  g5bus-aiven-client:local `
  --host=<AIVEN_HOST> --port=<AIVEN_PORT> --user=<READ_ONLY_USER> `
  --ssl-mode=VERIFY_IDENTITY --ssl-ca=/certs/ca.pem --password <DB_NAME>
```

Nhập mật khẩu khi được hỏi; không đưa mật khẩu vào lệnh, image hoặc Git.
`VERIFY_IDENTITY` xác minh cả chứng chỉ và hostname. Nếu chứng chỉ không đọc
được, cấp quyền đọc file CA cho user trong container. Trong MySQL client:

```sql
SHOW TABLES;
SELECT * FROM users LIMIT 10;
EXIT;
```

Đây là dữ liệu thật trên Aiven, không phải database local. Tài khoản chỉ đọc
phải được tạo và cấp quyền ở Aiven trước; image không tự tạo tài khoản.

## 1) Chuẩn bị prerequisite

Máy Windows Server chạy PowerShell **Administrator**, cài:

- IIS (Web-Server) + module quản trị IIS
- IIS URL Rewrite + ARR (reverse proxy)
- Node.js (kèm npm)
- MySQL client (`mysql` trong PATH)
- NSSM (để chạy backend Node.js như Windows Service ổn định)

> Lưu ý: IIS **không tự chạy** backend Node.js nếu không có iisnode/handler tương ứng. Bộ mẫu này dùng kiến trúc: backend chạy service riêng, IIS reverse proxy `/api`.

## 2) Tạo file config triển khai

Sao chép file mẫu:

```powershell
Copy-Item .\deploy\iis.config.example.json .\deploy\iis.config.json
```

Chỉnh các giá trị trong `deploy/iis.config.json`:

- Tên IIS site/app pool
- Host name + port binding
- Đường dẫn deploy frontend/backend
- Port backend, DB host/user/password/name/port
- CORS origin
- `nssmPath`, `nodeExe`

> Bắt buộc đổi placeholder `__CHANGE_ME__` trước khi chạy production.

## 3) Chạy script triển khai

Dry-run (không ghi thay đổi):

```powershell
powershell -ExecutionPolicy Bypass -File .\deploy\install-iis.ps1 -ConfigPath .\deploy\iis.config.json -WhatIf
```

Thực thi thật:

```powershell
powershell -ExecutionPolicy Bypass -File .\deploy\install-iis.ps1 -ConfigPath .\deploy\iis.config.json
```

Script sẽ:

- Check prerequisite và dừng với lỗi rõ ràng nếu thiếu
- `npm install` + `npm run build` frontend, copy vào thư mục IIS
- Copy backend, chạy `npm ci --omit=dev`
- Tạo `.env` backend từ config (không in password ra log)
- Tạo/cập nhật IIS site + app pool idempotent
- Tạo/cập nhật Windows Service backend bằng NSSM

## 4) Chạy seed SQL demo

Schema chính: `my-app/database/bus_map.sql`

Seed idempotent cho demo/local:

```powershell
mysql -h <DB_HOST> -P <DB_PORT> -u <DB_USER> -p < my-app\database\seed-demo.sql
```

Seed tạo dữ liệu tối thiểu: admin/driver/parent, route, bus, stop, student, schedule.

> Mật khẩu demo (`demo123`) chỉ để local/demo, không dùng production.

## 5) URL mẫu sau triển khai

- Frontend IIS: `http://g5bus.local/`
- API qua IIS reverse proxy: `http://g5bus.local/api/...`
- Backend service nội bộ: `http://127.0.0.1:5000`

Trước production cần rà soát lại binding, firewall, secret DB và tài khoản service.

## 6) CI/CD (GitHub Actions)

Pipeline nằm ở `.github/workflows/ci-cd.yml`.

**CI** (pull request, push vào `main`, `master`, `staging` và chạy thủ công):

- Backend: `npm ci` + `npm test` (`GET /health`)
- Frontend: `npm ci` + `npm test` + `npm run build`
- Docker: build backend có cache và frontend development; kiểm tra Compose
  với MySQL, healthcheck và API qua proxy frontend

**CD** (push vào `main`):

- Đẩy backend image lên `ghcr.io/<owner>/g5bus-backend` với tag SHA và `latest`
- Khi `ENABLE_VERCEL_DEPLOY=true`, deploy backend rồi frontend lên hai Vercel
  project riêng. Frontend không deploy nếu backend deploy thất bại.

### Bật deploy tự động

1. Tạo GitHub Environment tên `production`
2. Repository variable: `ENABLE_VERCEL_DEPLOY` = `true` để deploy cả hai project
3. Secrets Vercel:

| Secret | Ý nghĩa |
| --- | --- |
| `VERCEL_TOKEN` | Token có quyền deploy cả hai project |
| `VERCEL_ORG_ID` | Vercel organization/team ID chung |
| `VERCEL_BACKEND_PROJECT_ID` | ID project backend |
| `VERCEL_PROJECT_ID` | Vercel frontend project ID |

Job chạy Vercel CLI từ root repository với Root Directory riêng cho
`Project_CNPM_NEW/backend` và `Project_CNPM_NEW/my-app`, dùng `--prod` sau khi
CI và publish thành công. Tắt Git-triggered production
deployments độc lập của hai Vercel project để tránh bỏ qua thứ tự này.
`REACT_APP_API_URL` phải được cấu hình trong Vercel frontend project; backend
Vercel project cần có các biến database và `CORS_ORIGIN` riêng.

Deploy hai project không phải thao tác nguyên tử: nếu bước frontend thất bại
hoặc workflow bị hủy, cần kiểm tra và triển khai lại/rollback. Vercel không gọi
`startServer()` nên không tự chạy khởi tạo hoặc migration database của Docker;
chuẩn bị schema và migration riêng trước khi deploy. `/health` không xác minh
database, hãy kiểm tra endpoint dữ liệu như `/api/routes` sau deploy.

Docker Compose trong repository chỉ phục vụ phát triển và kiểm thử với MySQL
container local. Backend Vercel kết nối Aiven bằng Environment Variables của
Vercel project; image trên GHCR không tự deploy lên VPS.

Package GHCR mặc định private. Vào GitHub Packages → image → Package settings → đổi visibility nếu muốn pull không cần token.
