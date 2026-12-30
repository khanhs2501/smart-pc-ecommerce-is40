# Tài liệu Đặc tả Yêu cầu Nghiệp vụ & Phần mềm (BRD / SRS) — Đề tài số 40

- **Tên đề tài:** Hệ thống thương mại điện tử linh kiện máy tính tích hợp Smart PC Builder và AI tư vấn cấu hình
- **Hệ đào tạo:** Đại học (DH) — **Chuyên ngành:** Hệ thống thông tin (Information Systems – IS)
- **Giảng viên hướng dẫn (GVHD):** Ngô Hữu Dũng

---

## 1. Mục tiêu Nghiệp vụ (Business Requirements – BRD)

Các cửa hàng kinh doanh linh kiện máy tính thực tế gặp 4 bài toán nghiệp vụ cốt lõi mà các website thương mại điện tử thông thường không giải quyết được:

1. **Quản lý biến thể SKU và định danh từng sản phẩm vật lý bằng Serial Number (SN):** Một dòng RAM Kingston FURY Beast DDR5 có nhiều cấu hình (16GB/32GB, Bus 5600/6000/7200MHz, Đen/Trắng) tương ứng từng mã SKU. Khi nhập/xuất kho, cửa hàng bắt buộc phải truy vết chính xác **chiếc linh kiện có mã Serial Number nào** đã bán cho đơn hàng nào để chống gian lận tráo hàng khi bảo hành.
2. **Rào cản kỹ thuật khi tự lắp ráp PC (Hardware Compatibility):** Khách hàng phổ thông dễ mua nhầm CPU AMD AM5 lắp vào Mainboard Intel LGA1700, mua RAM DDR5 lắp vào bo mạch DDR4, chọn tản khí quá cao cấn nắp vỏ Case, hoặc chọn nguồn PSU không đủ công suất thực dẫn đến sập nguồn.
3. **Tư vấn cấu hình tự động nhưng phải khớp tồn kho thật:** Các chatbot LLM thông thường hay tự bịa tên linh kiện không bán tại shop, báo sai giá hoặc gợi ý cấu hình xung đột phần cứng.
4. **Liên thông vòng đời Hậu mãi (E-Warranty & Support Ticket):** Bảo hành cần được kích hoạt tự động theo từng Serial Number ngay khi giao hàng thành công mà không cần phiếu giấy, đồng thời liên kết trực tiếp với hệ thống phiếu yêu cầu hỗ trợ kỹ thuật / RMA.

---

## 2. Phân tích Tác nhân & Ma trận Phân quyền (RBAC Matrix)

Hệ thống bảo mật RESTful API bằng **JWT (Access Token ngắn hạn + Refresh Token lưu băm SHA-256 có xoay vòng/thu hồi)** và phân quyền chi tiết cho **4 vai trò**:

| Nghiệp vụ / Phân hệ | Khách hàng (`CUSTOMER`) | Nhân viên Kho / Kỹ thuật (`WAREHOUSE_TECH`) | Nhân viên CSKH / Bán hàng (`SUPPORT_SALES`) | Quản trị viên (`ADMIN`) |
| :--- | :---: | :---: | :---: | :---: |
| Xem sản phẩm, lọc biến thể SKU, tra cứu E-Warranty công khai | ✅ | ✅ | ✅ | ✅ |
| Tự xây dựng cấu hình trên **Smart PC Builder** & hỏi **AI Tư vấn** | ✅ | ✅ | ✅ | ✅ |
| Giỏ hàng, Đặt hàng, Thanh toán VNPay / PayOS / COD | ✅ | ❌ | ❌ | ✅ |
| Gửi Ticket hỗ trợ / bảo hành đính kèm Mã đơn & Serial Number | ✅ | ❌ | ❌ | ✅ |
| Thêm sản phẩm / biến thể SKU & chuẩn hóa thông số kỹ thuật | ❌ | ✅ | ❌ | ✅ |
| Nhập kho lô Serial Number, kiểm tra trùng lặp SN | ❌ | ✅ | ❌ | ✅ |
| Đóng gói đơn hàng: Quét / Gán Serial Number vật lý (Thủ công / FIFO) | ❌ | ✅ | ❌ | ✅ |
| Tiếp nhận & duyệt trạng thái Bảo hành Điện tử (RMA) | ❌ | ✅ | ❌ | ✅ |
| Duyệt đơn hàng, xác nhận hoàn tất giao hàng (kích hoạt E-Warranty) | ❌ | ❌ | ✅ | ✅ |
| Tiếp nhận, phản hồi & đóng Ticket hỗ trợ khách hàng | ❌ | ✅ (Kỹ thuật) | ✅ | ✅ |
| Quản lý người dùng, cấp/thu hồi vai trò RBAC, xem Thống kê Doanh thu | ❌ | ❌ (Chỉ xem kho) | ❌ (Chỉ xem đơn) | ✅ |

