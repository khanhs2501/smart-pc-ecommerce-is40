# Thiết kế Cơ sở dữ liệu (ERD) & Kiến trúc Hệ thống — Đề tài số 40 (IS)

---

## 1. Kiến trúc Phân tầng Hệ thống (System Architecture)

Hệ thống được tổ chức theo kiến trúc **Monorepo 3 khối tách bạch**, đảm bảo tính nhất quán của thuật toán kiểm tra ràng buộc phần cứng ở cả tầng API, tầng AI Verification và giao diện Web:

```mermaid
flowchart TD
  subgraph ClientLayer["Tầng Giao diện (apps/web - Next.js 15 App Router)"]
    StoreUI["Web Storefront & Multi-SKU Selector"]
    BuilderUI["Smart PC Builder Workbench"]
    AiUI["AI Configuration Advisor Chat"]
    AfterSalesUI["E-Warranty Portal & Support Tickets"]
    StaffConsole["RBAC Operations Console (Admin / Kho / CSKH)"]
  end

  subgraph ApiLayer["Tầng Dịch vụ RESTful API (apps/api - Node.js / Express / TypeScript)"]
    AuthMW["JWT Auth & 4-Role RBAC Middleware"]
    ClientAPI["/api/v1/* (Web Client Router)"]
    AdminAPI["/api/v1/admin/* (Management Router)"]
    WebhookAPI["/api/v1/webhooks/* (VNPay HMAC-SHA512 & PayOS HMAC-SHA256)"]
    AiAPI["/api/v1/ai/advise (AI Advisor Router)"]
  end

  subgraph SharedCore["Thư viện Nghiệp vụ Dùng chung (packages/shared)"]
    ConstraintEngine["Smart PC Builder Constraint Engine (5 Nhóm Luật Phần cứng)"]
  end

  subgraph DataAndExternal["Tầng Dữ liệu & Tích hợp Ngoài"]
    PG[("PostgreSQL 16 RDBMS (15 Bảng Chuẩn hóa)")]
    Gemini["Google Gemini API (gemini-helium Function Calling)"]
    PayGate["VNPay / PayOS Payment Gateways"]
  end

  StoreUI --> ClientAPI
  BuilderUI --> ClientAPI
  AfterSalesUI --> ClientAPI
  StaffConsole --> AdminAPI
  AiUI --> AiAPI
  PayGate --> WebhookAPI

  ClientAPI --> AuthMW
  AdminAPI --> AuthMW
  ClientAPI --> ConstraintEngine
  AiAPI --> ConstraintEngine
  AiAPI <--> Gemini

  ClientAPI --> PG
  AdminAPI --> PG
  WebhookAPI --> PG
  AiAPI --> PG
```

---

## 2. Thiết kế Trọng tâm Chuyên ngành IS: Product – SKU – Serial Number – Specifications

### 2.1. Tách biệt 3 Tầng Thực thể Hàng hóa
1. **`Product` (Dòng sản phẩm chung):** Lưu thông tin chung của dòng linh kiện (ví dụ: *Kingston FURY Beast RGB DDR5*, thương hiệu *Kingston*, thuộc danh mục *RAM*).
2. **`ProductVariant` (Đơn vị lưu kho – SKU):** Lưu từng biến thể thương mại cụ thể có giá bán và thời hạn bảo hành riêng (ví dụ: `RAM-KST-D5-16G-5600-BLK`, `RAM-KST-D5-32G-6000-BLK`, `RAM-KST-D5-32G-6000-WHT`).
3. **`InventoryItem` (Đơn vị vật lý – Serial Number):** Nếu biến thể `RAM-KST-D5-32G-6000-BLK` tồn kho 10 bộ kit, bảng `InventoryItem` quản lý **10 dòng bản ghi độc lập** với `serialNumber` duy nhất (`SN-RAMD532B-0001` .. `SN-RAMD532B-0010`), trạng thái vòng đời (`IN_STOCK` → `RESERVED` → `SOLD` → `WARRANTY_RMA`) và liên kết `soldOrderItemId` tới đúng dòng chi tiết hóa đơn đã xuất bán.

### 2.2. Thiết kế Lai (Hybrid) cho Thông số Kỹ thuật Linh kiện
Để vừa đạt chuẩn **chuẩn hóa CSDL quan hệ (3NF/EAV)** phục vụ lọc thuộc tính & truy vấn báo cáo IS, vừa đạt **tốc độ tính toán O(1)** khi chạy thuật toán kiểm tra tương thích nhiều tổ hợp cấu hình:
- Bảng chuẩn hóa **`VariantSpecification`** lưu từng dòng thuộc tính `(variantId, specKey, specLabel, specValue, numericValue, unit)` có đánh chỉ mục ghép `@@index([specKey, specValue])`.
- Cột **`ProductVariant.specsJson` (PostgreSQL `JSONB`)** lưu cấu trúc JSON cố định theo từng `ComponentCategory` (`CpuSpecs`, `MainboardSpecs`, `RamSpecs`, `GpuSpecs`, `PsuSpecs`, `CaseSpecs`, `StorageSpecs`, `CoolerSpecs`), được đồng bộ tự động mỗi khi tạo/sửa SKU thông qua hàm `extractNormalizedSpecRows()`.

---

## 3. Sơ đồ Thực thể Kết hợp Mức Vật lý (Physical ERD)

