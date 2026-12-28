# EngBoost — Engineering Standards & Agent Rules (`AGENTS.md`)

Tài liệu này khóa chuẩn kiến trúc, chất lượng mã nguồn, giao diện, bảo mật và quy trình kiểm chứng cho toàn bộ dự án **EngBoost**. Mọi đóng góp và công cụ AI làm việc trên repo đều phải tuân thủ.

---

## 1. Clean Code & TypeScript Strict
- **TypeScript `strict: true`** bắt buộc trên toàn bộ `src/`, `tests/`, `e2e/` và config:
  - CẤM `any`, `@ts-ignore`, `@ts-expect-error`, ép kiểu rủi ro (`as unknown as ...` không qua guard/schema).
  - CẤM `catch {}` rỗng hoặc comment tắt lint (`eslint-disable`) để lách lỗi.
  - Validate toàn bộ dữ liệu biên (form, file JSON, API response, storage) bằng **Zod**.
- **Tách trách nhiệm rõ ràng:**
  - `src/styles/tokens.css` & `src/components/ui/`: Design Tokens & UI Primitives tái sử dụng.
  - `src/core/`: Pure domain logic & state operations (dễ unit test, không phụ thuộc DOM).
  - `src/services/`: Auth, Cloud Transport (Firebase/HTTP), IndexedDB Offline Cache & Outbox Queue, Speech, Gist Sync.
  - `src/store/`: Global state (Zustand vanilla) cô lập tuyệt đối theo `userId`.
  - `src/ui/`: Views & Modals ghép từ UI Primitives.
- **Không để lại mã chết, import thừa hay `console.log` in dữ liệu nhạy cảm** (token, email, mật khẩu, payload riêng tư).

---

## 2. Design Tokens & UI/UX Standards (Shadcn / Linear)
- **Semantic Tokens (`src/styles/tokens.css`):**
  - Hỗ trợ đầy đủ **Light / Dark / System** qua hook `useTheme` + `ThemeToggle` và inline anti-FOUC script trong `<head>`.
  - Dark mode dùng nền charcoal sâu (`#0b0d13` / `#12151e`), top inset highlight nhẹ, viền hairline bán trong suốt, bóng đổ tinh tế và tương phản đạt chuẩn WCAG AA.
- **Typography & Layout:**
  - Thang chữ 6 bậc rõ ràng, siết `letter-spacing` âm cho heading lớn.
  - Dùng `.num` (`font-variant-numeric: tabular-nums`) cho mọi số liệu, đồng hồ, tỉ lệ, tiến độ.
  - Dùng `.measure` (`max-width: 65ch`) cho đoạn văn dài và `.page-container` để khóa trục gióng trang.
- **Spacing & Geometry:**
  - Thang khoảng cách chuẩn bội số **4px / 8px** theo nguyên lý **proximity** (khoảng cách giữa các nhóm ≥ 1.5–2× khoảng cách trong nhóm).
  - Bo góc lồng nhau **đồng tâm**: `R_outer = R_inner + padding` (`.nested-frame` + `.nested-inner`).
  - Khóa chiều cao control đồng bộ trên cùng hàng: `sm = 32px`, `md = 36px`, `lg = 40px` trên desktop và **tối thiểu 44px** vùng chạm trên mobile (`pointer: coarse`).
  - Không lồng card trong card với viền thừa; thống nhất độ dày nét icon Lucide (`stroke-width: 1.65`).
- **Đầy đủ trạng thái & Accessibility (a11y):**
  - Đủ `Skeleton` bám layout khi tải lần đầu, `EmptyState` có CTA rõ, `Alert`/`Toast` lỗi tiếng Việt kèm nút thử lại, nút `Button` mặc định `type="button"` và tự khóa khi `loading`.
  - Liên kết `label` / `hint` / `error` bằng `useId()` (`aria-invalid`, `aria-describedby`), có `aria-label` cho nút chỉ có icon, `:focus-visible` rõ ràng, hỗ trợ `Tab` / `Enter` / `Escape` và tôn trọng `prefers-reduced-motion`.
  - Không bao giờ tràn ngang (`scrollWidth <= clientWidth`) trên Desktop (`1280x720`) và Mobile (`390x844`).

---