---

## 3. Sơ đồ Use Case Tổng quát & Theo Vai trò

### 3.1. Sơ đồ Use Case Tổng quát Hệ thống

```mermaid
flowchart LR
  Guest["Khách vãng lai"]
  Customer["Khách hàng (CUSTOMER)"]
  Warehouse["NV Kho & Kỹ thuật (WAREHOUSE_TECH)"]
  Sales["NV CSKH & Bán hàng (SUPPORT_SALES)"]
  Admin["Quản trị viên (ADMIN)"]
  PaymentGW["Cổng VNPay / PayOS"]
  GeminiLLM["Gemini Helium LLM API"]

  subgraph System["Hệ thống TMĐT Linh kiện PCForge IS-40"]
    UC01["UC01: Duyệt danh mục, biến thể SKU & tồn kho SN"]
    UC02["UC02: Xây dựng cấu hình & kiểm tra ràng buộc (Smart PC Builder)"]
    UC03["UC03: Tư vấn cấu hình bằng AI (Function Calling + Kiểm chứng)"]
    UC04["UC04: Tra cứu E-Warranty theo Serial Number / Mã đơn"]
    UC05["UC05: Đăng ký / Đăng nhập JWT (Access + Refresh Token)"]
    UC06["UC06: Quản lý Giỏ hàng & Đặt hàng"]
    UC07["UC07: Thanh toán trực tuyến & Xử lý Signed Webhook"]
    UC08["UC08: Gửi & theo dõi Ticket Hỗ trợ / Bảo hành"]
    UC09["UC09: Nhập kho lô Serial Number & Quản lý SKU"]
    UC10["UC10: Xuất kho gán Serial Number vật lý cho Đơn hàng"]
    UC11["UC11: Xử lý Bảo hành RMA theo Serial Number"]
    UC12["UC12: Duyệt đơn, Hoàn tất giao & Tự kích hoạt E-Warranty"]
    UC13["UC13: Tiếp nhận, phản hồi & đóng Ticket"]
    UC14["UC14: Quản lý phân quyền RBAC & Thống kê Doanh thu"]
  end

  Guest --> UC01
  Guest --> UC02
  Guest --> UC03
  Guest --> UC04
  Guest --> UC05

  Customer --> UC01
  Customer --> UC02
  Customer --> UC03
  Customer --> UC04
  Customer --> UC06
  Customer --> UC07
  Customer --> UC08

  UC03 <--> GeminiLLM
  UC07 <--> PaymentGW

  Warehouse --> UC09
  Warehouse --> UC10
  Warehouse --> UC11

  Sales --> UC12
  Sales --> UC13

  Admin --> UC09
  Admin --> UC10
  Admin --> UC12
  Admin --> UC13
  Admin --> UC14
```

---

## 4. Đặc tả Yêu cầu Chức năng Cốt lõi (Functional Requirements – SRS)

### 4.1. Phân hệ TMĐT & Quản lý Kho theo SKU / Serial Number
- **FR-CAT-01:** Mỗi sản phẩm (`Product`) thuộc 1 trong 8 nhóm linh kiện (`CPU`, `MAINBOARD`, `RAM`, `GPU`, `STORAGE`, `PSU`, `CASE`, `COOLER`) và có từ 1 đến nhiều biến thể `ProductVariant` định danh bởi mã `sku` duy nhất.
- **FR-INV-01:** Số lượng tồn kho khả dụng của mỗi SKU **không lưu bằng một con số tĩnh dễ sai lệch**, mà được tính trực tiếp từ số dòng `InventoryItem` có trạng thái `IN_STOCK`.
- **FR-INV-02:** Khi nhập lô hàng mới (`POST /api/v1/admin/inventory/import`), hệ thống kiểm tra tính duy nhất toàn cục của từng `serialNumber`, tạo bản ghi `InventoryItem` và ghi nhận nhật ký `StockMovement (INBOUND)`.
- **FR-ORD-01:** Vòng đời trạng thái đơn hàng gồm 5 trạng thái chặt chẽ: `PENDING_APPROVAL` → `PACKING` → `SHIPPING` → `COMPLETED` (hoặc `CANCELLED`).
- **FR-ORD-02 (Ràng buộc nghiệp vụ xuất kho):** Hệ thống chặn chuyển trạng thái từ `PACKING` sang `SHIPPING` nếu bất kỳ `OrderItem` nào chưa được gán đủ số lượng `serialNumber` bằng với `quantity` đặt mua.
- **FR-PAY-01:** Hỗ trợ thanh toán trực tuyến qua **VNPay** (kiểm tra chữ ký `HMAC-SHA512` `vnp_SecureHash`) và **PayOS** (kiểm tra chữ ký `HMAC-SHA256`), tự động cập nhật `paymentStatus = PAID` qua Webhook mà không cần nhân viên đối soát thủ công.

