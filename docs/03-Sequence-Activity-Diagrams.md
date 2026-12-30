# Sơ đồ Sequence & Activity cho Các Luồng Nghiệp vụ Phức tạp — Đề tài số 40

---

## 1. Luồng Thanh toán Trực tuyến VNPay / PayOS & Xác thực Signed Webhook

```mermaid
sequenceDiagram
  actor Customer as Khách hàng
  participant Web as Next.js Web Client
  participant API as Order & Payment API
  participant DB as PostgreSQL 16
  participant GW as Cổng Thanh toán (VNPay / PayOS)

  Customer->>Web: Nhấn "Đặt hàng & Thanh toán Online"
  Web->>API: POST /api/v1/orders/checkout (paymentMethod=VNPAY/PAYOS)
  API->>DB: Kiểm tra tồn kho Serial Number (IN_STOCK >= quantity)
  API->>DB: Tạo Order (PENDING_APPROVAL, UNPAID) + OrderItems + Xóa Cart
  API->>DB: Tạo PaymentTransaction (PENDING, transactionRef)
  API->>API: Ký tham số giao dịch & tạo payUrl
  API-->>Web: Trả về { orderCode, payUrl }
  Web->>GW: Chuyển hướng khách sang trang cổng thanh toán

  Customer->>GW: Quét QR / Xác nhận thanh toán ngân hàng
  GW->>API: Gọi Webhook /api/v1/webhooks/vnpay (hoặc /payos) kèm chữ ký HMAC
  API->>API: Tính lại HMAC-SHA512 (VNPay) / HMAC-SHA256 (PayOS) đối chiếu chữ ký
  alt Chữ ký không khớp (Giả mạo payload)
    API-->>GW: HTTP 400 INVALID_WEBHOOK_SIGNATURE (Từ chối cập nhật)
  else Chữ ký hợp lệ & mã giao dịch thành công (code == "00")
    API->>DB: Transaction: PaymentTransaction(SUCCESS, signatureVerified=true) + Order(paymentStatus=PAID)
    API-->>GW: HTTP 200 RspCode="00" Confirm Success
  end
  GW-->>Web: Chuyển hướng về /orders (Hiển thị trạng thái ĐÃ THANH TOÁN)
```

---

## 2. Luồng Xuất kho Gán Serial Number Vật lý & Tự động Kích hoạt E-Warranty

```mermaid
sequenceDiagram
  actor Sales as NV CSKH / Bán hàng
  actor Warehouse as NV Kho / Kỹ thuật
  participant API as Admin Order & Inventory API
  participant DB as PostgreSQL 16
  actor Customer as Khách hàng

  Sales->>API: POST /api/v1/admin/orders/:id/approve
  API->>DB: Cập nhật Order.status = PACKING

  Warehouse->>API: POST /api/v1/admin/orders/:id/assign-serials (Danh sách SN quét mã vạch hoặc Auto-FIFO)
  API->>DB: Kiểm tra từng SN thuộc đúng variantId & status == IN_STOCK
  API->>DB: Transaction: InventoryItem(RESERVED, soldOrderItemId) + StockMovement(RESERVE)
  API-->>Warehouse: Xác nhận đã gán đủ SN cho từng dòng OrderItem

  Warehouse->>API: POST /api/v1/admin/orders/:id/ship
  API->>API: Kiểm tra bất biến: Mọi OrderItem đều có assignedSerials.length == quantity
  API->>DB: Transaction: InventoryItem(SOLD) + StockMovement(OUTBOUND_SALE) + Order(SHIPPING)

  Sales->>API: POST /api/v1/admin/orders/:id/complete (Giao hàng thành công)
  API->>DB: Transaction: Order(COMPLETED, completedAt=now)
  loop Cho từng Serial Number đã xuất trong đơn hàng
    API->>DB: Tạo WarrantyRecord (activatedAt=now, expiresAt=now+warrantyMonths, status=ACTIVE)
  end
  API-->>Sales: Hoàn tất đơn & Kích hoạt E-Warranty thành công

  Customer->>API: GET /api/v1/warranty/lookup?q=SN-... (hoặc Mã đơn)
  API->>DB: Truy vấn WarrantyRecord theo Serial Number / OrderCode
  API-->>Customer: Hiển thị Phiếu Bảo hành Điện tử & Số ngày còn lại
```

---

## 3. Sơ đồ Hoạt động (Activity Diagram) Thuật toán Kiểm tra Ràng buộc Smart PC Builder

