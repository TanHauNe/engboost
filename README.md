# EngBoost — Học Tiếng Anh Giao Tiếp Thực Chiến (PWA + Cloud Sync)

Ứng dụng web học tiếng Anh đa thiết bị (Laptop + Điện thoại), cài được ra màn hình chính như app thật (PWA) và **tự động đồng bộ dữ liệu qua GitHub Secret Gist** mà không cần dựng backend.

---

## 1. Cấu trúc mã nguồn

```text
├── index.html             # Entry PWA (semantic HTML + a11y)
├── engboost.html          # Đồng bộ với index.html (chạy trực tiếp hoặc qua server)
├── manifest.json          # Cấu hình PWA (standalone, theme, icon SVG)
├── sw.js                  # Service Worker (cache app shell, network-only cho GitHub API)
├── css/
│   └── styles.css         # Design tokens, responsive grids, 3D flashcard, focus-visible
├── js/
│   ├── utils.js           # Helper thuần: escapeHtml/Attr, ngày local, so sánh điểm, parse JSON
│   ├── data.js            # Kho 132 từ vựng, 16 lỗi Việt–Anh, 6 ngữ pháp, 10 chủ đề nói
│   ├── state.js           # Schema validation/sanitize, smart merge, streak, ICS & CSV builder
│   ├── speech.js          # Web Speech API + AudioContext singleton (không leak)
│   ├── ui.js              # Toast (kèm nút Thử lại), Modal manager (Escape, backdrop, focus)
│   ├── cloud-sync.js      # GitHub Secret Gist sync (debounce 5s, dirty flag, rate-limit cooldown)
│   ├── modals.js          # Quản lý từ vựng, Smart Import Gemini, Sao lưu/Khôi phục JSON
│   ├── app.js             # Router tab, theme, counters, khởi tạo ứng dụng
│   └── views/             # 6 màn hình tách biệt (dashboard, daily, vocab, grammar, practice, speaking)
└── tests/
    └── core.test.mjs      # Unit test tự động (Node.js built-in test runner, không cần npm install)
```

---

## 2. Chạy thử & Kiểm thử (Local)

```bash
# Chạy unit test & kiểm tra cú pháp (yêu cầu Node.js >= 18)
node --test tests/core.test.mjs

# Khởi chạy web server cục bộ
python -m http.server 8080
# hoặc: npx serve .
```
Sau đó mở trình duyệt truy cập `http://localhost:8080/index.html`.

---

## 3. Deploy lên GitHub Pages hoặc Vercel trong 1 phút

### Cách A: GitHub Pages (Miễn phí)
1. Push toàn bộ thư mục lên nhánh `main` của repository GitHub.
2. Vào **Settings** → **Pages** → **Deploy from a branch** → nhánh `main` (`/ (root)`) → **Save**.
3. Truy cập `https://<username>.github.io/<repo-name>/`.

### Cách B: Vercel (Miễn phí)
1. Kết nối repo GitHub tại [vercel.com](https://vercel.com).
2. Chọn thư mục dự án → **Deploy** (không cần build command).

---

## 4. Tạo GitHub Token & Đồng bộ Laptop ↔ Điện thoại
1. Trên GitHub, vào **Settings** → **Developer settings** → **Personal access tokens** → **Tokens (classic)** → **Generate new token (classic)**.
2. Đặt tên tùy ý (ví dụ `EngBoost Sync`), **chỉ tick duy nhất quyền `gist`**, rồi nhấn **Generate token** và copy mã token.
3. **Trên Laptop:**
   - Mở EngBoost → nhấn nút **☁️ Cloud Sync** trên thanh tiêu đề.
   - Dán Token vào ô **GitHub Personal Access Token**, **để trống ô Gist ID**.
   - Nhấn **🔍 Kiểm tra Token & Quyền gist** (tùy chọn) rồi nhấn **🔗 Kết nối & Đồng bộ ngay**. App sẽ tự tạo 1 Secret Gist tên `engboost_sync_data.json` và hiển thị **Gist ID**.
   - Nhấn **📋 Copy** để sao chép Gist ID.
4. **Trên Điện thoại:**
   - Mở cùng đường dẫn web EngBoost → nhấn **☁️ Cloud Sync**.
   - Dán **Token** và **Gist ID** vừa copy → nhấn **🔗 Kết nối & Đồng bộ ngay**.
   - Từ giờ mọi thay đổi sẽ tự đẩy lên sau 5 giây (đồng hồ học tự đồng bộ mỗi 60 giây hoặc khi tạm dừng/ẩn app) và tự kéo + gộp thông minh khi mở trên thiết bị khác.

---

## 5. Cài đặt lên màn hình chính (PWA)
- **iPhone / iPad (Safari):** Mở trang web → nhấn nút **Chia sẻ (Share)** → chọn **Thêm vào MH chính (Add to Home Screen)** → **Thêm**.
- **Android (Chrome):** Mở trang web → nhấn menu **⋮** → chọn **Cài đặt ứng dụng (Install app)** hoặc **Thêm vào màn hình chính**.