### 4.2. Phân hệ Smart PC Builder (5 Nhóm Luật Ràng buộc Phần cứng)
- **FR-BLD-01 (Socket & Chipset/BIOS):** `CPU.socket == MAINBOARD.socket` (ví dụ `LGA1700`, `AM5`, `AM4`). Cảnh báo `WARNING` nếu thế hệ CPU cần cập nhật BIOS trên bo mạch chủ đời trước.
- **FR-BLD-02 (Chuẩn RAM, Số khe & Dung lượng/Bus):**
  - `RAM.ramType == MAINBOARD.ramType` (`DDR4` hoặc `DDR5`) và thuộc `CPU.supportedRamTypes`.
  - Tổng số thanh RAM vật lý (`SUM(modules * quantity)`) `<= MAINBOARD.ramSlots`.
  - Tổng dung lượng RAM (`GB`) `<= MAINBOARD.maxRamGb`. Cảnh báo hạ xung nếu `RAM.busMhz > MAINBOARD.maxRamBusMhz`.
- **FR-BLD-03 (Công suất Nguồn PSU & Cổng cấp nguồn):**
  - Tính `EstimatedPowerW = CPU.tdpW + GPU.tdpW + 50W (mainboard/fan) + 6W * số thanh RAM + 7W * số ổ cứng + CoolerW`.
  - Báo lỗi `ERROR` nếu `PSU.wattageW < EstimatedPowerW * 1.10`. Cảnh báo `WARNING` nếu `PSU.wattageW < max(EstimatedPowerW * 1.25, GPU.recommendedPsuW)` hoặc VGA dùng đầu `12VHPWR` nhưng PSU không có cáp `12VHPWR` nguyên bản.
- **FR-BLD-04 (Kích thước Vật lý Case / Mainboard / VGA / Tản nhiệt / Nguồn):**
  - `MAINBOARD.formFactor` (`ATX`, `mATX`, `ITX`) phải nằm trong `CASE.supportedFormFactors`.
  - `GPU.lengthMm <= CASE.maxGpuLengthMm`.
  - Với tản khí: `COOLER.heightMm <= CASE.maxCoolerHeightMm`. Với tản nước AIO: `COOLER.radiatorSizeMm <= CASE.maxRadiatorMm`. Ngàm tản nhiệt phải hỗ trợ `CPU.socket`.
  - `PSU.formFactor` (`ATX` / `SFX`) phải khớp khoang nguồn của `CASE`.
- **FR-BLD-05 (Khe cắm Lưu trữ M.2 NVMe & SATA):**
  - Tổng số ổ cứng chuẩn `M2_NVME` `<= MAINBOARD.m2Slots`.
  - Tổng số ổ cứng chuẩn `SATA` `<= MAINBOARD.sataPorts`.

### 4.3. Phân hệ AI Tư vấn Cấu hình & Sản phẩm
- **FR-AI-01:** Tích hợp mô hình `gemini-helium` qua SDK `@google/genai` với cơ chế **Function Calling (`tools`)** truy vấn trực tiếp bảng `ProductVariant` & `InventoryItem` trong PostgreSQL.
- **FR-AI-02 (Vòng kiểm chứng tương thích ngược):** Mọi danh sách SKU do AI đề xuất đều bắt buộc chạy ngược qua `pcBuilderService.evaluateSelection()` trước khi trả về giao diện khách hàng, đảm bảo **0% linh kiện ảo, 100% còn tồn kho SN và 100% không xung đột phần cứng**.

### 4.4. Phân hệ Hậu mãi: E-Warranty & Support Ticket
- **FR-WAR-01:** Trong cùng một Database Transaction khi đơn hàng chuyển sang `COMPLETED`, hệ thống tự động sinh bản ghi `WarrantyRecord` cho từng `InventoryItem` đã xuất trong đơn với `expiresAt = activatedAt + warrantyMonthsSnapshot`.
- **FR-TCK-01:** Khách hàng tạo `SupportTicket` có thể đính kèm `orderCode` và `serialNumber` (hệ thống tự động liên kết tới `WarrantyRecord`). Nhân viên phản hồi sẽ tự động chuyển trạng thái từ `NEW` (Mới) → `IN_PROGRESS` (Đang xử lý) và đóng phiếu `CLOSED` (Đã đóng) khi hoàn tất.
