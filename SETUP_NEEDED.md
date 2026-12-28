# Các bước cấu hình thủ công cần bạn thực hiện bên ngoài (`SETUP_NEEDED.md`)

Tài liệu này tổng hợp toàn bộ thao tác cần bạn tự làm tay trên Firebase Console, GitHub và máy cá nhân (repo tuyệt đối không hard-code bí mật và không tự deploy production).

---

## 1. Biến môi trường cục bộ (`.env` và `.env.test`)
- Copy `.env.example` thành `.env` và điền thông tin Web App từ **Firebase Console → Project Settings → General**:
  - `VITE_FIREBASE_API_KEY`
  - `VITE_FIREBASE_AUTH_DOMAIN`
  - `VITE_FIREBASE_PROJECT_ID`
  - `VITE_FIREBASE_STORAGE_BUCKET`
  - `VITE_FIREBASE_MESSAGING_SENDER_ID`
  - `VITE_FIREBASE_APP_ID`
  - `VITE_BACKEND_MODE=firebase` *(mặc định; test E2E sẽ dùng `http`)*
- *(Tùy chọn cho E2E)* Copy `.env.test.example` thành `.env.test` nếu muốn tùy chỉnh tài khoản/cấu hình test (mặc định Playwright đã chạy với mock HTTP backend an toàn, không chạm database production).

---

## 2. Dán Security Rules mới lên Firebase Console (Phase 2)
1. Mở **Firebase Console → Firestore Database → Rules**.
2. Copy toàn bộ nội dung file `firestore.rules` trong repo dán vào trình soạn thảo Rules.
3. Nhấn **Publish** để áp dụng quyền tách chi tiết `get` / `list` / `create` / `update` / `delete` và chặn thay đổi `uid` / `ownerId` / `role`.

---

## 3. Bật Authorized Domains trên Firebase Authentication
Vào **Firebase Console → Authentication → Settings → Authorized domains**, đảm bảo đã thêm:
- `localhost`
- `tanhaune.github.io`
- Domain Firebase Hosting (ví dụ `engboost-9c23a.web.app` và `engboost-9c23a.firebaseapp.com`) nếu dùng Preview URL qua Firebase Hosting.

---

## 4. GitHub Repository Secrets (Phase 5 — CI/CD & PR Preview)
Vào **GitHub Repo → Settings → Secrets and variables → Actions → New repository secret**, thêm đầy đủ:
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- *(Cho PR Preview trên Firebase Hosting)* `FIREBASE_SERVICE_ACCOUNT` (JSON Service Account của project `engboost-9c23a` có quyền **Firebase Hosting Admin**) và `FIREBASE_PROJECT_ID` (giá trị `engboost-9c23a`).
- *(Tùy chọn)* Biến `PRODUCTION_URL` (trong Variables hoặc Secrets, mặc định `https://tanhaune.github.io/engboost/`) dùng cho bước HTTP smoke check sau khi deploy.

---

## 5. Tắt Auto-Deploy gốc của Hosting (Tránh deploy trùng)
- **GitHub Pages:** Vào **Repo Settings → Pages → Build and deployment → Source** chọn **GitHub Actions** (không dùng "Deploy from a branch").
- **Nếu có liên kết Vercel / Netlify / Firebase App Hosting trực tiếp với Git:** hãy tắt Git auto-deploy trên bảng điều khiển của nền tảng đó để chỉ duy nhất `.github/workflows/ci.yml` được quyền deploy production sau khi toàn bộ `quality` + `e2e` PASS.
