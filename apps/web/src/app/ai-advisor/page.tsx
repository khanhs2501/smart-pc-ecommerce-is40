"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bot,
  CheckCircle2,
  Database,
  Send,
  ShoppingCart,
  Sparkles,
  Wrench,
} from "lucide-react";
import { CompatibilityReport } from "@pcforge/shared";
import { apiFetch, formatVnd } from "../../lib/api";
import { useApp } from "../../context/AppContext";

interface AiRecommendedPart {
  variantId: string;
  sku: string;
  name: string;
  category: string;
  price: number;
  quantity: number;
  inStock: number;
}

interface AiAdviseResponse {
  engineMode: "GEMINI_FUNCTION_CALLING" | "LOCAL_CONSTRAINT_SOLVER";
  interactionId?: string;
  parsedIntent: {
    budgetVnd: number | null;
    effectiveBudgetVnd: number;
    profile: string;
    preferredCpuBrand?: string;
  };
  replyMarkdown: string;
  toolTraces: Array<{
    toolName: string;
    args: Record<string, unknown>;
    resultSummary: string;
  }>;
  recommendedBuild: {
    parts: AiRecommendedPart[];
    compatibilityReport: CompatibilityReport;
  };
}

interface ChatTurn {
  id: string;
  userPrompt: string;
  response: AiAdviseResponse;
}

const SAMPLE_PROMPTS = [
  "Build PC chơi game + làm đồ họa tầm 20 triệu",
  "Tư vấn cấu hình PC văn phòng & học tập bền bỉ tầm 10 triệu",
  "Build PC Gaming AMD Ryzen AM5 DDR5 tầm 27 triệu",
  "Build Workstation AI & Render 3D mạnh tầm 45 triệu",
  "Test kiểm thử ngân sách bất khả thi: Build PC Gaming 4 triệu",
];

