# Bộ Kịch bản Kiểm thử Hệ thống (Test Cases) — Đề tài số 40 (IS)

Bộ kịch bản dưới đây bao phủ toàn bộ các tình huống biên và ràng buộc nghiệp vụ quan trọng nhất của đồ án, đồng thời được tự động hóa kiểm thử trực tiếp trong tệp `apps/api/src/__tests__/system.test.ts` (`npm test`).

---

## 1. Nhóm Kiểm thử Smart PC Builder (Xung đột Phần cứng)

| Mã TC | Tên kịch bản kiểm thử | Dữ liệu đầu vào (SKU thực tế) | Kết quả kỳ vọng | Trạng thái |
| :--- | :--- | :--- | :--- | :---: |
| **TC-BLD-01** | Xung đột Socket CPU & Mainboard | `CPU-AMD-7600-BOX` (AM5) + `MB-ASUS-H610MK-D4` (LGA1700) | Báo lỗi `ERROR` mã `CPU_MAINBOARD_SOCKET_MISMATCH`, khóa nút đẩy nguyên bộ vào giỏ. | PASS |
| **TC-BLD-02** | Lắp sai chuẩn RAM DDR5 vào Mainboard DDR4 | `MB-MSI-B760MA-D4` (DDR4) + `RAM-KST-D5-32G-6000-BLK` (DDR5) | Báo lỗi `ERROR` mã `RAM_MAINBOARD_DDR_MISMATCH`. | PASS |
| **TC-BLD-03** | Vượt quá số khe cắm RAM vật lý trên Mainboard | `MB-ASUS-H610MK-D4` (2 khe RAM) + `RAM-COR-D4-64G-4X16-3600` (4 thanh) | Báo lỗi `ERROR` mã `RAM_SLOTS_EXCEEDED` (4 thanh > 2 khe). | PASS |
| **TC-BLD-04** | Mainboard ATX không lắp vừa vỏ Case mATX / ITX | `MB-GIGA-Z790-ATX-D5` (ATX) + `CASE-XIG-GX2-MATX` (chỉ hỗ trợ mATX/ITX) | Báo lỗi `ERROR` mã `CASE_MAINBOARD_FORM_FACTOR_MISMATCH`. | PASS |
| **TC-BLD-05** | Chiều dài VGA vượt quá giới hạn vỏ Case | `VGA-ASUS-ROG-RTX4080S` (dài 358mm) + `CASE-XIG-GX2-MATX` (tối đa 320mm) | Báo lỗi `ERROR` mã `CASE_GPU_LENGTH_EXCEEDED` (358mm > 320mm). | PASS |
| **TC-BLD-06** | Chiều cao Tản nhiệt khí cấn nắp hông Case | `COOL-DC-ASSASSIN4` (cao 164mm) + `CASE-XIG-GX2-MATX` (tối đa 160mm) | Báo lỗi `ERROR` mã `CASE_COOLER_HEIGHT_EXCEEDED` (164mm > 160mm). | PASS |
| **TC-BLD-07** | Công suất nguồn PSU không đủ gánh TDP hệ thống | `CPU-INT-14600K-BOX` (181W) + `VGA-ASUS-ROG-RTX4080S` (320W) + `PSU-COR-CX550-550W` (550W) | Báo lỗi `ERROR` mã `PSU_WATTAGE_INSUFFICIENT` (Tổng tiêu thụ ~570W, khuyến nghị >= 850W). | PASS |
| **TC-BLD-08** | Vượt quá số khe ổ cứng M.2 NVMe trên Mainboard | `MB-ASUS-H610MK-D4` (1 khe M.2) + 2 ổ `SSD-SAM-990EVO-1TB` | Báo lỗi `ERROR` mã `M2_SLOTS_EXCEEDED` (2 ổ M.2 > 1 khe). | PASS |
| **TC-BLD-09** | CPU dòng F (không iGPU) nhưng không chọn VGA rời | `CPU-INT-12400F-BOX` + không chọn GPU | Báo lỗi `ERROR` mã `CPU_NO_IGPU_REQUIRES_DISCRETE_GPU`. | PASS |
| **TC-BLD-10** | Cấu hình chuẩn tầm 20 triệu tương thích hoàn toàn | `i5-12400F` + `B760M-D4` + `16GB DDR4` + `RTX 4060` + `1TB NVMe` + `650W` + `Case mATX` + `AK120SE` | `isCompatible = true`, `errors = []`, cho phép đẩy toàn bộ vào giỏ hàng. | PASS |

