"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, Lock, QrCode, XCircle } from "lucide-react";
import { apiFetch, formatVnd } from "../../../lib/api";
import { useApp } from "../../../context/AppContext";

function SandboxPaymentContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showToast } = useApp();

  const provider =
    searchParams.get("provider") === "PAYOS" ? "PAYOS" : "VNPAY";
  const orderCode = searchParams.get("orderCode") || "";
  const txnRef = searchParams.get("txnRef") || "";
  const amount = Number(searchParams.get("amount") || 0);

  const [processing, setProcessing] = useState(false);

  const triggerSignedWebhook = async (outcome: "SUCCESS" | "CANCELLED") => {
    setProcessing(true);
    try {
      await apiFetch("/webhooks/sandbox/simulate", {
        method: "POST",
        body: JSON.stringify({
          provider,
          transactionRef: txnRef,
          outcome,
        }),
      });

      if (outcome === "SUCCESS") {
        showToast(
          `Webhook ${provider} xác thực chữ ký HMAC thành công! Đơn ${orderCode} đã chuyển sang ĐÃ THANH TOÁN.`
        );
      } else {
        showToast(`Đã hủy giao dịch thanh toán cho đơn ${orderCode}.`);
      }
      router.push("/orders");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Lỗi xử lý Webhook thanh toán"
      );
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="container" style={{ maxWidth: 620 }}>
      <div className="surface-card" style={{ padding: 28 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            paddingBottom: 16,
            marginBottom: 20,
            borderBottom: "1px solid var(--border-hairline)",
          }}
        >
          <div>
            <span className="badge badge-info">
              Cổng Thanh toán Sandbox · {provider}
            </span>
            <h1 style={{ fontSize: 21, fontWeight: 700, marginTop: 6 }}>
              {provider === "VNPAY"
                ? "VNPay Payment Gateway (Sandbox)"
                : "PayOS VietQR Payment Gateway (Sandbox)"}
            </h1>
          </div>
          <QrCode size={38} />
        </div>

        <div
          style={{
            background: "var(--bg-elevated)",
            border: "1px solid var(--border-hairline)",
            borderRadius: "var(--radius-sm)",
            padding: 16,
            marginBottom: 20,
            display: "flex",
            flexDirection: "column",
            gap: 8,
            fontSize: 13.5,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span style={{ color: "var(--ink-muted)" }}>Mã đơn hàng:</span>
            <strong className="mono">{orderCode}</strong>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span style={{ color: "var(--ink-muted)" }}>
              Mã tham chiếu giao dịch (TxnRef):
            </span>
            <span className="mono">{txnRef}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span style={{ color: "var(--ink-muted)" }}>
              Thuật toán ký số Callback/Webhook:
            </span>
            <span className="mono">
              {provider === "VNPAY"
                ? "HMAC-SHA512 (vnp_SecureHash)"
                : "HMAC-SHA256 (PayOS Checksum)"}
            </span>
          </div>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "baseline",
              paddingTop: 8,
              borderTop: "1px solid var(--border-hairline)",
            }}
          >
            <span style={{ fontWeight: 600 }}>Số tiền thanh toán:</span>
            <span
              className="mono"
              style={{
                fontSize: 22,
                fontWeight: 700,
                color: "var(--accent-copper)",
              }}
            >
              {formatVnd(amount)}
            </span>
          </div>
        </div>

        <div className="alert-box alert-info" style={{ marginBottom: 20 }}>
          <Lock size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          <div style={{ fontSize: 12.5 }}>
            Khi bấm <strong>Xác nhận Thanh toán Thành công</strong>, hệ thống mô
            phỏng ngân hàng sẽ tạo chữ ký mật mã{" "}
            <strong>
              {provider === "VNPAY" ? "HMAC-SHA512" : "HMAC-SHA256"}
            </strong>{" "}
            thật và gọi trực tiếp vào endpoint{" "}
            <span className="mono">
              /api/v1/webhooks/{provider.toLowerCase()}
            </span>{" "}
            để tự động cập nhật trạng thái đơn hàng sang{" "}
            <strong>PAID (Đã thanh toán)</strong>.
          </div>
        </div>

        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <button
            type="button"
            disabled={processing || !txnRef}
            onClick={() => triggerSignedWebhook("SUCCESS")}
            className="btn btn-primary btn-lg"
            style={{ flex: 1 }}
            id="sandbox-pay-confirm-btn"
          >
            <CheckCircle2 size={17} />
            {processing
              ? "Đang gửi Signed Webhook..."
              : "Xác nhận Thanh toán Thành công"}
          </button>
          <button
            type="button"
            disabled={processing || !txnRef}
            onClick={() => triggerSignedWebhook("CANCELLED")}
            className="btn btn-outline btn-lg"
            id="sandbox-pay-cancel-btn"
          >
            <XCircle size={17} />
            Hủy giao dịch
          </button>
        </div>
      </div>
    </div>
  );
}

export default function SandboxPaymentPage() {
  return (
    <Suspense
      fallback={
        <div className="container">
          <div className="surface-card" style={{ padding: 36 }}>
            Đang kết nối cổng thanh toán...
          </div>
        </div>
      }
    >
      <SandboxPaymentContent />
    </Suspense>
  );
}
