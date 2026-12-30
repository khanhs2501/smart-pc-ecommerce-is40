"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Barcode,
  CreditCard,
  LifeBuoy,
  Package,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import {
  ORDER_STATUS_VI,
  apiFetch,
  formatDateTimeVi,
  formatVnd,
} from "../../lib/api";
import { useApp } from "../../context/AppContext";

interface OrderRecord {
  id: string;
  orderCode: string;
  recipientName: string;
  recipientPhone: string;
  shippingAddress: string;
  totalAmount: number;
  paymentMethod: "COD" | "VNPAY" | "PAYOS";
  paymentStatus: "UNPAID" | "PAID" | "FAILED" | "REFUNDED";
  status:
    | "PENDING_APPROVAL"
    | "PACKING"
    | "SHIPPING"
    | "COMPLETED"
    | "CANCELLED";
  createdAt: string;
  completedAt?: string | null;
  items: Array<{
    id: string;
    skuSnapshot: string;
    productNameSnapshot: string;
    unitPrice: number;
    quantity: number;
    warrantyMonthsSnapshot: number;
    assignedSerials: Array<{
      id: string;
      serialNumber: string;
      status: string;
    }>;
  }>;
  warranties: Array<{
    id: string;
    warrantyCode: string;
    serialNumberSnapshot: string;
    expiresAt: string;
  }>;
}

