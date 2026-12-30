"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CreditCard, ShoppingBag, Trash2, Truck } from "lucide-react";
import { apiFetch, formatVnd } from "../../lib/api";
import { useApp } from "../../context/AppContext";

interface CartItemRow {
  id: string;
  variantId: string;
  quantity: number;
  sourceBuildName?: string | null;
  availableStock: number;
  lineTotal: number;
  variant: {
    id: string;
    sku: string;
    variantName: string;
    price: number;
    warrantyMonths: number;
    product: {
      name: string;
      slug: string;
      category: { code: string; name: string };
    };
  };
}

interface CartPayload {
  id: string;
  items: CartItemRow[];
  totalQuantity: number;
  subtotalAmount: number;
}

export default function CartCheckoutPage() {
  const router = useRouter();
  const { user, refreshCartCount, showToast } = useApp();

  const [cart, setCart] = useState<CartPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const [recipientName, setRecipientName] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"VNPAY" | "PAYOS" | "COD">(
    "VNPAY"
  );
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadCart = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await apiFetch<CartPayload>("/cart");
      setCart(data);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Lỗi tải giỏ hàng");
    } finally {
      setLoading(false);
    }
  }, [user, showToast]);

  useEffect(() => {
    if (user) {
      setRecipientName((prev) => prev || user.fullName || "");
      setRecipientPhone((prev) => prev || user.phone || "0988123456");
      setShippingAddress(
        (prev) =>
          prev || user.address || "268 Lý Thường Kiệt, Phường 14, Quận 10, TP.HCM"
      );
    }
    loadCart();
  }, [user, loadCart]);

  const updateItemQty = async (variantId: string, nextQty: number) => {
    try {
      const updated = await apiFetch<CartPayload>("/cart/items", {
        method: "POST",
        body: JSON.stringify({
          variantId,
          quantity: nextQty,
          mode: "SET",
        }),
      });
      setCart(updated);
      await refreshCartCount();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Lỗi cập nhật số lượng");
    }
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cart || cart.items.length === 0) return;

    setSubmitting(true);
    try {
      const res = await apiFetch<{
        order: { id: string; orderCode: string };
        paymentIntent?: { payUrl: string } | null;
      }>("/orders/checkout", {
        method: "POST",
        body: JSON.stringify({
          recipientName,
          recipientPhone,
          shippingAddress,
          paymentMethod,
          note,
        }),
      });

      await refreshCartCount();

      if (res.paymentIntent?.payUrl) {
        showToast(
          `Đã tạo đơn ${res.order.orderCode} — Đang chuyển sang cổng thanh toán ${paymentMethod}...`
        );
        router.push(res.paymentIntent.payUrl);
      } else {
        showToast(`Đặt hàng thành công: ${res.order.orderCode}`);
        router.push("/orders");
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không thể đặt hàng");
    } finally {
      setSubmitting(false);
    }
  };

  if (!user) {
    return (
      <div className="container">
        <div
          className="surface-card"
          style={{ padding: 40, textAlign: "center" }}
        >
          <ShoppingBag size={38} style={{ marginBottom: 10, opacity: 0.7 }} />
          <h1 style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>
            Đăng nhập để quản lý Giỏ hàng & Đặt hàng
          </h1>
          <p style={{ color: "var(--ink-secondary)", marginBottom: 16 }}>
            Bạn có thể bấm nút <strong>Khách hàng</strong> trên thanh công cụ
            đen ở đầu trang để đăng nhập mẫu trong 1 giây.
          </p>
          <Link href="/login" className="btn btn-primary">
            Đến trang Đăng nhập
          </Link>
        </div>
      </div>
    );
  }

  const shippingFee =
    cart && cart.subtotalAmount > 0 && cart.subtotalAmount < 5_000_000
      ? 45_000
      : 0;
  const grandTotal = (cart?.subtotalAmount || 0) + shippingFee;

  return (
    <div className="container">
      <div className="section-header">
        <div>
          <h1 className="page-title">Giỏ hàng & Thanh toán Đơn hàng</h1>
          <p className="page-subtitle">
            Hỗ trợ thanh toán trực tuyến qua VNPay (HMAC-SHA512), PayOS VietQR
            (HMAC-SHA256) hoặc COD. Kho sẽ xuất và gán mã Serial Number thực tế
            cho từng linh kiện.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="surface-card" style={{ padding: 36 }}>
          Đang tải giỏ hàng...
        </div>
      ) : !cart || cart.items.length === 0 ? (
        <div
          className="surface-card"
          style={{ padding: 44, textAlign: "center" }}
        >
          <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>
            Giỏ hàng của bạn đang trống
          </h2>
          <p style={{ color: "var(--ink-muted)", marginBottom: 18 }}>
            Hãy chọn linh kiện lẻ, tự ráp trong Smart PC Builder hoặc nhờ AI tư
            vấn cấu hình trọn bộ.
          </p>
          <div
            style={{
              display: "flex",
              gap: 10,
              justifyContent: "center",
              flexWrap: "wrap",
            }}
          >
            <Link href="/" className="btn btn-outline">
              Xem danh mục linh kiện
            </Link>
            <Link href="/pc-builder" className="btn btn-primary">
              Mở Smart PC Builder
            </Link>
          </div>
        </div>
      ) : (
        <div className="workbench-grid">
          {/* Cart Items */}
          <div className="surface-card" style={{ padding: 20 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 14,
              }}
            >
              <h2 style={{ fontSize: 16.5, fontWeight: 700 }}>
                Danh sách Linh kiện ({cart.totalQuantity} sản phẩm)
              </h2>
              <button
                type="button"
                className="btn btn-subtle btn-sm"
                onClick={async () => {
                  await apiFetch("/cart", { method: "DELETE" });
                  await loadCart();
                  await refreshCartCount();
                }}
              >
                Xóa toàn bộ giỏ
              </button>
            </div>

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Linh kiện & SKU</th>
                    <th>Đơn giá</th>
                    <th>Số lượng</th>
                    <th style={{ textAlign: "right" }}>Thành tiền</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {cart.items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>
                          {item.variant.product.name} —{" "}
                          {item.variant.variantName}
                        </div>
                        <div
                          className="mono"
                          style={{
                            fontSize: 11.5,
                            color: "var(--ink-muted)",
                            marginTop: 2,
                          }}
                        >
                          SKU: {item.variant.sku} · Tồn kho:{" "}
                          {item.availableStock} SN · BH{" "}
                          {item.variant.warrantyMonths}T
                        </div>
                        {item.sourceBuildName && (
                          <span
                            className="badge badge-info"
                            style={{ marginTop: 4 }}
                          >
                            {item.sourceBuildName}
                          </span>
                        )}
                      </td>
                      <td className="mono">{formatVnd(item.variant.price)}</td>
                      <td>
                        <div
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            border: "1px solid var(--border-strong)",
                            borderRadius: 5,
                          }}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              updateItemQty(item.variantId, item.quantity - 1)
                            }
                            style={{
                              padding: "3px 9px",
                              background: "none",
                              border: "none",
                              cursor: "pointer",
                            }}
                          >
                            −
                          </button>
                          <span
                            className="mono"
                            style={{ padding: "0 8px", fontSize: 13 }}
                          >
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateItemQty(item.variantId, item.quantity + 1)
                            }
                            style={{
                              padding: "3px 9px",
                              background: "none",
                              border: "none",
                              cursor: "pointer",
                            }}
                          >
                            +
                          </button>
                        </div>
                      </td>
                      <td
                        className="mono"
                        style={{ textAlign: "right", fontWeight: 700 }}
                      >
                        {formatVnd(item.lineTotal)}
                      </td>
                      <td>
                        <button
                          type="button"
                          onClick={() => updateItemQty(item.variantId, 0)}
                          className="btn btn-subtle btn-sm"
                          title="Xóa dòng"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Checkout Form */}
          <form
            onSubmit={handleCheckout}
            className="surface-card sticky-panel"
            style={{
              padding: 20,
              display: "flex",
              flexDirection: "column",
              gap: 14,
            }}
          >
            <h2 style={{ fontSize: 16.5, fontWeight: 700 }}>
              Thông tin Giao nhận & Cổng Thanh toán
            </h2>

            <div className="form-group">
              <label className="form-label">Họ tên người nhận *</label>
              <input
                type="text"
                required
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                className="input"
                id="checkout-name"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Số điện thoại *</label>
              <input
                type="tel"
                required
                value={recipientPhone}
                onChange={(e) => setRecipientPhone(e.target.value)}
                className="input"
                id="checkout-phone"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Địa chỉ nhận hàng *</label>
              <textarea
                rows={2}
                required
                value={shippingAddress}
                onChange={(e) => setShippingAddress(e.target.value)}
                className="textarea"
                id="checkout-address"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Phương thức thanh toán *</label>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {(
                  [
                    {
                      id: "VNPAY",
                      title: "VNPay QR / Thẻ ATM-Visa",
                      desc: "Tự động cập nhật qua Webhook chữ ký HMAC-SHA512",
                    },
                    {
                      id: "PAYOS",
                      title: "PayOS Chuyển khoản VietQR",
                      desc: "Tự động xác thực qua Webhook chữ ký HMAC-SHA256",
                    },
                    {
                      id: "COD",
                      title: "Thanh toán khi nhận hàng (COD)",
                      desc: "Thu tiền mặt khi giao linh kiện & đối chiếu SN",
                    },
                  ] as const
                ).map((pm) => (
                  <label
                    key={pm.id}
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 10,
                      padding: "10px 12px",
                      borderRadius: "var(--radius-sm)",
                      border:
                        paymentMethod === pm.id
                          ? "2px solid var(--ink-primary)"
                          : "1px solid var(--border-strong)",
                      cursor: "pointer",
                      background:
                        paymentMethod === pm.id
                          ? "var(--bg-surface)"
                          : "var(--bg-elevated)",
                    }}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === pm.id}
                      onChange={() => setPaymentMethod(pm.id)}
                      style={{ marginTop: 3 }}
                    />
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13.5 }}>
                        {pm.title}
                      </div>
                      <div style={{ fontSize: 11.5, color: "var(--ink-muted)" }}>
                        {pm.desc}
                      </div>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Ghi chú lắp ráp / giao hàng</label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ví dụ: Lắp sẵn nguyên dàn, đi dây gọn, giữ hộp linh kiện..."
                className="input"
              />
            </div>

            <div
              style={{
                borderTop: "1px solid var(--border-hairline)",
                paddingTop: 12,
                display: "flex",
                flexDirection: "column",
                gap: 6,
                fontSize: 13.5,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>Tạm tính:</span>
                <span className="mono">{formatVnd(cart.subtotalAmount)}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                  <Truck size={14} /> Phí vận chuyển:
                </span>
                <span className="mono">
                  {shippingFee === 0 ? "Miễn phí" : formatVnd(shippingFee)}
                </span>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "baseline",
                  marginTop: 4,
                  fontWeight: 700,
                }}
              >
                <span>Tổng thanh toán:</span>
                <span
                  className="mono"
                  style={{ fontSize: 21, color: "var(--accent-copper)" }}
                >
                  {formatVnd(grandTotal)}
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn btn-primary btn-lg"
              id="checkout-submit-btn"
            >
              <CreditCard size={17} />
              {submitting
                ? "Đang khởi tạo đơn hàng..."
                : paymentMethod === "COD"
                  ? "Xác nhận Đặt hàng (COD)"
                  : `Đặt hàng & Thanh toán qua ${paymentMethod}`}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
