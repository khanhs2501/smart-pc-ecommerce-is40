"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  Barcode,
  CheckCircle2,
  LifeBuoy,
  PackageCheck,
  PlusCircle,
  ShieldAlert,
  ShieldCheck,
  Truck,
  Users,
} from "lucide-react";
import {
  ORDER_STATUS_VI,
  ROLE_LABELS_VI,
  TICKET_STATUS_VI,
  apiFetch,
  formatDateTimeVi,
  formatVnd,
} from "../../lib/api";
import { useApp } from "../../context/AppContext";

type WorkspaceTab =
  | "ANALYTICS"
  | "ORDERS"
  | "INVENTORY"
  | "WARRANTIES"
  | "TICKETS"
  | "USERS";

interface AnalyticsData {
  kpis: {
    totalRevenueVnd: number;
    paidOrdersCount: number;
    totalCustomers: number;
    inStockSerialsCount: number;
    soldSerialsCount: number;
    activeWarrantiesCount: number;
    openTicketsCount: number;
  };
  orderStats: Record<string, number>;
  serialStats: Record<string, number>;
  revenueByCategory: Array<{
    category: string;
    categoryName: string;
    revenue: number;
    unitsSold: number;
  }>;
  lowStockSkus: Array<{
    id: string;
    sku: string;
    fullName: string;
    inStock: number;
    price: number;
  }>;
}

interface StaffOrder {
  id: string;
  orderCode: string;
  recipientName: string;
  recipientPhone: string;
  shippingAddress: string;
  totalAmount: number;
  paymentMethod: string;
  paymentStatus: string;
  status: string;
  createdAt: string;
  items: Array<{
    id: string;
    variantId: string;
    skuSnapshot: string;
    productNameSnapshot: string;
    quantity: number;
    unitPrice: number;
    assignedSerials: Array<{
      id: string;
      serialNumber: string;
      status: string;
    }>;
  }>;
  warranties: Array<{ id: string; warrantyCode: string }>;
}

interface VariantOption {
  id: string;
  sku: string;
  fullName: string;
  category: string;
  price: number;
  inStock: number;
}

interface SerialRow {
  id: string;
  serialNumber: string;
  batchCode: string;
  costPrice: number;
  status: string;
  importedAt: string;
  variant: {
    sku: string;
    variantName: string;
    product: { name: string; category: { code: string } };
  };
  soldOrderItem?: {
    order: { orderCode: string; status: string };
  } | null;
  warrantyRecord?: { warrantyCode: string; status: string } | null;
}

