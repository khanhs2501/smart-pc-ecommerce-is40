# Hệ thống Thương mại Điện tử Linh kiện Máy tính tích hợp Smart PC Builder & AI Tư vấn Cấu hình

> **Đề tài số 40** — Hệ Đại học (DH) · Chuyên ngành **Hệ thống thông tin (Information Systems – IS)** · GVHD: **Ngô Hữu Dũng**

---

## 1. Tổng quan Hệ thống

**PCForge IS-40** là nền tảng thương mại điện tử chuyên sâu dành cho doanh nghiệp kinh doanh linh kiện máy tính, giải quyết trọn vẹn bài toán liên thông từ **Quản trị biến thể SKU & định danh kho theo Serial Number** → **Kiểm tra ràng buộc tương thích phần cứng (Smart PC Builder)** → **Tư vấn cấu hình bằng AI (Gemini Function Calling + Kiểm chứng ngược)** → **Thanh toán trực tuyến (VNPay / PayOS Signed Webhook)** → **Hậu mãi Bảo hành điện tử (E-Warranty) & Ticket hỗ trợ**.

### 5 Phân hệ Chức năng Cốt lõi
1. **Thương mại điện tử & Quản lý kho theo SKU / Serial Number:**
   - Phân tách 3 tầng dữ liệu: `Product` → `ProductVariant (SKU)` → `InventoryItem (Serial Number)`.
   - Quản lý nhập kho theo lô Serial Number (chống trùng mã SN), xuất kho gán từng mã SN vật lý (thủ công hoặc tự động FIFO) trước khi giao hàng.
   - Tích hợp thanh toán trực tuyến **VNPay** (`HMAC-SHA512`) và **PayOS** (`HMAC-SHA256`) kèm cổng Sandbox mô phỏng ký số Webhook tự động cập nhật trạng thái `PAID`.
2. **Smart PC Builder (Thuật toán Kiểm tra Ràng buộc Phần cứng):**
   - Giao diện chọn 8 nhóm linh kiện (`CPU`, `MAINBOARD`, `RAM`, `GPU`, `STORAGE`, `PSU`, `CASE`, `COOLER`), tự động lọc linh kiện tương thích và đẩy trọn bộ vào giỏ hàng.
   - Kiểm tra đầy đủ 5 nhóm luật: Socket & Chipset/BIOS; Chuẩn RAM DDR4/DDR5, số khe & dung lượng/Bus tối đa; Công suất nguồn PSU so với tổng TDP + khoảng dự phòng 25% & cổng `12VHPWR`; Kích thước vật lý Mainboard (`ATX`/`mATX`/`ITX`), chiều dài VGA (`mm`), chiều cao tản khí / kích thước Radiator (`mm`) so với vỏ Case; Số khe `M.2 NVMe` & cổng `SATA`.
3. **AI Tư vấn Cấu hình & Sản phẩm (`@google/genai` Function Calling):**
   - Kết nối mô hình `gemini-helium` qua Function Calling truy vấn trực tiếp tồn kho PostgreSQL thực tế (kèm bộ giải tối ưu ràng buộc nội bộ khi chạy offline chưa cấu hình `GEMINI_API_KEY`).
   - Mọi cấu hình AI gợi ý đều chạy ngược qua bộ kiểm tra tương thích của **Smart PC Builder** để đảm bảo **0% linh kiện bịa, 100% còn tồn kho SN và 100% tương thích phần cứng**.
4. **Hậu mãi: E-Warranty & Support Ticket:**
   - Tự động kích hoạt `WarrantyRecord` cho từng mã Serial Number ngay khi đơn hàng chuyển sang `COMPLETED`. Cho phép tra cứu công khai theo **Serial Number** hoặc **Mã đơn hàng**.
   - Hệ thống Ticket hỗ trợ kỹ thuật / khiếu nại / RMA đính kèm Mã đơn & Serial Number với quy trình `NEW (Mới)` → `IN_PROGRESS (Đang xử lý)` → `CLOSED (Đã đóng)`.