export default function CustomerOrdersPage() {
  const router = useRouter();
  const { user, showToast } = useApp();
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const loadOrders = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await apiFetch<OrderRecord[]>("/orders/my");
      setOrders(data);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Lỗi tải đơn hàng");
    } finally {
      setLoading(false);
    }
  }, [user, showToast]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const handlePayExistingOrder = async (
    orderId: string,
    provider: "VNPAY" | "PAYOS"
  ) => {
    try {
      const intent = await apiFetch<{ payUrl: string }>(
        `/orders/${orderId}/pay`,
        {
          method: "POST",
          body: JSON.stringify({ provider }),
        }
      );
      router.push(intent.payUrl);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Lỗi tạo thanh toán");
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    try {
      await apiFetch(`/orders/${orderId}/cancel`, {
        method: "POST",
        body: JSON.stringify({ reason: "Khách hàng yêu cầu hủy đơn" }),
      });
      showToast("Đã hủy đơn hàng thành công.");
      await loadOrders();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không thể hủy đơn");
    }
  };

  if (!user) {
    return (
      <div className="container">
        <div
          className="surface-card"
          style={{ padding: 40, textAlign: "center" }}
        >
          <Package size={38} style={{ marginBottom: 10, opacity: 0.7 }} />
          <h1 style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>
            Đăng nhập để theo dõi Đơn hàng & Mã Serial Number
          </h1>
          <p style={{ color: "var(--ink-secondary)", marginBottom: 16 }}>
            Chọn nhanh vai trò <strong>Khách hàng</strong> trên thanh trên cùng
            để xem ngay 2 đơn hàng mẫu (đã hoàn tất kích hoạt E-Warranty & đang
            chờ kho gán SN).
          </p>
          <Link href="/login" className="btn btn-primary">
            Đăng nhập
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container">
      <div className="section-header">
        <div>
          <h1 className="page-title">
            Lịch sử Đơn hàng & Xuất kho Serial Number
          </h1>
          <p className="page-subtitle">
            Theo dõi trạng thái xử lý đơn hàng, danh sách mã Serial Number vật
            lý được gán cho từng linh kiện và chứng nhận Bảo hành điện tử.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="surface-card" style={{ padding: 36 }}>
          Đang tải danh sách đơn hàng...
        </div>
      ) : orders.length === 0 ? (
        <div
          className="surface-card"
          style={{ padding: 40, textAlign: "center" }}
        >
          Bạn chưa có đơn hàng nào.{" "}
          <Link href="/" style={{ color: "var(--accent-copper)", fontWeight: 600 }}>
            Mua sắm ngay
          </Link>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {orders.map((order) => {
            const st = ORDER_STATUS_VI[order.status] || {
              label: order.status,
              badge: "badge-neutral",
            };

            return (
              <div
                key={order.id}
                className="surface-card"
                style={{ padding: 22 }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    gap: 12,
                    flexWrap: "wrap",
                    paddingBottom: 14,
                    marginBottom: 14,
                    borderBottom: "1px solid var(--border-hairline)",
                  }}
                >
                  <div>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        flexWrap: "wrap",
                      }}
                    >
                      <strong className="mono" style={{ fontSize: 17 }}>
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
                        {order.paymentMethod} ·{" "}
                        {order.paymentStatus === "PAID"
                          ? "Đã thanh toán"
                          : order.paymentStatus}
                      </span>
                    </div>
                    <div
                      style={{
                        fontSize: 12.5,
                        color: "var(--ink-muted)",
                        marginTop: 4,
                      }}
                    >
                      Ngày đặt: {formatDateTimeVi(order.createdAt)} · Người
                      nhận: {order.recipientName} ({order.recipientPhone}) —{" "}
                      {order.shippingAddress}
                    </div>
                  </div>

                  <div style={{ textAlign: "right" }}>
                    <div
                      className="mono"
                      style={{
                        fontSize: 20,
                        fontWeight: 700,
                        color: "var(--accent-copper)",
                      }}
                    >
                      {formatVnd(order.totalAmount)}
                    </div>
                    <div
                      style={{
                        display: "flex",
                        gap: 8,
                        marginTop: 8,
                        justifyContent: "flex-end",
                        flexWrap: "wrap",
                      }}
                    >
                      {order.paymentStatus === "UNPAID" &&
                        order.status !== "CANCELLED" && (
                          <button
                            type="button"
                            onClick={() =>
                              handlePayExistingOrder(
                                order.id,
                                order.paymentMethod === "PAYOS"
                                  ? "PAYOS"
                                  : "VNPAY"
                              )
                            }
                            className="btn btn-primary btn-sm"
                          >
                            <CreditCard size={13} />
                            Thanh toán Online
                          </button>
                        )}

                      {order.status === "PENDING_APPROVAL" && (
                        <button
                          type="button"
                          onClick={() => handleCancelOrder(order.id)}
                          className="btn btn-outline btn-sm"
                        >
                          <XCircle size={13} />
                          Hủy đơn
                        </button>
                      )}

                      {order.status === "COMPLETED" && (
                        <Link
                          href={`/warranty?q=${encodeURIComponent(order.orderCode)}`}
                          className="btn btn-dark btn-sm"
                        >
                          <ShieldCheck size={13} />
                          Xem {order.warranties.length} phiếu E-Warranty
                        </Link>
                      )}

                      <Link
                        href={`/tickets?orderCode=${encodeURIComponent(order.orderCode)}`}
                        className="btn btn-outline btn-sm"
                      >
                        <LifeBuoy size={13} />
                        Gửi Ticket Hỗ trợ
                      </Link>
                    </div>
                  </div>
                </div>

                {/* Order Items & Assigned Serial Numbers */}
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Sản phẩm</th>
                        <th>Mã SKU</th>
                        <th>SL</th>
                        <th>Serial Number Vật lý Đã Gán</th>
                        <th style={{ textAlign: "right" }}>Thành tiền</th>
                      </tr>
                    </thead>
                    <tbody>
                      {order.items.map((item) => (
                        <tr key={item.id}>
                          <td style={{ fontWeight: 600 }}>
                            {item.productNameSnapshot}
                            <div
                              style={{
                                fontSize: 11.5,
                                color: "var(--ink-muted)",
                                fontWeight: 400,
                              }}
                            >
                              Bảo hành chính hãng: {item.warrantyMonthsSnapshot}{" "}
                              tháng
                            </div>
                          </td>
                          <td className="mono" style={{ fontSize: 12 }}>
                            {item.skuSnapshot}
                          </td>
                          <td className="mono">{item.quantity}</td>
                          <td>
                            {item.assignedSerials.length > 0 ? (
                              <div
                                style={{
                                  display: "flex",
                                  gap: 6,
                                  flexWrap: "wrap",
                                }}
                              >
                                {item.assignedSerials.map((sn) => (
                                  <Link
                                    key={sn.id}
                                    href={`/warranty?q=${encodeURIComponent(sn.serialNumber)}`}
                                    className="badge badge-ok mono"
                                    title="Bấm để tra cứu E-Warranty của Serial Number này"
                                  >
                                    <Barcode size={12} />
                                    {sn.serialNumber}
                                  </Link>
                                ))}
                              </div>
                            ) : (
                              <span
                                style={{
                                  fontSize: 12,
                                  color: "var(--ink-muted)",
                                }}
                              >
                                Đang chờ nhân viên kho quét & gán SN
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
    </div>
  );
}