export default function StaffAdminWorkspacePage() {
  const { user, showToast } = useApp();

  const [tab, setTab] = useState<WorkspaceTab>("ANALYTICS");
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [orders, setOrders] = useState<StaffOrder[]>([]);
  const [variants, setVariants] = useState<VariantOption[]>([]);
  const [serials, setSerials] = useState<SerialRow[]>([]);
  const [serialSearch, setSerialSearch] = useState("");
  const [serialStatusFilter, setSerialStatusFilter] = useState("");
  const [warranties, setWarranties] = useState<Array<Record<string, unknown>>>([]);
  const [tickets, setTickets] = useState<Array<Record<string, unknown>>>([]);
  const [usersList, setUsersList] = useState<Array<Record<string, unknown>>>([]);

  // Inbound SN Import State
  const [importVariantId, setImportVariantId] = useState("");
  const [importBatchCode, setImportBatchCode] = useState("PO-202612-NEW");
  const [importCostPrice, setImportCostPrice] = useState(2500000);
  const [importSerialsText, setImportSerialsText] = useState("");

  // New Product + SKU Form State
  const [newProdCat, setNewProdCat] = useState("RAM");
  const [newProdName, setNewProdName] = useState("");
  const [newProdBrand, setNewProdBrand] = useState("Corsair");
  const [newProdSku, setNewProdSku] = useState("");
  const [newProdVariantName, setNewProdVariantName] = useState("");
  const [newProdPrice, setNewProdPrice] = useState(1990000);

  // Manual SN Picker Modal for Order Packing
  const [packingOrder, setPackingOrder] = useState<StaffOrder | null>(null);
  const [availableSnByVariant, setAvailableSnByVariant] = useState<
    Record<string, Array<{ id: string; serialNumber: string }>>
  >({});
  const [manualPickedSn, setManualPickedSn] = useState<
    Record<string, string[]>
  >({});

  // Ticket Staff Reply
  const [staffReplyByTicket, setStaffReplyByTicket] = useState<
    Record<string, string>
  >({});

  const isStaff =
    user &&
    ["ADMIN", "WAREHOUSE_TECH", "SUPPORT_SALES"].includes(user.role);
  const canWarehouse =
    user && ["ADMIN", "WAREHOUSE_TECH"].includes(user.role);
  const canSales = user && ["ADMIN", "SUPPORT_SALES"].includes(user.role);
  const isAdmin = user?.role === "ADMIN";

  const loadTabData = useCallback(async () => {
    if (!isStaff) return;
    try {
      if (tab === "ANALYTICS") {
        const data = await apiFetch<AnalyticsData>("/admin/analytics");
        setAnalytics(data);
      } else if (tab === "ORDERS") {
        const data = await apiFetch<StaffOrder[]>("/admin/orders");
        setOrders(data);
      } else if (tab === "INVENTORY") {
        if (!canWarehouse) return;
        const [vList, sList] = await Promise.all([
          apiFetch<VariantOption[]>("/admin/catalog/variants"),
          apiFetch<SerialRow[]>(
            `/admin/inventory/serials?search=${encodeURIComponent(serialSearch)}&status=${encodeURIComponent(serialStatusFilter)}`
          ),
        ]);
        setVariants(vList);
        setSerials(sList);
        if (!importVariantId && vList[0]) {
          setImportVariantId(vList[0].id);
          setImportCostPrice(Math.round(vList[0].price * 0.85));
        }
      } else if (tab === "WARRANTIES") {
        const list = await apiFetch<Array<Record<string, unknown>>>(
          "/admin/warranties"
        );
        setWarranties(list);
      } else if (tab === "TICKETS") {
        const list = await apiFetch<Array<Record<string, unknown>>>(
          "/admin/tickets"
        );
        setTickets(list);
      } else if (tab === "USERS" && isAdmin) {
        const list = await apiFetch<Array<Record<string, unknown>>>(
          "/admin/users"
        );
        setUsersList(list);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Lỗi tải dữ liệu quản trị");
    }
  }, [
    isStaff,
    tab,
    canWarehouse,
    isAdmin,
    serialSearch,
    serialStatusFilter,
    importVariantId,
    showToast,
  ]);

  useEffect(() => {
    loadTabData();
  }, [loadTabData]);

  if (!user || !isStaff) {
    return (
      <div className="container">
        <div
          className="surface-card"
          style={{ padding: 42, textAlign: "center" }}
        >
          <ShieldAlert size={40} style={{ marginBottom: 10, color: "var(--status-err)" }} />
          <h1 style={{ fontSize: 21, fontWeight: 700, marginBottom: 8 }}>
            Khu vực Nội bộ — Phân quyền RBAC (403 Forbidden cho Khách hàng)
          </h1>
          <p style={{ color: "var(--ink-secondary)", marginBottom: 18 }}>
            Trang này chỉ dành cho vai trò{" "}
            <strong>Kho/Kỹ thuật (WAREHOUSE_TECH)</strong>,{" "}
            <strong>CSKH/Bán hàng (SUPPORT_SALES)</strong> hoặc{" "}
            <strong>Admin</strong>. Hãy bấm một trong 3 nút vai trò nhân viên ở
            thanh công cụ đen trên cùng để chuyển quyền ngay lập tức!
          </p>
          <Link href="/" className="btn btn-outline">
            Quay về Cửa hàng
          </Link>
        </div>
      </div>
    );
  }

  // Open manual Serial Number picker modal for an order
  const openManualSnModal = async (order: StaffOrder) => {
    setPackingOrder(order);
    const availMap: Record<string, Array<{ id: string; serialNumber: string }>> =
      {};
    const initialPicked: Record<string, string[]> = {};

    for (const item of order.items) {
      try {
        const avail = await apiFetch<
          Array<{ id: string; serialNumber: string }>
        >(`/admin/inventory/variants/${item.variantId}/available-serials`);
        availMap[item.variantId] = avail;
        initialPicked[item.id] =
          item.assignedSerials.length > 0
            ? item.assignedSerials.map((s) => s.serialNumber)
            : avail.slice(0, item.quantity).map((s) => s.serialNumber);
      } catch {
        availMap[item.variantId] = [];
        initialPicked[item.id] = [];
      }
    }
    setAvailableSnByVariant(availMap);
    setManualPickedSn(initialPicked);
  };

  const handleAutoGenerateSerialsSample = () => {
    const selectedV = variants.find((v) => v.id === importVariantId);
    const prefix = selectedV
      ? `SN-${selectedV.sku.replace(/[^A-Z0-9]/g, "").slice(-8)}`
      : "SN-BATCH";
    const stamp = String(Date.now()).slice(-4);
    setImportSerialsText(
      [1, 2, 3]
        .map((n) => `${prefix}-${stamp}${n}`)
        .join("\n")
    );
  };

  const handleImportSerialBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    const list = importSerialsText
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    try {
      const res = await apiFetch<{ importedCount: number; variantSku: string }>(
        "/admin/inventory/import",
        {
          method: "POST",
          body: JSON.stringify({
            variantId: importVariantId,
            batchCode: importBatchCode,
            costPrice: Number(importCostPrice),
            serialNumbers: list,
          }),
        }
      );
      showToast(
        `Đã nhập kho thành công ${res.importedCount} mã Serial Number cho SKU ${res.variantSku}!`
      );
      setImportSerialsText("");
      await loadTabData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Lỗi nhập kho SN");
    }
  };

  const handleCreateNewProductSku = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const slug = `${newProdName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")}-${Date.now().toString().slice(-4)}`;
      await apiFetch("/admin/catalog/products", {
        method: "POST",
        body: JSON.stringify({
          categoryCode: newProdCat,
          name: newProdName,
          slug,
          brand: newProdBrand,
          shortDesc: `${newProdName} (${newProdVariantName})`,
          description: `Sản phẩm chính hãng ${newProdBrand} quản lý tồn kho theo Serial Number.`,
          variant: {
            sku: newProdSku,
            variantName: newProdVariantName,
            price: Number(newProdPrice),
            warrantyMonths: 36,
            specsJson:
              newProdCat === "RAM"
                ? { ramType: "DDR5", capacityGb: 32, modules: 2, busMhz: 6000 }
                : { interface: "M2_NVME", capacityGb: 1000, readMbPs: 5000, writeMbPs: 4200 },
          },
        }),
      });
      showToast(`Đã tạo sản phẩm & biến thể SKU "${newProdSku}" thành công!`);
      setNewProdName("");
      setNewProdSku("");
      setNewProdVariantName("");
      await loadTabData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không thể tạo SKU");
    }
  };

  return (
    <div className="container">
      <div className="section-header">
        <div>
          <span className="badge badge-info">
            Phân quyền hiện tại: {ROLE_LABELS_VI[user.role]} ({user.email})
          </span>
          <h1 className="page-title" style={{ marginTop: 6 }}>
            Trung tâm Điều hành Hệ thống (Kho SN · Đơn hàng · Hậu mãi · Doanh thu)
          </h1>
        </div>
      </div>

      {/* Role-aware Tabs */}
      <div className="category-pills" style={{ marginBottom: 22 }}>
        <button
          type="button"
          onClick={() => setTab("ANALYTICS")}
          className={`cat-pill ${tab === "ANALYTICS" ? "active" : ""}`}
          id="ws-tab-analytics"
        >
          <BarChart3 size={14} style={{ verticalAlign: "middle", marginRight: 6 }} />
          Thống kê & Doanh thu
        </button>
        <button
          type="button"
          onClick={() => setTab("ORDERS")}
          className={`cat-pill ${tab === "ORDERS" ? "active" : ""}`}
          id="ws-tab-orders"
        >
          <PackageCheck size={14} style={{ verticalAlign: "middle", marginRight: 6 }} />
          Đơn hàng & Xuất kho Gán SN
        </button>
        {canWarehouse && (
          <button
            type="button"
            onClick={() => setTab("INVENTORY")}
            className={`cat-pill ${tab === "INVENTORY" ? "active" : ""}`}
            id="ws-tab-inventory"
          >
            <Barcode size={14} style={{ verticalAlign: "middle", marginRight: 6 }} />
            Kho Serial Number & SKU
          </button>
        )}
        <button
          type="button"
          onClick={() => setTab("WARRANTIES")}
          className={`cat-pill ${tab === "WARRANTIES" ? "active" : ""}`}
          id="ws-tab-warranties"
        >
          <ShieldCheck size={14} style={{ verticalAlign: "middle", marginRight: 6 }} />
          Quản lý E-Warranty
        </button>
        <button
          type="button"
          onClick={() => setTab("TICKETS")}
          className={`cat-pill ${tab === "TICKETS" ? "active" : ""}`}
          id="ws-tab-tickets"
        >
          <LifeBuoy size={14} style={{ verticalAlign: "middle", marginRight: 6 }} />
          Xử lý Ticket Hỗ trợ
        </button>
        {isAdmin && (
          <button
            type="button"
            onClick={() => setTab("USERS")}
            className={`cat-pill ${tab === "USERS" ? "active" : ""}`}
            id="ws-tab-users"
          >
            <Users size={14} style={{ verticalAlign: "middle", marginRight: 6 }} />
            Phân quyền RBAC
          </button>
        )}
      </div>

      {/* ================================================================= */}
      {/* TAB 1: ANALYTICS */}
      {/* ================================================================= */}
      {tab === "ANALYTICS" && analytics && (
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div className="pillars-bar" style={{ marginBottom: 0 }}>
            <div className="surface-card" style={{ padding: 18 }}>
              <div style={{ fontSize: 12.5, color: "var(--ink-muted)" }}>
                Tổng Doanh thu Đã Thanh toán
              </div>
              <div
                className="mono"
                style={{
                  fontSize: 23,
                  fontWeight: 700,
                  color: "var(--accent-copper)",
                  marginTop: 4,
                }}
              >
                {formatVnd(analytics.kpis.totalRevenueVnd)}
              </div>
              <div style={{ fontSize: 12, color: "var(--ink-secondary)", marginTop: 4 }}>
                {analytics.kpis.paidOrdersCount} đơn hàng đã thu tiền
              </div>
            </div>

            <div className="surface-card" style={{ padding: 18 }}>
              <div style={{ fontSize: 12.5, color: "var(--ink-muted)" }}>
                Tồn kho Vật lý (Serial Number)
              </div>
              <div className="mono" style={{ fontSize: 23, fontWeight: 700, marginTop: 4 }}>
                {analytics.kpis.inStockSerialsCount} SN
              </div>
              <div style={{ fontSize: 12, color: "var(--ink-secondary)", marginTop: 4 }}>
                Đã xuất bán: {analytics.kpis.soldSerialsCount} SN
              </div>
            </div>

            <div className="surface-card" style={{ padding: 18 }}>
              <div style={{ fontSize: 12.5, color: "var(--ink-muted)" }}>
                Bảo hành Điện tử Đang hiệu lực
              </div>
              <div
                className="mono"
                style={{
                  fontSize: 23,
                  fontWeight: 700,
                  color: "var(--status-ok)",
                  marginTop: 4,
                }}
              >
                {analytics.kpis.activeWarrantiesCount} Phiếu
              </div>
              <div style={{ fontSize: 12, color: "var(--ink-secondary)", marginTop: 4 }}>
                Tự động kích hoạt theo mã SN
              </div>
            </div>

            <div className="surface-card" style={{ padding: 18 }}>
              <div style={{ fontSize: 12.5, color: "var(--ink-muted)" }}>
                Ticket Hỗ trợ Đang mở
              </div>
              <div className="mono" style={{ fontSize: 23, fontWeight: 700, marginTop: 4 }}>
                {analytics.kpis.openTicketsCount} Ticket
              </div>
              <div style={{ fontSize: 12, color: "var(--ink-secondary)", marginTop: 4 }}>
                {analytics.kpis.totalCustomers} tài khoản khách hàng
              </div>
            </div>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1.1fr 0.9fr",
              gap: 20,
            }}
          >
            <div className="surface-card" style={{ padding: 20 }}>
              <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 14 }}>
                Cơ cấu Doanh thu theo Nhóm Linh kiện
              </h2>
              {analytics.revenueByCategory.length === 0 ? (
                <div style={{ color: "var(--ink-muted)" }}>Chưa có dữ liệu.</div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  {analytics.revenueByCategory.map((row) => {
                    const maxRev = analytics.revenueByCategory[0]?.revenue || 1;
                    const pct = Math.round((row.revenue / maxRev) * 100);
                    return (
                      <div key={row.category}>
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            fontSize: 13,
                            marginBottom: 4,
                          }}
                        >
                          <strong>
                            {row.categoryName} ({row.unitsSold} chiếc)
                          </strong>
                          <span className="mono">{formatVnd(row.revenue)}</span>
                        </div>
                        <div className="meter-track">
                          <div
                            className="meter-fill"
                            style={{
                              width: `${pct}%`,
                              background: "var(--accent-copper)",
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="surface-card" style={{ padding: 20 }}>
              <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 14 }}>
                Cảnh báo SKU Sắp hết Serial Number (≤ 3 SN)
              </h2>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Mã SKU</th>
                      <th>Tên biến thể</th>
                      <th>Tồn SN</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analytics.lowStockSkus.map((sku) => (
                      <tr key={sku.id}>
                        <td className="mono" style={{ fontSize: 12 }}>
                          {sku.sku}
                        </td>
                        <td style={{ fontSize: 12.5 }}>{sku.fullName}</td>
                        <td>
                          <span
                            className={`badge ${
                              sku.inStock === 0 ? "badge-err" : "badge-warn"
                            }`}
                          >
                            {sku.inStock} SN
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: ORDER WORKFLOW & SERIAL NUMBER PACKING ASSIGNMENT */}
      {/* ================================================================= */}
      {tab === "ORDERS" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="alert-box alert-info">
            <div>
              <strong>Quy trình Nghiệp vụ Đơn hàng IS-40:</strong>{" "}
              1. <strong>CSKH/Sales</strong> duyệt đơn (Chờ duyệt → Đang đóng
              gói) → 2. <strong>Nhân viên Kho</strong> quét/chọn gán mã{" "}
              <strong>Serial Number</strong> vật lý cho từng dòng SKU → 3.{" "}
              <strong>Xuất kho giao hàng</strong> (SN chuyển sang{" "}
              <span className="mono">SOLD</span>) → 4.{" "}
              <strong>Hoàn tất đơn</strong> (Hệ thống tự động kích hoạt{" "}
              <strong>E-Warranty</strong> cho từng Serial Number!).
            </div>
          </div>

          {orders.map((order) => {
            const st = ORDER_STATUS_VI[order.status] || {
              label: order.status,
              badge: "badge-neutral",
            };
            const allSnAssigned = order.items.every(
              (i) => i.assignedSerials.length === i.quantity
            );

            return (
              <div
                key={order.id}
                className="surface-card"
                style={{ padding: 20 }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 12,
                    paddingBottom: 12,
                    marginBottom: 12,
                    borderBottom: "1px solid var(--border-hairline)",
                  }}
                >
                  <div>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        flexWrap: "wrap",
                      }}
                    >
                      <strong className="mono" style={{ fontSize: 16.5 }}>
                        {order.orderCode}
                      </strong>
                      <span className={`badge ${st.badge}`}>{st.label}</span>
                      <span
                        className={`badge ${
                          order.paymentStatus === "PAID"
                            ? "badge-ok"
                            : "badge-warn"
                        }`}
                      >
                        {order.paymentMethod} · {order.paymentStatus}
                      </span>
                    </div>
                    <div
                      style={{
                        fontSize: 12.5,
                        color: "var(--ink-muted)",
                        marginTop: 4,
                      }}
                    >
                      Khách nhận: {order.recipientName} ({order.recipientPhone}) ·{" "}
                      {formatDateTimeVi(order.createdAt)}
                    </div>
                  </div>

                  {/* Action Buttons based on RBAC & Order State */}
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {order.status === "PENDING_APPROVAL" && canSales && (
                      <button
                        type="button"
                        className="btn btn-dark btn-sm"
                        onClick={async () => {
                          try {
                            await apiFetch(
                              `/admin/orders/${order.id}/approve`,
                              { method: "POST" }
                            );
                            showToast(
                              `Đã duyệt đơn ${order.orderCode} -> Chuyển sang Kho đóng gói`
                            );
                            await loadTabData();
                          } catch (err) {
                            showToast(
                              err instanceof Error ? err.message : "Lỗi duyệt"
                            );
                          }
                        }}
                      >
                        1. Duyệt đơn (Chuyển Kho)
                      </button>
                    )}

                    {(order.status === "PACKING" ||
                      order.status === "PENDING_APPROVAL") &&
                      canWarehouse && (
                        <>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => openManualSnModal(order)}
                          >
                            <Barcode size={14} />
                            Chọn mã SN thủ công
                          </button>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={async () => {
                              try {
                                await apiFetch(
                                  `/admin/orders/${order.id}/assign-serials`,
                                  {
                                    method: "POST",
                                    body: JSON.stringify({ autoFifo: true }),
                                  }
                                );
                                showToast(
                                  `Đã gán Serial Number tự động (FIFO) cho đơn ${order.orderCode}`
                                );
                                await loadTabData();
                              } catch (err) {
                                showToast(
                                  err instanceof Error
                                    ? err.message
                                    : "Lỗi gán SN"
                                );
                              }
                            }}
                          >
                            <Barcode size={14} />
                            2. Gán SN Tự động (FIFO)
                          </button>
                        </>
                      )}

                    {order.status === "PACKING" && (
                      <button
                        type="button"
                        disabled={!allSnAssigned}
                        className="btn btn-dark btn-sm"
                        title={
                          allSnAssigned
                            ? "Xuất kho bàn giao vận chuyển"
                            : "Cần gán đủ Serial Number trước khi xuất giao"
                        }
                        onClick={async () => {
                          try {
                            await apiFetch(`/admin/orders/${order.id}/ship`, {
                              method: "POST",
                            });
                            showToast(
                              `Đã xuất kho giao hàng đơn ${order.orderCode} (SN -> SOLD)`
                            );
                            await loadTabData();
                          } catch (err) {
                            showToast(
                              err instanceof Error
                                ? err.message
                                : "Lỗi xuất giao"
                            );
                          }
                        }}
                      >
                        <Truck size={14} />
                        3. Xuất kho Giao hàng
                      </button>
                    )}

                    {order.status === "SHIPPING" && canSales && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={async () => {
                          try {
                            await apiFetch(
                              `/admin/orders/${order.id}/complete`,
                              { method: "POST" }
                            );
                            showToast(
                              `Đơn ${order.orderCode} hoàn tất! Đã tự động kích hoạt E-Warranty cho toàn bộ Serial Number!`
                            );
                            await loadTabData();
                          } catch (err) {
                            showToast(
                              err instanceof Error
                                ? err.message
                                : "Lỗi hoàn tất"
                            );
                          }
                        }}
                      >
                        <CheckCircle2 size={14} />
                        4. Xác nhận Hoàn tất & Kích hoạt E-Warranty
                      </button>
                    )}
                  </div>
                </div>

                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Linh kiện</th>
                        <th>Mã SKU</th>
                        <th>SL</th>
                        <th>Serial Number Đã Gán</th>
                        <th style={{ textAlign: "right" }}>Giá trị</th>
                      </tr>
                    </thead>
                    <tbody>
                      {order.items.map((item) => (
                        <tr key={item.id}>
                          <td>{item.productNameSnapshot}</td>
                          <td className="mono" style={{ fontSize: 12 }}>
                            {item.skuSnapshot}
                          </td>
                          <td className="mono">{item.quantity}</td>
                          <td>
                            {item.assignedSerials.length > 0 ? (
                              <div
                                style={{
                                  display: "flex",
                                  gap: 5,
                                  flexWrap: "wrap",
                                }}
                              >
                                {item.assignedSerials.map((s) => (
                                  <span
                                    key={s.id}
                                    className="badge badge-ok mono"
                                  >
                                    {s.serialNumber} ({s.status})
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="badge badge-warn">
                                Chưa gán SN (0/{item.quantity})
                              </span>
                            )}
                          </td>
                          <td
                            className="mono"
                            style={{ textAlign: "right", fontWeight: 700 }}
                          >
                            {formatVnd(item.unitPrice * item.quantity)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: SERIAL NUMBER INVENTORY & SKU MANAGEMENT */}
      {/* ================================================================= */}
      {tab === "INVENTORY" && canWarehouse && (
        <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 20,
            }}
          >
            {/* Batch Serial Number Import */}
            <form
              onSubmit={handleImportSerialBatch}
              className="surface-card"
              style={{
                padding: 20,
                display: "flex",
                flexDirection: "column",
                gap: 12,
              }}
            >
              <h2 style={{ fontSize: 16, fontWeight: 700 }}>
                <Barcode
                  size={16}
                  style={{ verticalAlign: "middle", marginRight: 6 }}
                />
                Nhập Kho Lô Hàng theo Serial Number
              </h2>

              <div className="form-group">
                <label className="form-label">Chọn biến thể SKU *</label>
                <select
                  value={importVariantId}
                  onChange={(e) => setImportVariantId(e.target.value)}
                  className="select"
                >
                  {variants.map((v) => (
                    <option key={v.id} value={v.id}>
                      [{v.sku}] {v.fullName} (Hiện tồn: {v.inStock} SN)
                    </option>
                  ))}
                </select>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 10,
                }}
              >
                <div className="form-group">
                  <label className="form-label">Mã lô nhập (Batch PO) *</label>
                  <input
                    type="text"
                    required
                    value={importBatchCode}
                    onChange={(e) => setImportBatchCode(e.target.value)}
                    className="input mono"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Giá vốn nhập (VNĐ) *</label>
                  <input
                    type="number"
                    required
                    value={importCostPrice}
                    onChange={(e) => setImportCostPrice(Number(e.target.value))}
                    className="input mono"
                  />
                </div>
              </div>

              <div className="form-group">
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <label className="form-label">
                    Danh sách Serial Number (mỗi dòng 1 mã SN) *
                  </label>
                  <button
                    type="button"
                    onClick={handleAutoGenerateSerialsSample}
                    className="btn btn-subtle btn-sm"
                  >
                    Sinh nhanh 3 mã SN mẫu
                  </button>
                </div>
                <textarea
                  rows={3}
                  required
                  value={importSerialsText}
                  onChange={(e) => setImportSerialsText(e.target.value)}
                  placeholder={"SN-RAMD532B-9001\nSN-RAMD532B-9002"}
                  className="textarea mono"
                />
              </div>

              <button type="submit" className="btn btn-primary">
                <PlusCircle size={15} />
                Nhập kho Serial Number
              </button>
            </form>

            {/* Quick Add Product & SKU */}
            <form
              onSubmit={handleCreateNewProductSku}
              className="surface-card"
              style={{
                padding: 20,
                display: "flex",
                flexDirection: "column",
                gap: 12,
              }}
            >
              <h2 style={{ fontSize: 16, fontWeight: 700 }}>
                <PlusCircle
                  size={16}
                  style={{ verticalAlign: "middle", marginRight: 6 }}
                />
                Thêm Dòng Sản phẩm & Biến thể SKU Mới
              </h2>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 10,
                }}
              >
                <div className="form-group">
                  <label className="form-label">Danh mục</label>
                  <select
                    value={newProdCat}
                    onChange={(e) => setNewProdCat(e.target.value)}
                    className="select"
                  >
                    <option value="RAM">RAM</option>
                    <option value="STORAGE">STORAGE</option>
                    <option value="CPU">CPU</option>
                    <option value="GPU">GPU</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Thương hiệu *</label>
                  <input
                    type="text"
                    required
                    value={newProdBrand}
                    onChange={(e) => setNewProdBrand(e.target.value)}
                    className="input"
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Tên dòng sản phẩm *</label>
                <input
                  type="text"
                  required
                  value={newProdName}
                  onChange={(e) => setNewProdName(e.target.value)}
                  placeholder="VD: G.Skill Trident Z5 RGB DDR5"
                  className="input"
                />
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 10,
                }}
              >
                <div className="form-group">
                  <label className="form-label">Mã SKU duy nhất *</label>
                  <input
                    type="text"
                    required
                    value={newProdSku}
                    onChange={(e) => setNewProdSku(e.target.value)}
                    placeholder="RAM-GSK-D5-32G-6000"
                    className="input mono"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Giá bán (VNĐ) *</label>
                  <input
                    type="number"
                    required
                    value={newProdPrice}
                    onChange={(e) => setNewProdPrice(Number(e.target.value))}
                    className="input mono"
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Tên biến thể *</label>
                <input
                  type="text"
                  required
                  value={newProdVariantName}
                  onChange={(e) => setNewProdVariantName(e.target.value)}
                  placeholder="32GB (2x16GB) DDR5 6000MHz Metallic Silver"
                  className="input"
                />
              </div>

              <button type="submit" className="btn btn-dark">
                Tạo Sản phẩm & Biến thể SKU
              </button>
            </form>
          </div>

          {/* Serial Number Ledger */}
          <div className="surface-card" style={{ padding: 20 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 12,
                flexWrap: "wrap",
                marginBottom: 14,
              }}
            >
              <h2 style={{ fontSize: 16, fontWeight: 700 }}>
                Sổ Cái Định Danh Serial Number Vật Lý ({serials.length} dòng hiển
                thị)
              </h2>

              <div style={{ display: "flex", gap: 10 }}>
                <input
                  type="search"
                  value={serialSearch}
                  onChange={(e) => setSerialSearch(e.target.value)}
                  placeholder="Tìm mã SN, mã SKU, lô nhập..."
                  className="input mono"
                  style={{ width: 240 }}
                />
                <select
                  value={serialStatusFilter}
                  onChange={(e) => setSerialStatusFilter(e.target.value)}
                  className="select"
                  style={{ width: 170 }}
                >
                  <option value="">Tất cả trạng thái</option>
                  <option value="IN_STOCK">IN_STOCK (Trong kho)</option>
                  <option value="RESERVED">RESERVED (Đang giữ)</option>
                  <option value="SOLD">SOLD (Đã xuất bán)</option>
                  <option value="WARRANTY_RMA">WARRANTY_RMA</option>
                </select>
              </div>
            </div>

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Serial Number</th>
                    <th>Mã SKU</th>
                    <th>Sản phẩm</th>
                    <th>Mã Lô</th>
                    <th>Trạng thái</th>
                    <th>Đơn hàng / E-Warranty</th>
                  </tr>
                </thead>
                <tbody>
                  {serials.map((s) => (
                    <tr key={s.id}>
                      <td className="mono" style={{ fontWeight: 700 }}>
                        {s.serialNumber}
                      </td>
                      <td className="mono" style={{ fontSize: 12 }}>
                        {s.variant.sku}
                      </td>
                      <td>
                        {s.variant.product.name} ({s.variant.variantName})
                      </td>
                      <td className="mono" style={{ fontSize: 12 }}>
                        {s.batchCode}
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            s.status === "IN_STOCK"
                              ? "badge-ok"
                              : s.status === "RESERVED"
                                ? "badge-warn"
                                : "badge-info"
                          }`}
                        >
                          {s.status}
                        </span>
                      </td>
                      <td className="mono" style={{ fontSize: 12 }}>
                        {s.soldOrderItem?.order?.orderCode || "—"}
                        {s.warrantyRecord
                          ? ` · ${s.warrantyRecord.warrantyCode}`
                          : ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: E-WARRANTY RMA MANAGEMENT */}
      {/* ================================================================= */}
      {tab === "WARRANTIES" && (
        <div className="surface-card" style={{ padding: 20 }}>
          <h2 style={{ fontSize: 16.5, fontWeight: 700, marginBottom: 14 }}>
            Danh sách Hồ sơ Bảo hành Điện tử ({warranties.length})
          </h2>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Mã BH</th>
                  <th>Serial Number</th>
                  <th>Linh kiện</th>
                  <th>Khách hàng</th>
                  <th>Hạn còn lại</th>
                  <th>Trạng thái</th>
                  <th>Thao tác Kỹ thuật</th>
                </tr>
              </thead>
              <tbody>
                {warranties.map((w) => (
                  <tr key={String(w.id)}>
                    <td className="mono" style={{ fontWeight: 700 }}>
                      {String(w.warrantyCode)}
                    </td>
                    <td className="mono">{String(w.serialNumberSnapshot)}</td>
                    <td>{String(w.productNameSnapshot)}</td>
                    <td>
                      {(w.customer as { fullName?: string })?.fullName || "—"}
                    </td>
                    <td className="mono">{String(w.remainingDays)} ngày</td>
                    <td>
                      <span
                        className={`badge ${
                          w.status === "ACTIVE"
                            ? "badge-ok"
                            : w.status === "UNDER_RMA"
                              ? "badge-warn"
                              : "badge-err"
                        }`}
                      >
                        {String(w.status)}
                      </span>
                    </td>
                    <td>
                      {canWarehouse && (
                        <div style={{ display: "flex", gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={async () => {
                              const nextSt =
                                w.status === "UNDER_RMA"
                                  ? "ACTIVE"
                                  : "UNDER_RMA";
                              await apiFetch(
                                `/admin/warranties/${String(w.id)}`,
                                {
                                  method: "PATCH",
                                  body: JSON.stringify({
                                    status: nextSt,
                                    incrementClaim: nextSt === "UNDER_RMA",
                                  }),
                                }
                              );
                              showToast(
                                `Đã cập nhật trạng thái bảo hành sang ${nextSt}`
                              );
                              await loadTabData();
                            }}
                          >
                            {w.status === "UNDER_RMA"
                              ? "Hoàn tất trả BH (ACTIVE)"
                              : "Tiếp nhận RMA"}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 5: SUPPORT TICKETS MANAGEMENT */}
      {/* ================================================================= */}
      {tab === "TICKETS" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {tickets.map((t) => {
            const tid = String(t.id);
            const tStatus = String(t.status);
            const st = TICKET_STATUS_VI[tStatus] || {
              label: tStatus,
              badge: "badge-neutral",
            };
            const messages =
              (t.messages as Array<{
                id: string;
                message: string;
                isStaffReply: boolean;
                sender: { fullName: string };
              }>) || [];

            return (
              <div key={tid} className="surface-card" style={{ padding: 20 }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 10,
                    marginBottom: 10,
                  }}
                >
                  <div>
                    <strong className="mono">{String(t.ticketCode)}</strong> ·{" "}
                    <strong>{String(t.subject)}</strong>
                    <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                      Khách hàng:{" "}
                      {(t.customer as { fullName?: string })?.fullName} · SN:{" "}
                      {String(t.serialNumber || "Không đính kèm")}
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <span className={`badge ${st.badge}`}>{st.label}</span>
                    {(["NEW", "IN_PROGRESS", "CLOSED"] as const).map(
                      (targetSt) =>
                        targetSt !== tStatus && (
                          <button
                            key={targetSt}
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={async () => {
                              await apiFetch(`/admin/tickets/${tid}/status`, {
                                method: "PATCH",
                                body: JSON.stringify({ status: targetSt }),
                              });
                              showToast(
                                `Đã chuyển trạng thái Ticket sang ${TICKET_STATUS_VI[targetSt].label}`
                              );
                              await loadTabData();
                            }}
                          >
                            → {TICKET_STATUS_VI[targetSt].label}
                          </button>
                        )
                    )}
                  </div>
                </div>

                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                    marginBottom: 12,
                  }}
                >
                  {messages.map((m) => (
                    <div
                      key={m.id}
                      style={{
                        padding: "8px 12px",
                        borderRadius: 6,
                        fontSize: 13,
                        background: m.isStaffReply
                          ? "var(--tech-blue-soft)"
                          : "var(--bg-elevated)",
                      }}
                    >
                      <strong>{m.sender.fullName}:</strong> {m.message}
                    </div>
                  ))}
                </div>

                {tStatus !== "CLOSED" && (
                  <div style={{ display: "flex", gap: 8 }}>
                    <input
                      type="text"
                      value={staffReplyByTicket[tid] || ""}
                      onChange={(e) =>
                        setStaffReplyByTicket((prev) => ({
                          ...prev,
                          [tid]: e.target.value,
                        }))
                      }
                      placeholder="Nhập phản hồi hỗ trợ kỹ thuật / CSKH..."
                      className="input"
                    />
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={async () => {
                        const msg = staffReplyByTicket[tid]?.trim();
                        if (!msg) return;
                        await apiFetch(`/tickets/${tid}/messages`, {
                          method: "POST",
                          body: JSON.stringify({ message: msg }),
                        });
                        setStaffReplyByTicket((prev) => ({
                          ...prev,
                          [tid]: "",
                        }));
                        showToast("Đã gửi phản hồi Ticket!");
                        await loadTabData();
                      }}
                    >
                      Phản hồi khách
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 6: ADMIN USER RBAC */}
      {/* ================================================================= */}
      {tab === "USERS" && isAdmin && (
        <div className="surface-card" style={{ padding: 20 }}>
          <h2 style={{ fontSize: 16.5, fontWeight: 700, marginBottom: 14 }}>
            Quản lý Tài khoản & Phân quyền Chi tiết (RBAC)
          </h2>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Họ tên</th>
                  <th>Email</th>
                  <th>Vai trò hiện tại</th>
                  <th>Đổi phân quyền</th>
                </tr>
              </thead>
              <tbody>
                {usersList.map((u) => {
                  const uid = String(u.id);
                  const uRole = String(u.role);
                  return (
                    <tr key={uid}>
                      <td style={{ fontWeight: 600 }}>{String(u.fullName)}</td>
                      <td className="mono">{String(u.email)}</td>
                      <td>
                        <span className="badge badge-info">
                          {ROLE_LABELS_VI[uRole] || uRole}
                        </span>
                      </td>
                      <td>
                        <select
                          value={uRole}
                          onChange={async (e) => {
                            await apiFetch(`/admin/users/${uid}/role`, {
                              method: "PATCH",
                              body: JSON.stringify({ role: e.target.value }),
                            });
                            showToast("Đã cập nhật phân quyền người dùng!");
                            await loadTabData();
                          }}
                          className="select"
                          style={{ width: 230 }}
                        >
                          <option value="CUSTOMER">CUSTOMER (Khách hàng)</option>
                          <option value="WAREHOUSE_TECH">
                            WAREHOUSE_TECH (Kho & Kỹ thuật)
                          </option>
                          <option value="SUPPORT_SALES">
                            SUPPORT_SALES (CSKH & Bán hàng)
                          </option>
                          <option value="ADMIN">ADMIN (Quản trị hệ thống)</option>
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MANUAL SERIAL NUMBER PICKER MODAL */}
      {packingOrder && (
        <div
          className="modal-backdrop"
          onClick={() => setPackingOrder(null)}
        >
          <div
            className="modal-panel"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: 680 }}
          >
            <div className="modal-header">
              <div>
                <h3 style={{ fontSize: 17, fontWeight: 700 }}>
                  Gán Serial Number Xuất Kho — Đơn {packingOrder.orderCode}
                </h3>
                <p style={{ fontSize: 12.5, color: "var(--ink-muted)" }}>
                  Chọn đúng số lượng Serial Number vật lý khả dụng cho từng mã
                  SKU trong đơn hàng.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-subtle btn-sm"
                onClick={() => setPackingOrder(null)}
              >
                Đóng
              </button>
            </div>

            <div className="modal-body">
              {packingOrder.items.map((item) => {
                const avail = availableSnByVariant[item.variantId] || [];
                const picked = manualPickedSn[item.id] || [];
                // Merge currently assigned SNs so they stay visible
                const pool = Array.from(
                  new Set([
                    ...item.assignedSerials.map((s) => s.serialNumber),
                    ...avail.map((s) => s.serialNumber),
                  ])
                );

                return (
                  <div
                    key={item.id}
                    style={{
                      marginBottom: 16,
                      paddingBottom: 14,
                      borderBottom: "1px solid var(--border-hairline)",
                    }}
                  >
                    <div style={{ fontWeight: 700 }}>
                      {item.productNameSnapshot}
                    </div>
                    <div
                      className="mono"
                      style={{ fontSize: 12, color: "var(--ink-muted)", marginBottom: 8 }}
                    >
                      SKU: {item.skuSnapshot} · Cần chọn đúng{" "}
                      <strong>{item.quantity}</strong> Serial Number (Đã chọn:{" "}
                      {picked.length})
                    </div>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {pool.map((sn) => {
                        const isChecked = picked.includes(sn);
                        return (
                          <button
                            key={sn}
                            type="button"
                            onClick={() => {
                              setManualPickedSn((prev) => {
                                const cur = prev[item.id] || [];
                                if (cur.includes(sn)) {
                                  return {
                                    ...prev,
                                    [item.id]: cur.filter((x) => x !== sn),
                                  };
                                }
                                if (cur.length >= item.quantity) {
                                  return {
                                    ...prev,
                                    [item.id]: [
                                      ...cur.slice(1),
                                      sn,
                                    ],
                                  };
                                }
                                return { ...prev, [item.id]: [...cur, sn] };
                              });
                            }}
                            className={`variant-chip mono ${isChecked ? "active" : ""}`}
                          >
                            {sn}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              <button
                type="button"
                className="btn btn-primary"
                style={{ width: "100%" }}
                onClick={async () => {
                  try {
                    const assignments = packingOrder.items.map((item) => ({
                      orderItemId: item.id,
                      serialNumbers: manualPickedSn[item.id] || [],
                    }));
                    await apiFetch(
                      `/admin/orders/${packingOrder.id}/assign-serials`,
                      {
                        method: "POST",
                        body: JSON.stringify({ assignments }),
                      }
                    );
                    showToast(
                      `Đã gán Serial Number thủ công thành công cho đơn ${packingOrder.orderCode}!`
                    );
                    setPackingOrder(null);
                    await loadTabData();
                  } catch (err) {
                    showToast(
                      err instanceof Error ? err.message : "Lỗi gán SN"
                    );
                  }
                }}
              >
                Xác nhận Gán Serial Number
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
