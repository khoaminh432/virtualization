# Virtualization - CI/CD

Pipeline G5BUS: [`.github/workflows/ci-cd.yml`](./.github/workflows/ci-cd.yml).

## CI

Pipeline chạy khi push hoặc mở pull request vào `main`, `master`, `staging`,
và khi chạy thủ công. Mọi nhánh chạy:

1. Backend: Node.js 20, `npm ci`, `npm test`.
2. Frontend: Node.js 20, `npm ci`, `npm test -- --watchAll=false`,
   `npm run build`.
3. Build backend bằng BuildKit cache GitHub Actions, build frontend target
   `development`, rồi chạy MySQL, backend và frontend bằng Compose. CI đợi
   healthcheck và gọi `/api/routes` qua frontend để kiểm tra proxy, API và
   database. Container và volume CI được xóa sau khi kiểm thử.

Push vào `main` sau khi CI thành công sẽ publish **chỉ backend** lên GHCR,
với tag commit SHA và `latest`. Job publish tái sử dụng cache backend từ CI;
PR không publish image. `master`, `staging` và chạy thủ công chỉ chạy CI.
GitHub Actions có thể không chia sẻ cache từ PR fork với nhánh đích.

## CD trên Vercel

Backend và frontend dùng **hai Vercel project riêng**. Khi push vào `main`,
job deploy chạy sau publish nếu repository variable `ENABLE_VERCEL_DEPLOY`
bằng `true`. Backend được deploy trước; chỉ khi thành công frontend mới được
deploy. Điều này không phải giao dịch nguyên tử: nếu frontend deploy thất bại
hoặc workflow bị hủy, backend có thể đã cập nhật; kiểm tra Actions và triển
khai lại/rollback khi cần. Tắt Git-triggered production deployments độc lập
của hai Vercel project nếu muốn GitHub Actions kiểm soát thứ tự deploy.

Thiết lập **Settings → Secrets and variables → Actions**:

| Tên | Loại | Ý nghĩa |
| --- | --- | --- |
| `ENABLE_VERCEL_DEPLOY` | Variable | `true` để bật deploy cả hai project |
| `VERCEL_TOKEN` | Secret | Token có quyền deploy cả hai project |
| `VERCEL_ORG_ID` | Secret | ID Vercel organization/team của cả hai project |
| `VERCEL_BACKEND_PROJECT_ID` | Secret | ID project backend |
| `VERCEL_PROJECT_ID` | Secret | ID project frontend hiện tại |

Tạo GitHub Environment `production`; có thể đặt các secret ở environment này
và bật approval. Cấu hình Root Directory của frontend là
`Project_CNPM_NEW/my-app` (Create React App), của backend là
`Project_CNPM_NEW/backend` (Express). Các lệnh deploy dùng cùng commit được
checkout, chạy Vercel CLI từ root repository và dùng `--prod`; workflow thủ
công không deploy.

Trong Vercel frontend, đặt `REACT_APP_API_URL` thành
`https://<backend-domain>/api`. Trong Vercel backend, đặt `CORS_ORIGIN` thành
origin frontend và các biến `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`,
`DB_NAME`, `DB_SSL` và nếu cần `DB_SSL_CA`. Database phải truy cập được từ
Vercel. Không đưa secret vào Git hoặc biến `REACT_APP_*`. Xem
[hướng dẫn triển khai](./Project_CNPM_NEW/deploy/README.md) để biết chi tiết.

Vercel chạy Express dạng serverless: việc khởi tạo database trong
`startServer()` của Docker không tự chạy trên Vercel. Schema và migration cần
được chuẩn bị riêng trước khi triển khai. Không coi `/health` là kiểm tra kết
nối database; sau deploy hãy kiểm tra endpoint dữ liệu như `/api/routes`.

## Chạy local

Trong `Project_CNPM_NEW`, chạy:

```bash
docker compose up --build
```

Frontend: `http://localhost:3000`; backend: `http://localhost:5000`; MySQL:
`localhost:3307`. Dừng bằng `docker compose down`; `docker compose down -v`
xóa cả dữ liệu database local. Compose này dành cho môi trường phát triển,
không phải cấu hình production. GHCR image backend không tự deploy lên VPS.