---

## 2. Nhóm Kiểm thử AI Tư vấn Cấu hình (Ngân sách, Tồn kho & Chống Ảo giác)

| Mã TC | Tên kịch bản kiểm thử | Câu hỏi / Tình huống đầu vào | Kết quả kỳ vọng | Trạng thái |
| :--- | :--- | :--- | :--- | :---: |
| **TC-AI-01** | Tư vấn cấu hình thực tế đúng ngân sách 20 triệu | `"Build PC chơi game + làm đồ họa tầm 20 triệu"` | Tổng giá `<= 20.000.000 ₫`, mọi SKU đều có `inStock > 0`, `compatibilityReport.isCompatible == true`. | PASS |
| **TC-AI-02** | Không bao giờ tư vấn SKU đã hết Serial Number | Kho có `VGA-ASUS-RTX4060TI-OOS` (`inStock = 0` SN) | AI loại bỏ hoàn toàn SKU `inStock = 0`, chỉ chọn VGA còn Serial Number khả dụng trong kho. | PASS |
| **TC-AI-03** | Kiểm thử ngân sách thấp bất khả thi | `"Build PC chơi game nặng tầm 4 triệu"` | AI không tự bịa giá rẻ ảo; cảnh báo rõ mức ngân sách tối thiểu khả thi trong kho và gợi ý bộ PC hợp lệ rẻ nhất hiện có. | PASS |
| **TC-AI-04** | Tư vấn ưu tiên nền tảng theo yêu cầu hãng | `"Build PC Gaming AMD Ryzen AM5 DDR5 tầm 27 triệu"` | AI chọn đúng CPU Socket `AM5`, Mainboard `AM5`, RAM `DDR5`, tổng tiền `<= 27.000.000 ₫`, tương thích 100%. | PASS |

---

## 3. Nhóm Kiểm thử Kho Serial Number, Thanh toán Webhook, E-Warranty & RBAC

| Mã TC | Tên kịch bản kiểm thử | Các bước thực hiện | Kết quả kỳ vọng | Trạng thái |
| :--- | :--- | :--- | :--- | :---: |
| **TC-INV-01** | Chặn nhập trùng mã Serial Number vào kho | Gọi `POST /api/v1/admin/inventory/import` với mã SN đã tồn tại | Trả về `HTTP 409 DUPLICATE_SERIAL_NUMBER`, rollback toàn bộ lô nhập. | PASS |
| **TC-ORD-01** | Chặn xuất kho giao hàng khi chưa gán Serial Number | Đơn ở `PACKING` nhưng chưa gán SN, gọi `POST /admin/orders/:id/ship` | Trả về `HTTP 400 MISSING_SERIAL_ASSIGNMENT`, giữ nguyên trạng thái `PACKING`. | PASS |
| **TC-PAY-01** | Chặn giả mạo chữ ký Webhook VNPay / PayOS | Gửi callback tới `/api/v1/webhooks/vnpay` với `vnp_SecureHash` sai | Trả về `HTTP 400 INVALID_WEBHOOK_SIGNATURE`, đơn hàng vẫn giữ `UNPAID`. | PASS |
| **TC-PAY-02** | Tự động cập nhật `PAID` khi chữ ký HMAC hợp lệ | Gửi callback có chữ ký HMAC-SHA512 / HMAC-SHA256 hợp lệ | `PaymentTransaction.signatureVerified = true`, `Order.paymentStatus = PAID`. | PASS |
| **TC-WAR-01** | Tự động kích hoạt E-Warranty khi đơn `COMPLETED` | Gán SN → Giao hàng (`SHIPPING`) → Hoàn tất (`COMPLETED`) → Tra cứu SN | Mỗi SN trong đơn tự động có 1 bản ghi `WarrantyRecord (ACTIVE)`, tra cứu được cả qua SN lẫn Mã đơn. | PASS |
| **TC-RBAC-01** | Chặn Khách hàng truy cập API Kho & Quản trị | Dùng JWT của `CUSTOMER` gọi `POST /api/v1/admin/inventory/import` | Trả về `HTTP 403 FORBIDDEN_RBAC`. | PASS |