5. **Xác thực JWT & Phân quyền RBAC 4 Vai trò:**
   - Bảo mật API bằng `Access Token` + `Refresh Token` (lưu băm SHA-256, hỗ trợ xoay vòng & thu hồi).
   - Phân quyền chặt chẽ cho 4 vai trò: `CUSTOMER`, `WAREHOUSE_TECH`, `SUPPORT_SALES`, `ADMIN`.

---

## 2. Cấu trúc Thư mục Dự án (Monorepo)

```text
smart-pc-ecommerce-is40/
├── packages/shared/           # Shared Types & Thuật toán lõi Smart PC Builder Constraint Engine
├── apps/api/                  # Node.js + Express + TypeScript + Prisma + PostgreSQL RESTful API
│   ├── prisma/schema.prisma   # Lược đồ CSDL vật lý 15 bảng chuẩn Hệ thống thông tin
│   ├── prisma/seed.ts         # Dữ liệu mẫu: 29 sản phẩm, 42 SKU, 315 Serial Numbers, 4 tài khoản RBAC
│   └── src/__tests__/         # Bộ kiểm thử tự động toàn diện (PC Builder, AI, Kho SN, Webhook, RBAC)
├── apps/web/                  # Next.js 15 (React 19, TypeScript, Custom CSS Design System)
└── docs/                      # Bộ hồ sơ phân tích thiết kế Hệ thống thông tin (IS)
    ├── 01-BRD-SRS-UseCase.md
    ├── 02-ERD-Database-Architecture.md
    ├── 03-Sequence-Activity-Diagrams.md
    └── 04-Test-Cases.md
```

---

## 3. Hướng dẫn Cài đặt & Chạy Dự án

### Bước 1: Khởi chạy PostgreSQL 16
```bash
docker compose up -d
```

### Bước 2: Cài đặt thư viện, đồng bộ CSDL & nạp dữ liệu mẫu
```bash
cp .env.example apps/api/.env
npm install
npm run build:shared
npm run db:generate
npm run db:push
npm run db:seed
```

### Bước 3: Khởi chạy Backend API (`:4000`) & Frontend Web (`:3000`)
```bash
# Terminal 1 - RESTful API Server
npm run dev:api

# Terminal 2 - Next.js Web Application
npm run dev:web
```
Truy cập ứng dụng tại: `http://localhost:3000`

### Bước 4: Chạy Bộ Kiểm thử Tự động (Automated Test Cases)
```bash
npm test
```

---

## 4. Tài khoản Demo Phân quyền RBAC (Mật khẩu chung: `Password@123`)

| Vai trò | Email đăng nhập | Quyền hạn chính để demo đồ án |
| :--- | :--- | :--- |
| **Khách hàng (`CUSTOMER`)** | `khachhang@pcforge.vn` | Mua sắm, Smart PC Builder, AI Tư vấn, Thanh toán VNPay/PayOS, Tra cứu E-Warranty (`SN-VGAR4060B-0001`), gửi Ticket |
| **Kho & Kỹ thuật (`WAREHOUSE_TECH`)** | `warehouse@pcforge.vn` | Nhập kho lô Serial Number, Đóng gói & gán mã SN cho đơn `ORD-20261230-1002`, Duyệt bảo hành RMA |
| **CSKH & Bán hàng (`SUPPORT_SALES`)** | `support@pcforge.vn` | Duyệt đơn hàng, xác nhận giao thành công (tự kích hoạt E-Warranty), trả lời & đóng Ticket `TCK-20261229-2001` |
| **Quản trị viên (`ADMIN`)** | `admin@pcforge.vn` | Toàn quyền hệ thống, xem Dashboard thống kê doanh thu, thêm sản phẩm/SKU, phân quyền người dùng |
