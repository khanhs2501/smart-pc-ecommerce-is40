"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Filter,
  Info,
  Plus,
  RotateCcw,
  ShoppingCart,
  Trash2,
  X,
  XCircle,
  Zap,
} from "lucide-react";
import {
  CATEGORY_LABELS_VI,
  COMPONENT_CATEGORIES,
  CompatibilityIssue,
  CompatibilityReport,
  ComponentCategory,
} from "@pcforge/shared";
import { apiFetch, formatVnd } from "../../lib/api";
import { useApp } from "../../context/AppContext";
import { HardwareVisual } from "../../components/HardwareVisual";

interface EvaluatedPart {
  variantId: string;
  sku: string;
  name: string;
  productName: string;
  variantName: string;
  brand: string;
  category: ComponentCategory;
  price: number;
  quantity: number;
  inStock: number;
  warrantyMonths: number;
  specs: Record<string, unknown>;
}

interface CandidateVariant {
  id: string;
  sku: string;
  variantName: string;
  fullName: string;
  brand: string;
  category: ComponentCategory;
  price: number;
  warrantyMonths: number;
  inStock: number;
  specs: Record<string, unknown>;
  compatible: boolean;
  blockingIssues: CompatibilityIssue[];
}

export default function SmartPcBuilderPage() {
  const router = useRouter();
  const {
    user,
    builderDraft,
    setBuilderDraft,
    refreshCartCount,
    showToast,
  } = useApp();

  const [parts, setParts] = useState<EvaluatedPart[]>([]);
  const [report, setReport] = useState<CompatibilityReport | null>(null);
  const [evaluating, setEvaluating] = useState(false);

  // Modal Picker State
  const [pickerCategory, setPickerCategory] =
    useState<ComponentCategory | null>(null);
  const [onlyCompatible, setOnlyCompatible] = useState<boolean>(true);
  const [inStockOnly, setInStockOnly] = useState<boolean>(false);
  const [pickerSearch, setPickerSearch] = useState<string>("");
  const [candidates, setCandidates] = useState<CandidateVariant[]>([]);
  const [loadingCandidates, setLoadingCandidates] = useState<boolean>(false);
  const [pushingCart, setPushingCart] = useState<boolean>(false);

  const evaluateDraft = useCallback(async () => {
    setEvaluating(true);
    try {
      const data = await apiFetch<{
        parts: EvaluatedPart[];
        report: CompatibilityReport;
      }>("/pc-builder/evaluate", {
        method: "POST",
        body: JSON.stringify({ items: builderDraft }),
      });
      setParts(data.parts);
      setReport(data.report);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Lỗi kiểm tra cấu hình PC"
      );
    } finally {
      setEvaluating(false);
    }
  }, [builderDraft, showToast]);

  useEffect(() => {
    evaluateDraft();
  }, [evaluateDraft]);

  useEffect(() => {
    if (!pickerCategory) return;
    setLoadingCandidates(true);
    apiFetch<CandidateVariant[]>("/pc-builder/candidates", {
      method: "POST",
      body: JSON.stringify({
        category: pickerCategory,
        currentItems: builderDraft,
        onlyCompatible,
        inStockOnly,
      }),
    })
      .then(setCandidates)
      .catch((err) => showToast(err.message))
      .finally(() => setLoadingCandidates(false));
  }, [pickerCategory, builderDraft, onlyCompatible, inStockOnly, showToast]);

  const loadPresetSkus = (skus: Array<{ sku: string; quantity?: number }>, msg: string) => {
    setBuilderDraft(
      skus.map((s) => ({
        variantId: "",
        sku: s.sku,
        quantity: s.quantity || 1,
      }))
    );
    showToast(msg);
  };

  const handleSelectCandidate = (cand: CandidateVariant) => {
    const isMultiSlot =
      cand.category === "STORAGE" || cand.category === "RAM";

    setBuilderDraft((prev) => {
      // Remove existing single-slot items of the same category (unless STORAGE where user can add multiple drives)
      const skusInThisCat = parts
        .filter((p) => p.category === cand.category)
        .map((p) => p.sku);
      const idsInThisCat = parts
        .filter((p) => p.category === cand.category)
        .map((p) => p.variantId);

      if (cand.category === "STORAGE") {
        const existingIdx = prev.findIndex(
          (x) => x.variantId === cand.id || x.sku === cand.sku
        );
        if (existingIdx >= 0) {
          const next = [...prev];
          next[existingIdx] = {
            ...next[existingIdx],
            variantId: cand.id,
            quantity: next[existingIdx].quantity + 1,
          };
          return next;
        }
        return [...prev, { variantId: cand.id, sku: cand.sku, quantity: 1 }];
      }

      if (isMultiSlot && cand.category === "RAM") {
        // Replace RAM SKU by default (user can adjust kit quantity with +/- button!)
      }

      const cleaned = prev.filter(
        (x) =>
          !skusInThisCat.includes(x.sku) &&
          (!x.variantId || !idsInThisCat.includes(x.variantId))
      );
      return [...cleaned, { variantId: cand.id, sku: cand.sku, quantity: 1 }];
    });
    setPickerCategory(null);
    setPickerSearch("");
  };

  const handleQuantityDelta = (sku: string, delta: number) => {
    setBuilderDraft((prev) =>
      prev
        .map((item) =>
          item.sku === sku
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemovePart = (sku: string) => {
    setBuilderDraft((prev) => prev.filter((item) => item.sku !== sku));
  };

  const handlePushEntireBuildToCart = async () => {
    if (parts.length === 0) return;
    if (!user) {
      showToast("Vui lòng chọn nhanh vai trò 'Khách hàng' hoặc đăng nhập để thêm cấu hình vào giỏ.");
      router.push("/login");
      return;
    }
    setPushingCart(true);
    try {
      await apiFetch("/cart/pc-build", {
        method: "POST",
        body: JSON.stringify({
          buildName: "Bộ cấu hình Smart PC Builder",
          items: parts.map((p) => ({
            variantId: p.variantId,
            quantity: p.quantity,
          })),
        }),
      });
      await refreshCartCount();
      showToast("Đã đẩy trọn bộ cấu hình PC vào Giỏ hàng!");
      router.push("/cart");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Lỗi thêm giỏ hàng");
    } finally {
      setPushingCart(false);
    }
  };

  const filteredCandidates = candidates.filter((c) => {
    if (!pickerSearch.trim()) return true;
    const q = pickerSearch.toLowerCase();
    return (
      c.fullName.toLowerCase().includes(q) ||
      c.sku.toLowerCase().includes(q) ||
      JSON.stringify(c.specs).toLowerCase().includes(q)
    );
  });

  const metrics = report?.metrics;

  return (
    <div className="container">
      <div className="section-header">
        <div>
          <h1 className="page-title">
            Smart PC Builder — Kiểm tra Tương thích Phần cứng
          </h1>
          <p className="page-subtitle">
            Tự động kiểm tra Socket/BIOS, chuẩn & số khe RAM (DDR4/DDR5), công
            suất nguồn TDP + dự phòng 25%, kích thước vật lý Case/VGA/Tản nhiệt
            và số cổng M.2 NVMe / SATA.
          </p>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn btn-subtle btn-sm"
            onClick={() =>
              loadPresetSkus(
                [
                  { sku: "CPU-INT-12400F-BOX" },
                  { sku: "MB-MSI-B760MA-D4" },
                  { sku: "RAM-COR-D4-16G-3200-BLK" },
                  { sku: "VGA-ASUS-RTX4060-O8G-BLK" },
                  { sku: "SSD-SAM-990EVO-1TB" },
                  { sku: "PSU-COR-CX650-650W" },
                  { sku: "CASE-XIG-GX2-MATX" },
                  { sku: "COOL-TR-AK120SE" },
                ],
                "Đã nạp Cấu hình Gaming/Đồ họa chuẩn ~20 triệu (100% tương thích)"
              )
            }
            id="preset-valid-20m"
          >
            Nạp mẫu chuẩn ~20tr
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() =>
              loadPresetSkus(
                [
                  { sku: "CPU-AMD-7600-BOX" },
                  { sku: "MB-ASUS-H610MK-D4" },
                  { sku: "RAM-KST-D5-32G-6000-BLK", quantity: 2 },
                  { sku: "SSD-SAM-990EVO-1TB", quantity: 2 },
                ],
                "Đã nạp Kịch bản Test Lỗi: Sai Socket AM5/LGA1700 + Sai DDR5/DDR4 + Vượt khe RAM & M.2"
              )
            }
            id="preset-conflict-socket-ram"
          >
            Test lỗi Socket & RAM/M.2
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() =>
              loadPresetSkus(
                [
                  { sku: "CPU-INT-14600K-BOX" },
                  { sku: "MB-GIGA-Z790-ATX-D5" },
                  { sku: "RAM-KST-D5-32G-6000-BLK" },
                  { sku: "VGA-ASUS-ROG-RTX4080S" },
                  { sku: "COOL-DC-ASSASSIN4" },
                  { sku: "PSU-COR-CX550-550W" },
                  { sku: "CASE-XIG-GX2-MATX" },
                ],
                "Đã nạp Kịch bản Test Lỗi: Cấn Case (ATX, VGA 358mm, Tản 164mm) & Nguồn yếu 550W"
              )
            }
            id="preset-conflict-clearance-psu"
          >
            Test lỗi Case & Nguồn PSU
          </button>
          {builderDraft.length > 0 && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setBuilderDraft([])}
              id="builder-reset-btn"
            >
              <RotateCcw size={13} />
              Làm mới
            </button>
          )}
        </div>
      </div>

      <div className="workbench-grid">
        {/* LEFT COLUMN: 8 HARDWARE SLOTS */}
        <div>
          {COMPONENT_CATEGORIES.map((category) => {
            const selectedInCat = parts.filter((p) => p.category === category);
            const slotErrors =
              report?.errors.filter((e) =>
                e.involvedCategories.includes(category)
              ) || [];

            return (
              <div
                key={category}
                className={`builder-slot ${slotErrors.length > 0 ? "has-error" : ""}`}
              >
                <div className="builder-slot-header">
                  <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
                    <div
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: 8,
                        background: "var(--bg-subtle)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <HardwareVisual category={category} size={20} />
                    </div>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 14.5 }}>
                        {CATEGORY_LABELS_VI[category]}
                      </div>
                      <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                        {selectedInCat.length === 0
                          ? "Chưa chọn linh kiện"
                          : `${selectedInCat.length} mã SKU đã chọn`}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setPickerCategory(category)}
                    className="btn btn-outline btn-sm"
                    id={`slot-pick-${category.toLowerCase()}`}
                  >
                    <Plus size={14} />
                    {selectedInCat.length === 0
                      ? "Chọn linh kiện"
                      : category === "STORAGE"
                        ? "Thêm ổ cứng"
                        : "Đổi linh kiện"}
                  </button>
                </div>

                {/* Selected Items inside Slot */}
                {selectedInCat.length > 0 && (
                  <div
                    style={{
                      marginTop: 12,
                      paddingTop: 12,
                      borderTop: "1px solid var(--border-hairline)",
                      display: "flex",
                      flexDirection: "column",
                      gap: 10,
                    }}
                  >
                    {selectedInCat.map((item) => (
                      <div
                        key={item.sku}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 12,
                          flexWrap: "wrap",
                        }}
                      >
                        <div style={{ flex: 1, minWidth: 220 }}>
                          <div style={{ fontWeight: 600, fontSize: 14 }}>
                            {item.name}
                          </div>
                          <div
                            className="mono"
                            style={{
                              fontSize: 11.5,
                              color: "var(--ink-muted)",
                              marginTop: 2,
                            }}
                          >
                            SKU: {item.sku} · Tồn kho: {item.inStock} SN ·{" "}
                            {Object.entries(item.specs)
                              .slice(0, 4)
                              .map(([k, v]) =>
                                `${k}: ${Array.isArray(v) ? v.join("/") : v}`
                              )
                              .join(" | ")}
                          </div>
                        </div>

                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                          }}
                        >
                          {(category === "RAM" || category === "STORAGE") && (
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
                                  handleQuantityDelta(item.sku, -1)
                                }
                                style={{
                                  padding: "3px 9px",
                                  background: "transparent",
                                  border: "none",
                                  cursor: "pointer",
                                }}
                              >
                                −
                              </button>
                              <span
                                className="mono"
                                style={{ padding: "0 8px", fontSize: 12.5 }}
                              >
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleQuantityDelta(item.sku, 1)
                                }
                                style={{
                                  padding: "3px 9px",
                                  background: "transparent",
                                  border: "none",
                                  cursor: "pointer",
                                }}
                              >
                                +
                              </button>
                            </div>
                          )}

                          <div
                            className="mono"
                            style={{
                              fontWeight: 700,
                              color: "var(--accent-copper)",
                              minWidth: 115,
                              textAlign: "right",
                            }}
                          >
                            {formatVnd(item.price * item.quantity)}
                          </div>

                          <button
                            type="button"
                            onClick={() => handleRemovePart(item.sku)}
                            className="btn btn-subtle btn-sm"
                            title="Gỡ linh kiện"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Inline Slot Error Notice */}
                {slotErrors.length > 0 && (
                  <div
                    style={{
                      marginTop: 10,
                      display: "flex",
                      flexDirection: "column",
                      gap: 6,
                    }}
                  >
                    {slotErrors.map((err, idx) => (
                      <div
                        key={`${err.code}-${idx}`}
                        className="alert-box alert-error"
                        style={{ padding: "8px 11px", fontSize: 12.5 }}
                      >
                        <XCircle
                          size={15}
                          style={{ flexShrink: 0, marginTop: 2 }}
                        />
                        <span>{err.message}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* RIGHT STICKY COLUMN: TELEMETRY & CONSTRAINT REPORT */}
        <aside className="surface-card sticky-panel" style={{ padding: 20 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 14,
            }}
          >
            <h2 style={{ fontSize: 16.5, fontWeight: 700 }}>
              Chẩn đoán Ràng buộc & Điện năng
            </h2>
            {evaluating && (
              <span className="mono" style={{ fontSize: 11, color: "var(--ink-muted)" }}>
                Đang tính...
              </span>
            )}
          </div>

          {/* Overall Status Banner */}
          {parts.length === 0 ? (
            <div className="alert-box alert-info" style={{ marginBottom: 16 }}>
              <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>
                Hãy chọn từng linh kiện bên trái hoặc bấm nút{" "}
                <strong>Nạp mẫu chuẩn ~20tr</strong> để bắt đầu kiểm tra tương
                thích.
              </span>
            </div>
          ) : report?.isCompatible ? (
            <div className="alert-box alert-ok" style={{ marginBottom: 16 }}>
              <CheckCircle2 size={17} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Tương thích Phần cứng 100%</strong>
                <div style={{ fontSize: 12.5, marginTop: 2 }}>
                  Không phát hiện xung đột Socket, RAM, công suất nguồn hay kích
                  thước vỏ Case.
                </div>
              </div>
            </div>
          ) : (
            <div className="alert-box alert-error" style={{ marginBottom: 16 }}>
              <XCircle size={17} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>
                  Phát hiện {report?.errors.length || 0} xung đột phần cứng!
                </strong>
                <div style={{ fontSize: 12.5, marginTop: 2 }}>
                  Vui lòng xử lý các lỗi bên dưới trước khi đẩy cấu hình vào giỏ
                  hàng.
                </div>
              </div>
            </div>
          )}

          {/* Wattage & PSU Gauge */}
          {metrics && (
            <div
              style={{
                background: "var(--bg-elevated)",
                border: "1px solid var(--border-hairline)",
                borderRadius: "var(--radius-sm)",
                padding: 14,
                marginBottom: 16,
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  fontSize: 12.5,
                  fontWeight: 600,
                  marginBottom: 6,
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                  <Zap size={14} /> Điện năng tiêu thụ (TDP)
                </span>
                <span className="mono">
                  {metrics.estimatedPowerW}W /{" "}
                  {metrics.selectedPsuW > 0
                    ? `${metrics.selectedPsuW}W PSU`
                    : `Khuyến nghị >= ${metrics.recommendedPsuW}W`}
                </span>
              </div>

              <div className="meter-track">
                <div
                  className="meter-fill"
                  style={{
                    width: `${
                      metrics.selectedPsuW > 0
                        ? Math.min(
                            100,
                            Math.round(
                              (metrics.estimatedPowerW / metrics.selectedPsuW) *
                                100
                            )
                          )
                        : Math.min(100, Math.round(metrics.estimatedPowerW / 8))
                    }%`,
                    background:
                      metrics.selectedPsuW > 0 &&
                      metrics.selectedPsuW < metrics.estimatedPowerW * 1.1
                        ? "var(--status-err)"
                        : metrics.selectedPsuW > 0 &&
                            metrics.selectedPsuW < metrics.recommendedPsuW
                          ? "var(--status-warn)"
                          : "var(--status-ok)",
                  }}
                />
              </div>

              <div
                className="mono"
                style={{
                  fontSize: 11.5,
                  color: "var(--ink-muted)",
                  marginTop: 7,
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 4,
                }}
              >
                <span>CPU TDP: {metrics.cpuTdpW}W</span>
                <span>VGA TDP: {metrics.gpuTdpW}W</span>
                <span>
                  Khe RAM: {metrics.ramModulesUsed}/
                  {metrics.ramSlotsAvailable ?? "—"} ({metrics.totalRamGb}GB)
                </span>
                <span>
                  Khe M.2: {metrics.m2Used}/{metrics.m2Available ?? "—"} · SATA:{" "}
                  {metrics.sataUsed}/{metrics.sataAvailable ?? "—"}
                </span>
              </div>
            </div>
          )}

          {/* Detailed Issues List */}
          {report && report.issues.length > 0 && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 8,
                marginBottom: 16,
                maxHeight: 250,
                overflowY: "auto",
              }}
            >
              {report.issues.map((iss, idx) => (
                <div
                  key={`${iss.code}-${idx}`}
                  className={`alert-box ${
                    iss.severity === "ERROR"
                      ? "alert-error"
                      : iss.severity === "WARNING"
                        ? "alert-warn"
                        : "alert-info"
                  }`}
                  style={{ padding: "9px 11px", fontSize: 12.5 }}
                >
                  {iss.severity === "ERROR" ? (
                    <XCircle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                  ) : iss.severity === "WARNING" ? (
                    <AlertTriangle
                      size={15}
                      style={{ flexShrink: 0, marginTop: 2 }}
                    />
                  ) : (
                    <Info size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                  )}
                  <div>
                    <div className="mono" style={{ fontSize: 10.5, fontWeight: 700 }}>
                      [{iss.severity}] {iss.code}
                    </div>
                    <div>{iss.message}</div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Total Price & Push to Cart */}
          <div
            style={{
              borderTop: "1px solid var(--border-hairline)",
              paddingTop: 14,
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "baseline",
                marginBottom: 14,
              }}
            >
              <span style={{ fontWeight: 600, color: "var(--ink-secondary)" }}>
                Tổng chi phí dự kiến:
              </span>
              <span
                className="mono"
                style={{
                  fontSize: 22,
                  fontWeight: 700,
                  color: "var(--accent-copper)",
                }}
              >
                {formatVnd(metrics?.totalPriceVnd || 0)}
              </span>
            </div>

            <button
              type="button"
              disabled={
                parts.length === 0 ||
                !report?.isCompatible ||
                pushingCart
              }
              onClick={handlePushEntireBuildToCart}
              className="btn btn-primary btn-lg"
              style={{ width: "100%" }}
              id="builder-push-to-cart-btn"
            >
              <ShoppingCart size={17} />
              {pushingCart
                ? "Đang thêm vào giỏ..."
                : !report?.isCompatible
                  ? "Cần xử lý xung đột phần cứng trước"
                  : "Đẩy nguyên bộ vào Giỏ hàng"}
            </button>
          </div>
        </aside>
      </div>

      {/* COMPONENT PICKER MODAL */}
      {pickerCategory && (
        <div
          className="modal-backdrop"
          onClick={() => setPickerCategory(null)}
        >
          <div
            className="modal-panel"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
          >
            <div className="modal-header">
              <div>
                <h3 style={{ fontSize: 17, fontWeight: 700 }}>
                  Chọn {CATEGORY_LABELS_VI[pickerCategory]}
                </h3>
                <p style={{ fontSize: 12.5, color: "var(--ink-muted)" }}>
                  Bật/tắt chế độ &ldquo;Tự lọc linh kiện tương thích&rdquo; để chỉ
                  xem linh kiện khớp hoặc thử nghiệm bắt lỗi xung đột.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-subtle btn-sm"
                onClick={() => setPickerCategory(null)}
              >
                <X size={16} />
              </button>
            </div>

            <div
              style={{
                padding: "12px 22px",
                background: "var(--bg-elevated)",
                borderBottom: "1px solid var(--border-hairline)",
                display: "flex",
                alignItems: "center",
                gap: 14,
                flexWrap: "wrap",
              }}
            >
              <input
                type="search"
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                placeholder="Tìm theo tên, SKU, thông số (DDR5, LGA1700, 750W...)"
                className="input"
                style={{ flex: 1, minWidth: 220 }}
              />

              <label
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={onlyCompatible}
                  onChange={(e) => setOnlyCompatible(e.target.checked)}
                />
                <Filter size={14} />
                Tự động lọc linh kiện tương thích
              </label>

              <label
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  fontSize: 13,
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={inStockOnly}
                  onChange={(e) => setInStockOnly(e.target.checked)}
                />
                Còn hàng SN
              </label>
            </div>

            <div className="modal-body">
              {loadingCandidates ? (
                <div style={{ padding: 24, textAlign: "center" }}>
                  Đang đối chiếu ràng buộc với các linh kiện đã chọn...
                </div>
              ) : filteredCandidates.length === 0 ? (
                <div style={{ padding: 24, textAlign: "center" }}>
                  Không có linh kiện nào khớp bộ lọc. Hãy thử bỏ tích{" "}
                  <strong>Tự động lọc linh kiện tương thích</strong> để xem tất
                  cả SKU và lý do xung đột.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {filteredCandidates.map((cand) => (
                    <div
                      key={cand.id}
                      style={{
                        border: cand.compatible
                          ? "1px solid var(--border-hairline)"
                          : "1px solid var(--status-err-border)",
                        background: cand.compatible
                          ? "var(--bg-surface)"
                          : "#fffafa",
                        borderRadius: "var(--radius-sm)",
                        padding: "12px 15px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 14,
                        flexWrap: "wrap",
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 240 }}>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 8,
                            flexWrap: "wrap",
                          }}
                        >
                          <strong style={{ fontSize: 14 }}>
                            {cand.fullName}
                          </strong>
                          {cand.compatible ? (
                            <span className="badge badge-ok">Tương thích</span>
                          ) : (
                            <span className="badge badge-err">
                              Xung đột ({cand.blockingIssues.length})
                            </span>
                          )}
                          {cand.inStock > 0 ? (
                            <span className="badge badge-neutral">
                              Kho: {cand.inStock} SN
                            </span>
                          ) : (
                            <span className="badge badge-err">Hết hàng (0 SN)</span>
                          )}
                        </div>

                        <div
                          className="mono"
                          style={{
                            fontSize: 11.5,
                            color: "var(--ink-muted)",
                            marginTop: 4,
                          }}
                        >
                          SKU: {cand.sku} ·{" "}
                          {Object.entries(cand.specs)
                            .slice(0, 5)
                            .map(
                              ([k, v]) =>
                                `${k}: ${Array.isArray(v) ? v.join("/") : v}`
                            )
                            .join(" | ")}
                        </div>

                        {!cand.compatible &&
                          cand.blockingIssues.map((bi, idx) => (
                            <div
                              key={idx}
                              style={{
                                color: "var(--status-err)",
                                fontSize: 12,
                                marginTop: 4,
                              }}
                            >
                              • {bi.message}
                            </div>
                          ))}
                      </div>

                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 12,
                        }}
                      >
                        <div
                          className="mono"
                          style={{
                            fontWeight: 700,
                            fontSize: 15,
                            color: "var(--accent-copper)",
                          }}
                        >
                          {formatVnd(cand.price)}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSelectCandidate(cand)}
                          className={`btn btn-sm ${cand.compatible ? "btn-dark" : "btn-outline"}`}
                        >
                          {cand.compatible ? "Chọn" : "Chọn thử lỗi"}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