## 3. Bảo mật & Cô lập dữ liệu theo `userId`
- **Không hard-code secret/API key/mật khẩu** trong source code; mọi cấu hình đi qua biến môi trường (`.env` nằm trong `.gitignore`, cập nhật `.env.example` / `.env.test.example`).
- **Security Rules chặt chẽ (`firestore.rules`):**
  - Tách rõ từng quyền `get`, `list`, `create`, `update`, `delete` theo từng collection/subcollection.
  - CẤM rule mở rộng (`if true`, chỉ check `auth != null` mà không khớp `uid`).
  - `create` bắt buộc `request.resource.data.uid == request.auth.uid`; `update` cấm thay đổi `uid`, `ownerId`, `role`.
  - Không tin vào bộ lọc chỉ chạy ở frontend; chặn truy cập chéo tài khoản (IDOR / BOLA) cả ở rules lẫn transport layer.
- **Cô lập Client:**
  - Gắn `uid` vào toàn bộ storage key, cache key, IndexedDB partition và query key.
  - Khi đăng xuất hoặc chuyển tài khoản: hủy ngay toàn bộ realtime listener (`onSnapshot`), abort request đang bay, xóa sạch cache in-memory và state cũ để không bao giờ nháy/lộ dữ liệu tài khoản trước.

---

## 4. Hiệu năng, Optimistic Update & Offline-First
- **Tối ưu tải:** Khử request waterfall bằng `Promise.all`, khử request trùng, stale-while-revalidate theo `userId`, giữ nguyên dữ liệu cache khi background refetch (không che màn hình).
- **Optimistic Update an toàn:**
  - Áp dụng cho CRUD thường xuyên (thêm/xóa từ vựng, đổi trạng thái thuộc/ôn, lưu ghi chú kỷ luật, xóa lỗi/ngữ pháp).
  - KHÔNG áp dụng cho Auth, đổi mật khẩu, phân quyền hoặc thao tác nhạy cảm.
  - Đủ vòng đời: hủy fetch đang bay → lưu snapshot → cập nhật UI/cache ngay (ID tạm khi tạo mới) → lỗi server rollback chính xác về snapshot + Toast tiếng Việt kèm nút **Thử lại** → `onSettled` đồng bộ chuẩn; khóa chống double-submit.
- **Offline-First & Outbox Queue (IndexedDB phân vùng theo `userId`):**
  - Mỗi mục outbox chứa: `id` (UUID kiêm idempotency key), `userId`, `operation` (`create`/`update`/`delete`), `entity`, `entityId`, `payload`, `createdAt`, `updatedAt`, `status` (`pending`/`syncing`/`failed`/`conflict`), `retryCount`, `lastError`.
  - Hỗ trợ coalescing thao tác trùng trên cùng item, giữ thứ tự FIFO theo entity, khóa đồng bộ đa tab (Web Locks API + fallback lease/BroadcastChannel).
  - Tự kích hoạt sync khi `online`, `visibilitychange`, khởi động/đăng nhập có mạng hoặc bấm **Đồng bộ ngay**.
  - Retry exponential backoff + jitter cho lỗi mạng/timeout/`429`/`5xx`; dừng ngay ở `400`/`403`/`404` (`failed`); tạm dừng ở `401` và yêu cầu đăng nhập lại; phát hiện & báo conflict rõ ràng.
  - Đổi tài khoản / Đăng xuất an toàn: dừng ngay sync của A, giữ nguyên hàng đợi của A trong phân vùng A (tuyệt đối không gửi bằng phiên của B), hiển thị `Modal` cảnh báo khi đăng xuất lúc còn mục `pending`/`failed`.

---

## 5. Checklist Verify Bắt Buộc Trước Khi Hoàn Tất Task
Trước khi commit hoặc báo cáo hoàn tất bất kỳ thay đổi nào:
1. `npm run typecheck` — 0 lỗi TypeScript.
2. `npm run lint` — 0 lỗi, 0 warning ESLint.
3. `npm test` — toàn bộ unit test PASS.
4. `npm run build` — build production thành công không cảnh báo lỗi.
5. `npx playwright test` (khi đã thiết lập E2E) — PASS toàn bộ Desktop & Mobile, không `console.error`/`pageerror`.
6. **An toàn vận hành:** Không tự ý chạy deploy thật lên production và không chạy test ghi/xóa trên database production thật.
