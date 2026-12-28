# Các bước cấu hình thủ công cần bạn thực hiện bên ngoài (`SETUP_NEEDED.md`)

Tài liệu này tổng hợp toàn bộ thao tác cần bạn tự làm tay trên **Firebase Console**, **GitHub**, và máy cá nhân (repo tuyệt đối không hard-code bí mật và không tự chạy deploy lên production).

---

## 1. Biến môi trường cục bộ (`.env` và `.env.test`)
- **Production / Dev cục bộ (`.env`):** Copy `.env.example` thành `.env` và điền thông tin Web App từ **Firebase Console → Project Settings → General**:
  - `VITE_BACKEND_MODE=firebase`
  - `VITE_FIREBASE_API_KEY`
  - `VITE_FIREBASE_AUTH_DOMAIN`
  - `VITE_FIREBASE_PROJECT_ID`
  - `VITE_FIREBASE_STORAGE_BUCKET`
  - `VITE_FIREBASE_MESSAGING_SENDER_ID`
  - `VITE_FIREBASE_APP_ID`
- **Kiểm thử E2E (`.env.test` — tùy chọn):** Copy `.env.test.example` thành `.env.test` nếu muốn tùy chỉnh thông tin tài khoản test. Mặc định `npm run test:e2e` chạy với `VITE_BACKEND_MODE=http` + Mock HTTP Backend cô lập, **không bao giờ chạm database Firebase production thật**.

---

## 2. Dán Security Rules mới lên Firebase Console (Phase 2)
1. Mở **Firebase Console → Firestore Database → Rules**.
2. Copy toàn bộ nội dung file `firestore.rules` trong repo dán vào trình soạn thảo Rules.
3. Nhấn **Publish** để áp dụng phân quyền chi tiết `get` / `list` / `create` / `update` / `delete` (cấm list `/users`, khóa `uid`/`ownerId`/`role` không thể bị sửa trên `update`).

---

## 3. Bật Authorized Domains trên Firebase Authentication
Vào **Firebase Console → Authentication → Settings → Authorized domains**, đảm bảo đã có đầy đủ:
- `localhost`
- `127.0.0.1`
- `tanhaune.github.io`
- `engboost-9c23a.web.app` và `engboost-9c23a.firebaseapp.com` *(để đăng nhập hoạt động trên Preview URL của Pull Request)*

---

## 4. GitHub Repository Secrets & Environment (Phase 5 — CI/CD & PR Preview)
Vào **GitHub Repo → Settings → Secrets and variables → Actions → New repository secret**, thêm đầy đủ:
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- **Cho PR Preview (`preview.yml` — Firebase Hosting channel `pr-<number>`, hết hạn sau 7 ngày):**
  - `FIREBASE_SERVICE_ACCOUNT`: JSON key của Service Account có quyền **Firebase Hosting Admin** tạo tại *Google Cloud / Firebase Console → Project Settings → Service accounts*.
  - `FIREBASE_PROJECT_ID`: `engboost-9c23a`
- **Tùy chọn cho Smoke Check sau deploy (`ci.yml`):**
  - `PRODUCTION_URL` *(nếu muốn ghi đè mặc định `https://tanhaune.github.io/engboost/`)*
- **GitHub Environment:** Vào **Repo Settings → Environments**, đảm bảo environment tên `production` được phép deploy từ nhánh `main` (nếu GitHub Pages đang dùng protection rule, thêm nhánh `main` vào allowed deployment branches).

---

## 5. Tắt Auto-Deploy gốc của Hosting (Tránh deploy trùng)
- **GitHub Pages:** Vào **Repo Settings → Pages → Build and deployment → Source** chọn **GitHub Actions** (không dùng "Deploy from a branch").
- Workflow cũ `.github/workflows/deploy.yml` đã được thay thế hoàn toàn bởi `.github/workflows/ci.yml` (`quality` → `e2e` → `deploy`), đảm bảo chỉ deploy production khi toàn bộ kiểm tra chất lượng & 14 test E2E đều PASS.
- Nếu bạn có kết nối **Vercel**, **Netlify**, hoặc **Firebase App Hosting** tự động build từ Git, hãy tắt mục **Git Auto-Deploy** trên dashboard của nền tảng đó để tránh deploy trùng hoặc vượt qua cổng CI/E2E.