```mermaid
flowchart TD
  Start(["Nhận danh sách linh kiện người dùng chọn"]) --> CheckStock["Kiểm tra số lượng tồn kho Serial Number (IN_STOCK >= quantity)"]
  CheckStock --> CheckSocket{"CPU & Mainboard cùng Socket?"}

  CheckSocket -- "Không khớp (VD: AM5 vs LGA1700)" --> ErrSocket["Ghi lỗi ERROR: CPU_MAINBOARD_SOCKET_MISMATCH"]
  CheckSocket -- "Khớp hoặc chưa chọn đủ" --> CheckBios["Kiểm tra thế hệ CPU & ghi WARNING nếu cần cập nhật BIOS"]

  ErrSocket --> CheckRam
  CheckBios --> CheckRam{"Kiểm tra Chuẩn RAM, Số khe & Dung lượng"}

  CheckRam -- "Sai chuẩn DDR4/DDR5 hoặc vượt số khe/dung lượng" --> ErrRam["Ghi lỗi ERROR: RAM_MAINBOARD_DDR_MISMATCH / RAM_SLOTS_EXCEEDED"]
  CheckRam -- "Hợp lệ (Cảnh báo nếu Bus RAM > Max Bus Main)" --> CheckStorage{"Kiểm tra số ổ M.2 NVMe & SATA"}

  ErrRam --> CheckStorage
  CheckStorage -- "Vượt số khe M.2 hoặc cổng SATA trên Main" --> ErrStorage["Ghi lỗi ERROR: M2_SLOTS_EXCEEDED / SATA_PORTS_EXCEEDED"]
  CheckStorage -- "Đủ cổng cắm" --> CheckCase{"Kiểm tra Kích thước Vật lý với Vỏ Case"}

  ErrStorage --> CheckCase
  CheckCase -- "Mainboard ATX vào Case mATX/ITX, VGA quá dài, Tản quá cao, sai chuẩn nguồn SFX/ATX" --> ErrCase["Ghi lỗi ERROR: CASE_MAINBOARD / GPU_LENGTH / COOLER_HEIGHT"]
  CheckCase -- "Lắp vừa không gian vật lý" --> CalcPower["Tính tổng TDP = CPU + VGA + Hệ thống (50W + RAM + SSD + Tản)"]

  ErrCase --> CalcPower
  CalcPower --> CheckPsu{"Nguồn PSU >= Tổng TDP * 1.10?"}
  CheckPsu -- "Nhỏ hơn ngưỡng tối thiểu" --> ErrPsu["Ghi lỗi ERROR: PSU_WATTAGE_INSUFFICIENT"]
  CheckPsu -- "Đủ tối thiểu nhưng < Khuyến nghị 1.25x hoặc thiếu cáp 12VHPWR" --> WarnPsu["Ghi cảnh báo WARNING: PSU_HEADROOM_LOW / MISSING_12VHPWR"]
  CheckPsu -- "Dự phòng >= 25% & đủ cổng" --> Finalize

  ErrPsu --> Finalize
  WarnPsu --> Finalize["Tổng hợp báo cáo: isCompatible = (errors.length == 0), tổng giá VNĐ & chỉ số kỹ thuật"]
  Finalize --> End(["Trả kết quả CompatibilityReport cho UI / AI Verifier"])
```

---

## 4. Luồng AI Tư vấn Cấu hình (Function Calling + Kiểm chứng Tương thích Ngược)

```mermaid
sequenceDiagram
  actor User as Khách hàng
  participant Web as AI Advisor UI
  participant AI_Svc as AI Service (apps/api)
  participant LLM as Gemini Helium API (@google/genai)
  participant DB as PostgreSQL Inventory
  participant Engine as Smart PC Builder Constraint Engine

  User->>Web: "Build PC chơi game + làm đồ họa tầm 20 triệu"
  Web->>AI_Svc: POST /api/v1/ai/advise
  AI_Svc->>AI_Svc: Phân tích ý định (Ngân sách: 20.000.000đ, Hồ sơ: GRAPHICS/GAMING)
  AI_Svc->>LLM: interactions.create(model="gemini-helium", tools=[query_inventory, auto_solve, verify_build])
  LLM-->>AI_Svc: step: function_call (auto_solve_optimal_pc_build / query_inventory_components)
  AI_Svc->>DB: Truy vấn chỉ các SKU có Serial Number IN_STOCK > 0
  AI_Svc->>Engine: Tổ hợp & đánh giá tương thích evaluateBuildCompatibility()
  Engine-->>AI_Svc: Cấu hình tối ưu 100% tương thích trong tầm 20 triệu
  AI_Svc->>LLM: interactions.create(previous_interaction_id, function_result)
  LLM-->>AI_Svc: Lời giải thích tư vấn chi tiết bằng tiếng Việt

  Note over AI_Svc,Engine: Chốt chặn Kiểm chứng Ngược bắt buộc (Post-LLM Guardrail)
  AI_Svc->>Engine: Chạy kiểm tra lại toàn bộ SKU đề xuất với giá & tồn kho DB thực tế
  Engine-->>AI_Svc: Xác nhận 0 lỗi phần cứng, 0 linh kiện ảo, đúng ngân sách
  AI_Svc-->>Web: Trả lời tư vấn + Nhật ký Tool Trace + Bảng linh kiện + Nút đẩy sang PC Builder / Giỏ hàng
```
