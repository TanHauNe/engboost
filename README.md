# EngBoost — Học Tiếng Anh Giao Tiếp Thực Chiến (PWA + Cloud Sync)

Ứng dụng web học tiếng Anh đa thiết bị (Laptop + Điện thoại), cài được ra màn hình chính như app thật (PWA) và **tự động đồng bộ dữ liệu qua GitHub Secret Gist** mà không cần dựng backend.

---

## 1. Chạy thử trên máy tính (Local)
Mở terminal tại thư mục dự án và chạy một trong các lệnh sau:

```bash
# Cách 1: Dùng Python
python -m http.server 8080

# Cách 2: Dùng Node.js
npx serve .
```
Sau đó mở trình duyệt truy cập `http://localhost:8080` (hoặc `http://localhost:8080/index.html`).

---

## 2. Đẩy lên GitHub Pages hoặc Vercel trong 1 phút

### Cách A: GitHub Pages (Miễn phí)
1. Tạo 1 repository mới trên GitHub và push toàn bộ file (`index.html`, `engboost.html`, `manifest.json`, `sw.js`, `README.md`) lên nhánh `main`.
2. Vào **Settings** → **Pages** → **Build and deployment** → chọn **Deploy from a branch** → nhánh `main` (`/ (root)`) → **Save**.
3. Sau ~30 giây, app sẽ chạy tại `https://<username>.github.io/<repo-name>/`.

### Cách B: Vercel (Miễn phí)
1. Cài Vercel CLI hoặc kết nối repo GitHub tại [vercel.com](https://vercel.com).
2. Chọn thư mục dự án → **Deploy** (không cần build command).

---

## 3. Tạo GitHub Token & Đồng bộ Laptop ↔ Điện thoại
1. Trên GitHub, vào **Settings** → **Developer settings** → **Personal access tokens** → **Tokens (classic)** → **Generate new token (classic)**.
2. Đặt tên tùy ý (ví dụ `EngBoost Sync`), **chỉ tick duy nhất quyền `gist`**, rồi nhấn **Generate token** và copy mã token.
3. **Trên Laptop:**
   - Mở EngBoost → nhấn nút **☁️ Cloud Sync** trên thanh tiêu đề.
   - Dán Token vào ô **GitHub Personal Access Token**, **để trống ô Gist ID**.
   - Nhấn **🔗 Kết nối & Đồng bộ ngay**. App sẽ tự tạo 1 Secret Gist tên `engboost_sync_data.json` và hiển thị **Gist ID**.
   - Nhấn **📋 Copy** để sao chép Gist ID.
4. **Trên Điện thoại:**
   - Mở cùng đường dẫn web EngBoost → nhấn **☁️ Cloud Sync**.
   - Dán **Token** và **Gist ID** vừa copy → nhấn **🔗 Kết nối & Đồng bộ ngay**.
   - Từ giờ mọi tiến độ học sẽ tự động đẩy lên sau 2 giây và tự động kéo + gộp thông minh khi bạn mở app trên thiết bị khác!

---

## 4. Cài đặt lên màn hình chính (PWA)
- **iPhone / iPad (Safari):** Mở trang web → nhấn nút **Chia sẻ (Share)** ở thanh dưới → chọn **Thêm vào MH chính (Add to Home Screen)** → **Thêm**.
- **Android (Chrome):** Mở trang web → nhấn menu **⋮** góc trên phải → chọn **Cài đặt ứng dụng (Install app)** hoặc **Thêm vào màn hình chính**.
