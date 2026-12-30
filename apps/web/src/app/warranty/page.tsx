"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Barcode, CheckCircle2, LifeBuoy, Search, ShieldCheck } from "lucide-react";
import { apiFetch, formatDateTimeVi } from "../../lib/api";

interface WarrantyItem {
  id: string;
  warrantyCode: string;
  serialNumberSnapshot: string;
  skuSnapshot: string;
  productNameSnapshot: string;
  warrantyMonths: number;
  activatedAt: string;
  expiresAt: string;
  effectiveStatus: "ACTIVE" | "EXPIRED" | "UNDER_RMA" | "VOIDED";
  remainingDays: number;
  isValidForClaim: boolean;
  notes?: string | null;
  order?: {
    orderCode: string;
    recipientName?: string;
    completedAt?: string;
  };
}

function WarrantyLookupContent() {
  const searchParams = useSearchParams();
  const initialQ = searchParams.get("q") || "";

  const [query, setQuery] = useState(initialQ || "SN-VGAR4060B-0001");
  const [searchedQuery, setSearchedQuery] = useState("");
  const [records, setRecords] = useState<WarrantyItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const performLookup = useCallback(async (qText: string) => {
    const cleaned = qText.trim();
    if (!cleaned) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{
        query: string;
        totalFound: number;
        records: WarrantyItem[];
      }>(`/warranty/lookup?q=${encodeURIComponent(cleaned)}`);
      setSearchedQuery(data.query);
      setRecords(data.records);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi tra cứu bảo hành");
      setRecords([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    performLookup(initialQ || "SN-VGAR4060B-0001");
  }, [initialQ, performLookup]);

  return (
    <div className="container">
      <div className="section-header">
        <div>
          <h1 className="page-title">
            Cổng Tra cứu Bảo hành Điện tử (E-Warranty)
          </h1>
          <p className="page-subtitle">
            Thời hạn bảo hành được kích hoạt tự động theo từng mã{" "}
            <strong>Serial Number</strong> ngay khi đơn hàng chuyển sang trạng
            thái Giao thành công. Hỗ trợ tra cứu công khai bằng Serial Number
            hoặc Mã đơn hàng.
          </p>
        </div>
      </div>

      {/* Search Card */}
      <div
        className="surface-card"
        style={{ padding: 22, marginBottom: 22 }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            performLookup(query);
          }}
          style={{ display: "flex", gap: 10, flexWrap: "wrap" }}
        >
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Nhập Serial Number (VD: SN-VGAR4060B-0001) hoặc Mã đơn hàng (VD: ORD-20261218-1001)..."
            className="input mono"
            style={{ flex: 1, minWidth: 260 }}
            id="warranty-search-input"
          />
          <button
            type="submit"
            disabled={loading}
            className="btn btn-primary"
            id="warranty-search-btn"
          >
            <Search size={16} />
            {loading ? "Đang tra cứu..." : "Tra cứu Bảo hành"}
          </button>
        </form>

        <div
          style={{
            marginTop: 12,
            display: "flex",
            alignItems: "center",
            gap: 8,
            flexWrap: "wrap",
            fontSize: 12.5,
          }}
        >
          <span style={{ color: "var(--ink-muted)" }}>Thử nhanh dữ liệu mẫu:</span>
          {[
            "SN-VGAR4060B-0001",
            "SN-CPU12400F-0001",
            "ORD-20261218-1001",
          ].map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => {
                setQuery(sample);
                performLookup(sample);
              }}
              className="btn btn-subtle btn-sm mono"
            >
              {sample}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="alert-box alert-error" style={{ marginBottom: 18 }}>
          {error}
        </div>
      )}

      {searchedQuery && !loading && records.length === 0 && !error && (
        <div
          className="surface-card"
          style={{ padding: 36, textAlign: "center" }}
        >
          Không tìm thấy chứng nhận bảo hành điện tử nào khớp với mã{" "}
          <strong className="mono">{searchedQuery}</strong>. (Lưu ý: Chỉ những
          Serial Number thuộc đơn hàng đã hoàn tất giao hàng mới được kích hoạt
          E-Warranty).
        </div>
      )}

      {records.length > 0 && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(380px, 1fr))",
            gap: 18,
          }}
        >
          {records.map((rec) => {
            const totalDays = rec.warrantyMonths * 30;
            const pct = Math.min(
              100,
              Math.max(0, Math.round((rec.remainingDays / totalDays) * 100))
            );

            return (
              <div
                key={rec.id}
                className="surface-card"
                style={{ padding: 20, display: "flex", flexDirection: "column", gap: 12 }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <span className="mono" style={{ fontSize: 12, fontWeight: 700 }}>
                    {rec.warrantyCode}
                  </span>
                  <span
                    className={`badge ${
                      rec.effectiveStatus === "ACTIVE"
                        ? "badge-ok"
                        : rec.effectiveStatus === "UNDER_RMA"
                          ? "badge-info"
                          : "badge-err"
                    }`}
                  >
                    <CheckCircle2 size={12} />
                    {rec.effectiveStatus === "ACTIVE"
                      ? "Đang còn hạn bảo hành"
                      : rec.effectiveStatus === "UNDER_RMA"
                        ? "Đang tiếp nhận bảo hành RMA"
                        : rec.effectiveStatus}
                  </span>
                </div>

                <div>
                  <div style={{ fontWeight: 700, fontSize: 15.5 }}>
                    {rec.productNameSnapshot}
                  </div>
                  <div
                    className="mono"
                    style={{
                      fontSize: 12.5,
                      color: "var(--accent-copper)",
                      marginTop: 4,
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    <Barcode size={15} />
                    SN: <strong>{rec.serialNumberSnapshot}</strong>
                  </div>
                  <div
                    className="mono"
                    style={{ fontSize: 11.5, color: "var(--ink-muted)", marginTop: 2 }}
                  >
                    SKU: {rec.skuSnapshot} · Đơn mua:{" "}
                    {rec.order?.orderCode || "—"}
                  </div>
                </div>

                <div
                  style={{
                    background: "var(--bg-elevated)",
                    padding: 12,
                    borderRadius: "var(--radius-sm)",
                    border: "1px solid var(--border-hairline)",
                    fontSize: 12.5,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      marginBottom: 6,
                    }}
                  >
                    <span>Thời hạn còn lại:</span>
                    <strong className="mono">
                      {rec.remainingDays} ngày ({rec.warrantyMonths} tháng)
                    </strong>
                  </div>
                  <div className="meter-track">
                    <div
                      className="meter-fill"
                      style={{
                        width: `${pct}%`,
                        background:
                          rec.remainingDays > 60
                            ? "var(--status-ok)"
                            : "var(--status-warn)",
                      }}
                    />
                  </div>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      marginTop: 8,
                      fontSize: 11.5,
                      color: "var(--ink-muted)",
                    }}
                  >
                    <span>Kích hoạt: {formatDateTimeVi(rec.activatedAt)}</span>
                    <span>Hết hạn: {formatDateTimeVi(rec.expiresAt)}</span>
                  </div>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "auto" }}>
                  <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                    <ShieldCheck size={13} style={{ verticalAlign: "middle" }} />{" "}
                    Bảo hành điện tử chính hãng
                  </span>
                  <Link
                    href={`/tickets?serialNumber=${encodeURIComponent(rec.serialNumberSnapshot)}&orderCode=${encodeURIComponent(rec.order?.orderCode || "")}`}
                    className="btn btn-outline btn-sm"
                  >
                    <LifeBuoy size={13} />
                    Yêu cầu Bảo hành / Hỗ trợ
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function WarrantyPage() {
  return (
    <Suspense
      fallback={
        <div className="container">
          <div className="surface-card" style={{ padding: 36 }}>
            Đang tải cổng E-Warranty...
          </div>
        </div>
      }
    >
      <WarrantyLookupContent />
    </Suspense>
  );
}