```mermaid
erDiagram
  USER ||--o{ REFRESH_TOKEN : "owns"
  USER ||--o| CART : "has"
  USER ||--o{ ORDER : "places"
  USER ||--o{ WARRANTY_RECORD : "beneficiary"
  USER ||--o{ SUPPORT_TICKET : "submits"

  CATEGORY ||--o{ PRODUCT : "classifies"
  PRODUCT ||--o{ PRODUCT_VARIANT : "has_sku_variants"
  PRODUCT_VARIANT ||--o{ VARIANT_SPECIFICATION : "normalized_specs"
  PRODUCT_VARIANT ||--o{ INVENTORY_ITEM : "physical_serials"
  INVENTORY_ITEM ||--o{ STOCK_MOVEMENT : "audit_trail"

  CART ||--o{ CART_ITEM : "contains"
  PRODUCT_VARIANT ||--o{ CART_ITEM : "referenced_by"

  ORDER ||--o{ ORDER_ITEM : "line_items"
  PRODUCT_VARIANT ||--o{ ORDER_ITEM : "snapshot_of"
  ORDER_ITEM ||--o{ INVENTORY_ITEM : "assigned_serials"
  ORDER ||--o{ PAYMENT_TRANSACTION : "paid_via"

  INVENTORY_ITEM ||--o| WARRANTY_RECORD : "activates_ewarranty"
  ORDER ||--o{ WARRANTY_RECORD : "origin_order"

  ORDER ||--o{ SUPPORT_TICKET : "related_order"
  WARRANTY_RECORD ||--o{ SUPPORT_TICKET : "rma_claim_for"
  SUPPORT_TICKET ||--o{ TICKET_MESSAGE : "conversation"

  USER {
    string id PK
    string email UK
    string passwordHash
    string fullName
    enum role "CUSTOMER | WAREHOUSE_TECH | SUPPORT_SALES | ADMIN"
    boolean isActive
  }

  CATEGORY {
    string id PK
    enum code UK "CPU | MAINBOARD | RAM | GPU | PSU | CASE | STORAGE | COOLER"
    string name
    string slug UK
  }

  PRODUCT {
    string id PK
    string categoryId FK
    string name
    string slug UK
    string brand
  }

  PRODUCT_VARIANT {
    string id PK
    string productId FK
    string sku UK
    string variantName
    int price
    int warrantyMonths
    jsonb specsJson
  }

  VARIANT_SPECIFICATION {
    string id PK
    string variantId FK
    string specKey
    string specLabel
    string specValue
    float numericValue
    string unit
  }

  INVENTORY_ITEM {
    string id PK
    string variantId FK
    string serialNumber UK
    string batchCode
    int costPrice
    enum status "IN_STOCK | RESERVED | SOLD | WARRANTY_RMA | DEFECTIVE"
    string soldOrderItemId FK
  }

  ORDER {
    string id PK
    string orderCode UK
    string userId FK
    int totalAmount
    enum paymentMethod "COD | VNPAY | PAYOS"
    enum paymentStatus "UNPAID | PAID | FAILED | REFUNDED"
    enum status "PENDING_APPROVAL | PACKING | SHIPPING | COMPLETED | CANCELLED"
  }

  ORDER_ITEM {
    string id PK
    string orderId FK
    string variantId FK
    string skuSnapshot
    int unitPrice
    int quantity
    int warrantyMonthsSnapshot
  }

  PAYMENT_TRANSACTION {
    string id PK
    string orderId FK
    enum provider
    string transactionRef UK
    boolean signatureVerified
    datetime paidAt
  }

  WARRANTY_RECORD {
    string id PK
    string warrantyCode UK
    string inventoryItemId FK_UK
    string orderId FK
    string customerId FK
    string serialNumberSnapshot
    datetime activatedAt
    datetime expiresAt
    enum status "ACTIVE | EXPIRED | UNDER_RMA | VOIDED"
  }

  SUPPORT_TICKET {
    string id PK
    string ticketCode UK
    string customerId FK
    string assignedStaffId FK
    string orderId FK
    string warrantyRecordId FK
    string serialNumber
    enum status "NEW | IN_PROGRESS | CLOSED"
  }
```

---

## 4. Danh mục Phân tách RESTful API (`/api/v1`)

| Phân vùng API | Prefix | Mục đích & Bảo mật |
| :--- | :--- | :--- |
| **Web Client API** | `/api/v1/auth`, `/api/v1/catalog`, `/api/v1/pc-builder`, `/api/v1/cart`, `/api/v1/orders`, `/api/v1/warranty`, `/api/v1/tickets` | Phục vụ khách hàng mua sắm, tự lắp PC, tra cứu bảo hành công khai và gửi Ticket. |
| **Admin & Staff API** | `/api/v1/admin/*` | Bảo vệ bởi `authenticate` + `authorize(Role)` cho Kho/Kỹ thuật, CSKH/Sales và Admin. |
| **Payment Webhook API** | `/api/v1/webhooks/vnpay`, `/api/v1/webhooks/payos` | Xác thực chữ ký mật mã HMAC-SHA512 / HMAC-SHA256 từ cổng thanh toán để tự động gạch nợ đơn hàng. |
| **AI Advisor Service** | `/api/v1/ai/advise` | Điều phối Gemini Function Calling truy vấn kho PostgreSQL và chạy kiểm chứng ngược qua Smart PC Builder. |
