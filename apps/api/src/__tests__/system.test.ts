import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { AddressInfo } from "node:net";
import { createApp } from "../app";
import { prisma } from "../prisma";
import { computeVnpaySecureHash } from "../services/payment.service";

let server: http.Server;
let baseUrl = "";

async function reqJson(
  path: string,
  options: {
    method?: string;
    token?: string;
    body?: unknown;
  } = {}
) {
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method || "GET",
    headers: {
      "Content-Type": "application/json",
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const json = await res.json();
  return { status: res.status, json };
}

before(async () => {
  const app = createApp();
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await prisma.$disconnect();
});

test("1. Smart PC Builder Constraint Engine: Detects all 5 core hardware incompatibility rule groups", async () => {
  // TC-BLD-01 & TC-BLD-02 & TC-BLD-03 & TC-BLD-08: AM5 CPU on LGA1700 DDR4 2-slot Mainboard + DDR5 RAM + 4-stick RAM + 2 M.2 SSDs
  const conflict1 = await reqJson("/pc-builder/evaluate", {
    method: "POST",
    body: {
      items: [
        { sku: "CPU-AMD-7600-BOX", quantity: 1 },
        { sku: "MB-ASUS-H610MK-D4", quantity: 1 },
        { sku: "RAM-KST-D5-32G-6000-BLK", quantity: 2 },
        { sku: "SSD-SAM-990EVO-1TB", quantity: 2 },
      ],
    },
  });

  assert.equal(conflict1.status, 200);
  assert.equal(conflict1.json.data.report.isCompatible, false);
  const codes1: string[] = conflict1.json.data.report.errors.map(
    (e: { code: string }) => e.code
  );
  assert.ok(codes1.includes("CPU_MAINBOARD_SOCKET_MISMATCH"));
  assert.ok(codes1.includes("RAM_MAINBOARD_DDR_MISMATCH"));
  assert.ok(codes1.includes("RAM_SLOTS_EXCEEDED"));
  assert.ok(codes1.includes("M2_SLOTS_EXCEEDED"));

  // TC-BLD-04, TC-BLD-05, TC-BLD-06, TC-BLD-07: ATX Mainboard + 358mm RTX 4080S + 164mm Cooler + 550W PSU in mATX Case (320mm GPU, 160mm Cooler)
  const conflict2 = await reqJson("/pc-builder/evaluate", {
    method: "POST",
    body: {
      items: [
        { sku: "CPU-INT-14600K-BOX", quantity: 1 },
        { sku: "MB-GIGA-Z790-ATX-D5", quantity: 1 },
        { sku: "RAM-KST-D5-32G-6000-BLK", quantity: 1 },
        { sku: "VGA-ASUS-ROG-RTX4080S", quantity: 1 },
        { sku: "COOL-DC-ASSASSIN4", quantity: 1 },
        { sku: "PSU-COR-CX550-550W", quantity: 1 },
        { sku: "CASE-XIG-GX2-MATX", quantity: 1 },
      ],
    },
  });

  assert.equal(conflict2.json.data.report.isCompatible, false);
  const codes2: string[] = conflict2.json.data.report.errors.map(
    (e: { code: string }) => e.code
  );
  assert.ok(codes2.includes("CASE_MAINBOARD_FORM_FACTOR_MISMATCH"));
  assert.ok(codes2.includes("CASE_GPU_LENGTH_EXCEEDED"));
  assert.ok(codes2.includes("CASE_COOLER_HEIGHT_EXCEEDED"));
  assert.ok(codes2.includes("PSU_WATTAGE_INSUFFICIENT"));

  // TC-BLD-10: Valid balanced ~20M VND build passes 100%
  const validBuild = await reqJson("/pc-builder/evaluate", {
    method: "POST",
    body: {
      items: [
        { sku: "CPU-INT-12400F-BOX", quantity: 1 },
        { sku: "MB-MSI-B760MA-D4", quantity: 1 },
        { sku: "RAM-COR-D4-16G-3200-BLK", quantity: 1 },
        { sku: "VGA-ASUS-RTX4060-O8G-BLK", quantity: 1 },
        { sku: "SSD-SAM-990EVO-1TB", quantity: 1 },
        { sku: "PSU-COR-CX650-650W", quantity: 1 },
        { sku: "CASE-XIG-GX2-MATX", quantity: 1 },
        { sku: "COOL-TR-AK120SE", quantity: 1 },
      ],
    },
  });

  assert.equal(validBuild.json.data.report.isCompatible, true);
  assert.equal(validBuild.json.data.report.errors.length, 0);
  assert.equal(validBuild.json.data.report.isCompleteBuild, true);
});

test("2. AI Advisor: Recommends 100% compatible in-stock builds within budget and rejects out-of-stock SKUs", async () => {
  const res20m = await reqJson("/ai/advise", {
    method: "POST",
    body: {
      message: "Build PC chơi game + làm đồ họa tầm 20 triệu",
    },
  });

  assert.equal(res20m.status, 200);
  const build20m = res20m.json.data.recommendedBuild;
  assert.equal(build20m.compatibilityReport.isCompatible, true);
  assert.ok(build20m.compatibilityReport.metrics.totalPriceVnd <= 20_000_000);
  for (const part of build20m.parts) {
    assert.ok(part.inStock > 0, `SKU ${part.sku} must have IN_STOCK Serial Numbers`);
    assert.notEqual(part.sku, "VGA-ASUS-RTX4060TI-OOS");
  }

  // Impossible ultra-low budget test (4 million VND)
  const res4m = await reqJson("/ai/advise", {
    method: "POST",
    body: {
      message: "Build PC chơi game tầm 4 triệu",
    },
  });
  assert.equal(res4m.status, 200);
  assert.ok(
    String(res4m.json.data.replyMarkdown).includes("Lưu ý ngân sách"),
    "Must explicitly warn when requested budget is lower than minimum feasible inventory build"
  );
  assert.equal(
    res4m.json.data.recommendedBuild.compatibilityReport.isCompatible,
    true
  );
});

test("3. JWT Auth, RBAC Enforcement, Duplicate SN Prevention, VNPay Webhook Verification, and Order -> SN -> E-Warranty Lifecycle", async () => {
  // Login across roles
  const custLogin = await reqJson("/auth/login", {
    method: "POST",
    body: { email: "khachhang@pcforge.vn", password: "Password@123" },
  });
  const whLogin = await reqJson("/auth/login", {
    method: "POST",
    body: { email: "warehouse@pcforge.vn", password: "Password@123" },
  });
  const salesLogin = await reqJson("/auth/login", {
    method: "POST",
    body: { email: "support@pcforge.vn", password: "Password@123" },
  });

  assert.equal(custLogin.status, 200);
  const custToken = custLogin.json.data.accessToken;
  const whToken = whLogin.json.data.accessToken;
  const salesToken = salesLogin.json.data.accessToken;

  // Refresh token rotation test
  const refreshRes = await reqJson("/auth/refresh", {
    method: "POST",
    body: { refreshToken: custLogin.json.data.refreshToken },
  });
  assert.equal(refreshRes.status, 200);
  assert.ok(refreshRes.json.data.accessToken);

  // TC-RBAC-01: Customer forbidden from accessing Warehouse inventory import
  const forbiddenRes = await reqJson("/admin/inventory/import", {
    method: "POST",
    token: custToken,
    body: {
      variantId: "dummy",
      batchCode: "PO-HACK",
      costPrice: 1000,
      serialNumbers: ["SN-HACK-1"],
    },
  });
  assert.equal(forbiddenRes.status, 403);
  assert.equal(forbiddenRes.json.error.code, "FORBIDDEN_RBAC");

  // TC-INV-01: Duplicate Serial Number import rejected with 409
  const prodList = await reqJson("/catalog/products?category=RAM");
  const ramVariant = prodList.json.data[0].variants[0];
  const dupImport = await reqJson("/admin/inventory/import", {
    method: "POST",
    token: whToken,
    body: {
      variantId: ramVariant.id,
      batchCode: "PO-TEST-DUP",
      costPrice: 800000,
      serialNumbers: ["SN-VGAR4060B-0001"], // Already exists in seeded DB
    },
  });
  assert.equal(dupImport.status, 409);
  assert.equal(dupImport.json.error.code, "DUPLICATE_SERIAL_NUMBER");

  // Full Order -> VNPay Signed Webhook -> Packing SN Assignment -> Ship -> Complete -> E-Warranty Lookup -> Ticket!
  await reqJson("/cart", { method: "DELETE", token: custToken });
  const addCart = await reqJson("/cart/items", {
    method: "POST",
    token: custToken,
    body: { variantId: ramVariant.id, quantity: 1, mode: "SET" },
  });
  assert.equal(addCart.status, 200);

  const checkout = await reqJson("/orders/checkout", {
    method: "POST",
    token: custToken,
    body: {
      recipientName: "Nguyễn Kiểm Thử IS",
      recipientPhone: "0912345678",
      shippingAddress: "ĐH Công Nghệ Thông Tin, TP.HCM",
      paymentMethod: "VNPAY",
    },
  });
  assert.equal(checkout.status, 201);
  const createdOrder = checkout.json.data.order;
  const txnRef = checkout.json.data.paymentIntent.transactionRef;

  // TC-PAY-01: Tampered VNPay Webhook signature must fail with 400
  const tamperedWebhook = await reqJson(
    `/webhooks/vnpay?vnp_TxnRef=${encodeURIComponent(txnRef)}&vnp_ResponseCode=00&vnp_SecureHash=deadbeef1234`
  );
  assert.equal(tamperedWebhook.status, 400);
  assert.equal(tamperedWebhook.json.error.code, "INVALID_WEBHOOK_SIGNATURE");

  // TC-PAY-02: Valid HMAC-SHA512 signed VNPay Webhook transitions order to PAID
  const validParams: Record<string, string> = {
    vnp_Amount: String(createdOrder.totalAmount * 100),
    vnp_BankCode: "NCB",
    vnp_ResponseCode: "00",
    vnp_TmnCode: "PCFORGE1",
    vnp_TransactionNo: "99887766",
    vnp_TxnRef: txnRef,
  };
  validParams.vnp_SecureHash = computeVnpaySecureHash(validParams);
  const qs = new URLSearchParams(validParams).toString();
  const okWebhook = await reqJson(`/webhooks/vnpay?${qs}`);
  assert.equal(okWebhook.status, 200);
  assert.equal(okWebhook.json.data.paymentStatus, "PAID");

  // Sales approves order -> PACKING
  const approved = await reqJson(`/admin/orders/${createdOrder.id}/approve`, {
    method: "POST",
    token: salesToken,
  });
  assert.equal(approved.json.data.status, "PACKING");

  // TC-ORD-01: Attempting to ship BEFORE assigning Serial Number must fail!
  const prematureShip = await reqJson(`/admin/orders/${createdOrder.id}/ship`, {
    method: "POST",
    token: whToken,
  });
  assert.equal(prematureShip.status, 400);
  assert.equal(prematureShip.json.error.code, "MISSING_SERIAL_ASSIGNMENT");

  // Warehouse assigns physical Serial Number (FIFO)
  const assigned = await reqJson(
    `/admin/orders/${createdOrder.id}/assign-serials`,
    {
      method: "POST",
      token: whToken,
      body: { autoFifo: true },
    }
  );
  assert.equal(assigned.status, 200);
  const assignedSn =
    assigned.json.data.items[0].assignedSerials[0].serialNumber;
  assert.ok(assignedSn);

  // Ship order (SN -> SOLD)
  const shipped = await reqJson(`/admin/orders/${createdOrder.id}/ship`, {
    method: "POST",
    token: whToken,
  });
  assert.equal(shipped.json.data.status, "SHIPPING");

  // TC-WAR-01: Complete delivery -> Automatically activates E-Warranty for assignedSn!
  const completed = await reqJson(`/admin/orders/${createdOrder.id}/complete`, {
    method: "POST",
    token: salesToken,
  });
  assert.equal(completed.json.data.status, "COMPLETED");
  assert.equal(completed.json.data.warranties.length, 1);

  // Public E-Warranty lookup by Serial Number
  const warrantyLookup = await reqJson(
    `/warranty/lookup?q=${encodeURIComponent(assignedSn)}`
  );
  assert.equal(warrantyLookup.status, 200);
  assert.equal(warrantyLookup.json.data.totalFound, 1);
  assert.equal(
    warrantyLookup.json.data.records[0].effectiveStatus,
    "ACTIVE"
  );

  // Create & close Support Ticket attached to assigned Serial Number
  const createdTicket = await reqJson("/tickets", {
    method: "POST",
    token: custToken,
    body: {
      category: "TECHNICAL",
      subject: "Kiểm tra XMP cho thanh RAM mới mua",
      message: "Nhờ kỹ thuật xác nhận profile XMP cho Serial Number này.",
      orderCode: createdOrder.orderCode,
      serialNumber: assignedSn,
    },
  });
  assert.equal(createdTicket.status, 201);
  assert.equal(createdTicket.json.data.status, "NEW");

  // Staff replies -> auto transitions NEW -> IN_PROGRESS
  const staffReply = await reqJson(
    `/tickets/${createdTicket.json.data.id}/messages`,
    {
      method: "POST",
      token: salesToken,
      body: { message: "Đã kiểm tra mã SN hợp lệ, anh bật XMP Profile 1 nhé!" },
    }
  );
  assert.equal(staffReply.json.data.status, "IN_PROGRESS");

  // Staff closes ticket -> CLOSED
  const closedTicket = await reqJson(
    `/admin/tickets/${createdTicket.json.data.id}/status`,
    {
      method: "PATCH",
      token: salesToken,
      body: { status: "CLOSED" },
    }
  );
  assert.equal(closedTicket.json.data.status, "CLOSED");
});