export default function AiAdvisorPage() {
  const router = useRouter();
  const { user, setBuilderDraft, refreshCartCount, showToast } = useApp();

  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [lastInteractionId, setLastInteractionId] = useState<
    string | undefined
  >(undefined);

  const sendPrompt = async (messageText: string) => {
    const trimmed = messageText.trim();
    if (!trimmed || loading) return;

    setLoading(true);
    setPrompt("");
    try {
      const data = await apiFetch<AiAdviseResponse>("/ai/advise", {
        method: "POST",
        body: JSON.stringify({
          message: trimmed,
          previousInteractionId: lastInteractionId,
        }),
      });

      if (data.interactionId) {
        setLastInteractionId(data.interactionId);
      }

      setTurns((prev) => [
        ...prev,
        {
          id: `${Date.now()}`,
          userPrompt: trimmed,
          response: data,
        },
      ]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Lỗi gọi AI Tư vấn");
    } finally {
      setLoading(false);
    }
  };

  const handleLoadIntoBuilder = (parts: AiRecommendedPart[]) => {
    setBuilderDraft(
      parts.map((p) => ({
        variantId: p.variantId,
        sku: p.sku,
        quantity: p.quantity,
      }))
    );
    showToast("Đã nạp cấu hình AI gợi ý sang Smart PC Builder!");
    router.push("/pc-builder");
  };

  const handlePushBuildToCart = async (parts: AiRecommendedPart[]) => {
    if (!user) {
      showToast("Vui lòng chọn nhanh vai trò 'Khách hàng' hoặc đăng nhập để đặt mua.");
      router.push("/login");
      return;
    }
    try {
      await apiFetch("/cart/pc-build", {
        method: "POST",
        body: JSON.stringify({
          buildName: "Cấu hình AI Tư vấn",
          items: parts.map((p) => ({
            variantId: p.variantId,
            quantity: p.quantity,
          })),
        }),
      });
      await refreshCartCount();
      showToast("Đã thêm trọn bộ cấu hình AI tư vấn vào Giỏ hàng!");
      router.push("/cart");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Lỗi thêm giỏ hàng");
    }
  };

  return (
    <div className="container">
      <div className="section-header">
        <div>
          <h1 className="page-title">
            AI Tư vấn Cấu hình & Linh kiện (Function Calling + Kiểm chứng Ngược)
          </h1>
          <p className="page-subtitle">
            AI truy vấn trực tiếp các mã SKU đang có Serial Number tồn kho thật
            trong PostgreSQL, sau đó chạy ngược qua thuật toán{" "}
            <strong>Smart PC Builder</strong> để đảm bảo tương thích 100% và
            không bịa sản phẩm hay sai giá.
          </p>
        </div>
      </div>

      {/* Quick Prompts */}
      <div
        className="surface-card"
        style={{ padding: 18, marginBottom: 20 }}
      >
        <div
          style={{
            fontSize: 12.5,
            fontWeight: 600,
            color: "var(--ink-secondary)",
            marginBottom: 10,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <Sparkles size={14} />
          Chọn nhanh tình huống thực tế hoặc kiểm thử biên ngân sách:
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {SAMPLE_PROMPTS.map((sp, idx) => (
            <button
              key={idx}
              type="button"
              disabled={loading}
              onClick={() => sendPrompt(sp)}
              className="btn btn-outline btn-sm"
              id={`ai-sample-prompt-${idx}`}
            >
              {sp}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendPrompt(prompt);
          }}
          style={{ display: "flex", gap: 10, marginTop: 14 }}
        >
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Nhập nhu cầu của bạn, ví dụ: Build PC chơi game + làm đồ họa Premiere tầm 22 triệu ưu tiên Intel..."
            className="input"
            id="ai-chat-input"
          />
          <button
            type="submit"
            disabled={loading || !prompt.trim()}
            className="btn btn-primary"
            id="ai-chat-submit"
          >
            <Send size={15} />
            {loading ? "Đang truy vấn kho & kiểm chứng..." : "Tư vấn ngay"}
          </button>
        </form>
      </div>

      {/* Conversation Thread */}
      {turns.length === 0 ? (
        <div
          className="surface-card"
          style={{
            padding: 38,
            textAlign: "center",
            color: "var(--ink-secondary)",
          }}
        >
          <Bot size={40} style={{ marginBottom: 10, opacity: 0.7 }} />
          <div style={{ fontWeight: 600, fontSize: 16 }}>
            Sẵn sàng tư vấn cấu hình theo tồn kho thời gian thực
          </div>
          <p style={{ fontSize: 13.5, color: "var(--ink-muted)", marginTop: 4 }}>
            Bấm vào một câu hỏi mẫu phía trên để xem luồng Function Calling truy
            vấn PostgreSQL và kiểm tra tương thích ngược hoạt động trực tiếp.
          </p>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          {turns.map((turn) => {
            const { response } = turn;
            const build = response.recommendedBuild;
            const metrics = build.compatibilityReport.metrics;

            return (
              <div
                key={turn.id}
                className="surface-card"
                style={{ padding: 22 }}
              >
                {/* User Message */}
                <div
                  style={{
                    paddingBottom: 14,
                    marginBottom: 16,
                    borderBottom: "1px solid var(--border-hairline)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 12,
                    flexWrap: "wrap",
                  }}
                >
                  <div>
                    <span className="badge badge-neutral" style={{ marginRight: 8 }}>
                      Yêu cầu khách hàng
                    </span>
                    <strong style={{ fontSize: 15.5 }}>{turn.userPrompt}</strong>
                  </div>

                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <span className="badge badge-info">
                      {response.engineMode === "GEMINI_FUNCTION_CALLING"
                        ? "Gemini Helium · Live Function Calling"
                        : "Smart DB Constraint Solver (Sandbox)"}
                    </span>
                    {build.compatibilityReport.isCompatible && (
                      <span className="badge badge-ok">
                        <CheckCircle2 size={12} />
                        Smart PC Builder Verified 100%
                      </span>
                    )}
                  </div>
                </div>

                {/* Tool Execution Trace */}
                {response.toolTraces.length > 0 && (
                  <div
                    style={{
                      background: "var(--bg-elevated)",
                      border: "1px solid var(--border-hairline)",
                      borderRadius: "var(--radius-sm)",
                      padding: "10px 14px",
                      marginBottom: 16,
                      fontSize: 12.5,
                    }}
                  >
                    <div
                      style={{
                        fontWeight: 700,
                        marginBottom: 6,
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                      }}
                    >
                      <Database size={13} />
                      Nhật ký Tool Use / Truy vấn CSDL & Kiểm chứng Tương thích:
                    </div>
                    {response.toolTraces.map((tr, i) => (
                      <div
                        key={i}
                        className="mono"
                        style={{
                          fontSize: 11.5,
                          color: "var(--ink-secondary)",
                          marginTop: 3,
                        }}
                      >
                        {i + 1}. <strong>{tr.toolName}</strong> →{" "}
                        {tr.resultSummary}
                      </div>
                    ))}
                  </div>
                )}

                {/* AI Explanation Text */}
                <div
                  style={{
                    whiteSpace: "pre-line",
                    fontSize: 14,
                    lineHeight: 1.65,
                    marginBottom: 18,
                    color: "var(--ink-primary)",
                  }}
                >
                  {response.replyMarkdown}
                </div>

                {/* Verified Hardware Table */}
                {build.parts.length > 0 && (
                  <div>
                    <div className="table-wrap" style={{ marginBottom: 16 }}>
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Hạng mục</th>
                            <th>Tên linh kiện</th>
                            <th>Mã SKU</th>
                            <th>Tồn kho SN</th>
                            <th style={{ textAlign: "right" }}>Đơn giá</th>
                          </tr>
                        </thead>
                        <tbody>
                          {build.parts.map((part) => (
                            <tr key={part.sku}>
                              <td>
                                <span className="badge badge-neutral">
                                  {part.category}
                                </span>
                              </td>
                              <td style={{ fontWeight: 600 }}>{part.name}</td>
                              <td className="mono" style={{ fontSize: 12 }}>
                                {part.sku}
                              </td>
                              <td>
                                <span className="badge badge-ok">
                                  {part.inStock} SN
                                </span>
                              </td>
                              <td
                                className="mono"
                                style={{
                                  textAlign: "right",
                                  fontWeight: 700,
                                }}
                              >
                                {formatVnd(part.price)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr>
                            <td colSpan={3} style={{ padding: "12px" }}>
                              <span
                                className="mono"
                                style={{ fontSize: 12, color: "var(--ink-muted)" }}
                              >
                                Điện tiêu thụ: {metrics.estimatedPowerW}W · Nguồn
                                chọn: {metrics.selectedPsuW}W (Dự phòng +
                                {metrics.psuHeadroomPercent ?? 0}%)
                              </span>
                            </td>
                            <td
                              style={{
                                padding: "12px",
                                fontWeight: 700,
                                textAlign: "right",
                              }}
                            >
                              Tổng cộng:
                            </td>
                            <td
                              className="mono"
                              style={{
                                padding: "12px",
                                fontWeight: 700,
                                fontSize: 16.5,
                                color: "var(--accent-copper)",
                                textAlign: "right",
                              }}
                            >
                              {formatVnd(metrics.totalPriceVnd)}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>

                    <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        onClick={() => handlePushBuildToCart(build.parts)}
                        className="btn btn-primary"
                      >
                        <ShoppingCart size={15} />
                        Thêm trọn bộ vào Giỏ hàng
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLoadIntoBuilder(build.parts)}
                        className="btn btn-dark"
                      >
                        <Wrench size={15} />
                        Mở tùy chỉnh trong Smart PC Builder
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
