# EngBoost — Học Tiếng Anh Giao Tiếp Thực Chiến (PWA + Firebase Auth/Firestore)

Ứng dụng học tiếng Anh đa thiết bị (Laptop + Điện thoại), cài được ra màn hình chính như app thật (PWA), hỗ trợ **Đăng nhập & Tách dữ liệu riêng theo từng tài khoản** qua **Firebase Auth + Cloud Firestore** (kèm tự động nhập dữ liệu cũ từ `localStorage` ở lần đăng nhập đầu tiên).

---

## 1. Công nghệ & Thư viện cốt lõi
- **Vite + TypeScript (`strict: true`)**: Build gọn nhẹ, kiểm tra kiểu chặt chẽ.
- **Firebase (Auth + Firestore)**: Đăng nhập Email/Password + Google Sign-In, lưu dữ liệu tách biệt theo `users/{uid}/appData/state` kèm real-time sync đa thiết bị.
- **Zod**: Validate form (Đăng nhập/Đăng ký/Thêm từ) và kiểm duyệt schema dữ liệu từ Firestore/Backup/Gemini.
- **Zustand (`zustand/vanilla`)**: Quản lý global state tập trung (`authUser`, `appState`, `syncStatus`, `currentTab`).
- **Lucide**: Bộ icon SVG sắc nét, đồng bộ.

---

## 2. Chạy thử & Kiểm thử (Local)

```bash
# 1. Cài đặt dependencies
npm install

# 2. Tạo file cấu hình môi trường từ mẫu
cp .env.example .env
# (Mở .env và điền 6 biến VITE_FIREBASE_* từ Firebase Console)

# 3. Chạy ứng dụng ở chế độ dev
npm run dev

# 4. Kiểm tra chất lượng code & build production
npm run typecheck
npm run lint
npm test
npm run build
```

---

## 3. Cấu hình nhanh Firebase Console (3 phút)
1. Vào [console.firebase.google.com](https://console.firebase.google.com) → tạo Project mới → thêm Web App (`</>`) → copy 6 giá trị vào `.env` (xem chú thích trong `.env.example`).
2. Vào **Authentication → Sign-in method** → bật **Email/Password** và **Google**.
3. Vào **Authentication → Settings → Authorized domains** → thêm tên miền deploy (ví dụ `tanhaune.github.io`, `localhost` đã có sẵn).
4. Vào **Firestore Database → Create database** → tab **Rules** → dán nội dung file [`firestore.rules`](./firestore.rules) và nhấn **Publish** để chặn tuyệt đối truy cập chéo giữa các tài khoản.

---

## 4. Deploy lên GitHub Pages (Tự động qua GitHub Actions)
- Repository đã tích hợp sẵn [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml).
- Trên GitHub Repo: vào **Settings → Pages → Source** chọn **GitHub Actions**.
- Vào **Settings → Secrets and variables → Actions** thêm 6 Repository Secrets trùng tên với `.env.example` (`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`).
- Mỗi lần push lên nhánh `main`, hệ thống tự động chạy `typecheck → lint → test → build` và deploy lên `https://<username>.github.io/<repo>/`.
