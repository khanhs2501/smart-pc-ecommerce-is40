"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { LifeBuoy, MessageSquarePlus, Send } from "lucide-react";
import {
  ROLE_LABELS_VI,
  TICKET_STATUS_VI,
  apiFetch,
  formatDateTimeVi,
} from "../../lib/api";
import { useApp } from "../../context/AppContext";

interface TicketItem {
  id: string;
  ticketCode: string;
  category: "TECHNICAL" | "WARRANTY_RMA" | "ORDER_ISSUE" | "COMPLAINT";
  priority: "LOW" | "MEDIUM" | "HIGH";
  subject: string;
  serialNumber?: string | null;
  status: "NEW" | "IN_PROGRESS" | "CLOSED";
  createdAt: string;
  order?: { orderCode: string } | null;
  messages: Array<{
    id: string;
    message: string;
    isStaffReply: boolean;
    createdAt: string;
    sender: { fullName: string; role: string };
  }>;
}

function TicketsContent() {
  const searchParams = useSearchParams();
  const { user, showToast } = useApp();

  const [tickets, setTickets] = useState<TicketItem[]>([]);
  const [selectedTicketId, setSelectedTicketId] = useState<string>("");
  const [loading, setLoading] = useState(true);

  // Create Ticket Form
  const [category, setCategory] = useState<
    "TECHNICAL" | "WARRANTY_RMA" | "ORDER_ISSUE" | "COMPLAINT"
  >(searchParams.get("serialNumber") ? "WARRANTY_RMA" : "TECHNICAL");
  const [subject, setSubject] = useState("");
  const [orderCode, setOrderCode] = useState(
    searchParams.get("orderCode") || ""
  );
  const [serialNumber, setSerialNumber] = useState(
    searchParams.get("serialNumber") || ""
  );
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Reply box
  const [replyText, setReplyText] = useState("");

  const loadTickets = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const list = await apiFetch<TicketItem[]>("/tickets/my");
      setTickets(list);
      setSelectedTicketId((prev) => prev || list[0]?.id || "");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Lỗi tải Ticket");
    } finally {
      setLoading(false);
    }
  }, [user, showToast]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const created = await apiFetch<TicketItem>("/tickets", {
        method: "POST",
        body: JSON.stringify({
          category,
          subject,
          message,
          orderCode: orderCode || undefined,
          serialNumber: serialNumber || undefined,
        }),
      });
      showToast(`Đã gửi phiếu hỗ trợ ${created.ticketCode}!`);
      setSubject("");
      setMessage("");
      await loadTickets();
      setSelectedTicketId(created.id);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không thể tạo Ticket");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReply = async (ticketId: string) => {
    if (!replyText.trim()) return;
    try {
      await apiFetch(`/tickets/${ticketId}/messages`, {
        method: "POST",
        body: JSON.stringify({ message: replyText }),
      });
      setReplyText("");
      await loadTickets();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không thể gửi tin nhắn");
    }
  };

  if (!user) {
    return (
      <div className="container">
        <div
          className="surface-card"
          style={{ padding: 40, textAlign: "center" }}
        >
          <LifeBuoy size={38} style={{ marginBottom: 10, opacity: 0.7 }} />
          <h1 style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>
            Đăng nhập để Gửi & Theo dõi Phiếu Hỗ trợ (Ticket)
          </h1>
          <p style={{ color: "var(--ink-secondary)", marginBottom: 16 }}>
            Chọn nhanh vai trò <strong>Khách hàng</strong> trên thanh công cụ
            đen đầu trang để xem ngay phiếu Ticket mẫu đính kèm Serial Number
            VGA.
          </p>
          <Link href="/login" className="btn btn-primary">
            Đăng nhập
          </Link>
        </div>
      </div>
    );
  }

  const activeTicket =
    tickets.find((t) => t.id === selectedTicketId) || tickets[0];

  return (
    <div className="container">
      <div className="section-header">
        <div>
          <h1 className="page-title">
            Trung tâm Hỗ trợ Kỹ thuật & Bảo hành (Support Ticket)
          </h1>
          <p className="page-subtitle">
            Gửi yêu cầu hỗ trợ kỹ thuật, khiếu nại hoặc đăng ký bảo hành RMA
            đính kèm Mã đơn hàng và Serial Number. Theo dõi luồng xử lý:{" "}
            <strong>Mới → Đang xử lý → Đã đóng</strong>.
          </p>
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "380px 1fr",
          gap: 22,
          alignItems: "start",
        }}
      >
        {/* Create New Ticket Form */}
        <form
          onSubmit={handleCreateTicket}
          className="surface-card"
          style={{
            padding: 20,
            display: "flex",
            flexDirection: "column",
            gap: 12,
          }}
        >
          <h2
            style={{
              fontSize: 16,
              fontWeight: 700,
              display: "flex",
              alignItems: "center",
              gap: 7,
            }}
          >
            <MessageSquarePlus size={17} />
            Tạo Phiếu Yêu cầu Mới
          </h2>

          <div className="form-group">
            <label className="form-label">Phân loại yêu cầu</label>
            <select
              value={category}
              onChange={(e) =>
                setCategory(e.target.value as typeof category)
              }
              className="select"
            >
              <option value="TECHNICAL">Hỗ trợ Kỹ thuật / Tương thích</option>
              <option value="WARRANTY_RMA">Yêu cầu Bảo hành (RMA)</option>
              <option value="ORDER_ISSUE">Vấn đề Đơn hàng / Giao nhận</option>
              <option value="COMPLAINT">Khiếu nại dịch vụ</option>
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Mã đơn hàng (Tùy chọn)</label>
            <input
              type="text"
              value={orderCode}
              onChange={(e) => setOrderCode(e.target.value)}
              placeholder="VD: ORD-20261218-1001"
              className="input mono"
            />
          </div>

          <div className="form-group">
            <label className="form-label">Serial Number linh kiện (Tùy chọn)</label>
            <input
              type="text"
              value={serialNumber}
              onChange={(e) => setSerialNumber(e.target.value)}
              placeholder="VD: SN-VGAR4060B-0001"
              className="input mono"
            />
          </div>

          <div className="form-group">
            <label className="form-label">Tiêu đề *</label>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Mô tả ngắn vấn đề cần hỗ trợ..."
              className="input"
              id="ticket-subject-input"
            />
          </div>

          <div className="form-group">
            <label className="form-label">Nội dung chi tiết *</label>
            <textarea
              rows={3}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Mô tả triệu chứng lỗi, mã màn hình xanh hoặc yêu cầu hỗ trợ..."
              className="textarea"
              id="ticket-message-input"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="btn btn-primary"
            id="ticket-submit-btn"
          >
            <Send size={15} />
            {submitting ? "Đang gửi phiếu..." : "Gửi Phiếu Hỗ trợ"}
          </button>
        </form>

        {/* Ticket List & Conversation Thread */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {loading ? (
            <div className="surface-card" style={{ padding: 30 }}>
              Đang tải danh sách Ticket...
            </div>
          ) : tickets.length === 0 ? (
            <div className="surface-card" style={{ padding: 36 }}>
              Bạn chưa có phiếu hỗ trợ nào.
            </div>
          ) : (
            <>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {tickets.map((t) => {
                  const st = TICKET_STATUS_VI[t.status];
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedTicketId(t.id)}
                      className={`btn btn-sm ${
                        activeTicket?.id === t.id ? "btn-dark" : "btn-outline"
                      }`}
                    >
                      <span className="mono">{t.ticketCode}</span>
                      <span className={`badge ${st.badge}`}>{st.label}</span>
                    </button>
                  );
                })}
              </div>

              {activeTicket && (
                <div className="surface-card" style={{ padding: 22 }}>
                  <div
                    style={{
                      paddingBottom: 14,
                      marginBottom: 16,
                      borderBottom: "1px solid var(--border-hairline)",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 8,
                        flexWrap: "wrap",
                      }}
                    >
                      <span className="mono" style={{ fontWeight: 700 }}>
                        {activeTicket.ticketCode} · {activeTicket.category}
                      </span>
                      <span
                        className={`badge ${
                          TICKET_STATUS_VI[activeTicket.status].badge
                        }`}
                      >
                        {TICKET_STATUS_VI[activeTicket.status].label}
                      </span>
                    </div>
                    <h2 style={{ fontSize: 18, fontWeight: 700, marginTop: 6 }}>
                      {activeTicket.subject}
                    </h2>
                    <div
                      className="mono"
                      style={{
                        fontSize: 12,
                        color: "var(--ink-muted)",
                        marginTop: 4,
                      }}
                    >
                      {activeTicket.order?.orderCode
                        ? `Đơn hàng: ${activeTicket.order.orderCode} · `
                        : ""}
                      {activeTicket.serialNumber
                        ? `Serial Number: ${activeTicket.serialNumber} · `
                        : ""}
                      Tạo lúc: {formatDateTimeVi(activeTicket.createdAt)}
                    </div>
                  </div>

                  {/* Messages */}
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 12,
                      marginBottom: 16,
                    }}
                  >
                    {activeTicket.messages.map((m) => (
                      <div
                        key={m.id}
                        style={{
                          padding: "12px 15px",
                          borderRadius: "var(--radius-sm)",
                          background: m.isStaffReply
                            ? "var(--tech-blue-soft)"
                            : "var(--bg-elevated)",
                          border: m.isStaffReply
                            ? "1px solid #bfdbfe"
                            : "1px solid var(--border-hairline)",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            fontSize: 12,
                            marginBottom: 4,
                          }}
                        >
                          <strong>
                            {m.sender.fullName} (
                            {ROLE_LABELS_VI[m.sender.role] || m.sender.role})
                          </strong>
                          <span style={{ color: "var(--ink-muted)" }}>
                            {formatDateTimeVi(m.createdAt)}
                          </span>
                        </div>
                        <div style={{ fontSize: 13.5, whiteSpace: "pre-line" }}>
                          {m.message}
                        </div>
                      </div>
                    ))}
                  </div>

                  {activeTicket.status !== "CLOSED" ? (
                    <div style={{ display: "flex", gap: 10 }}>
                      <input
                        type="text"
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder="Nhập phản hồi bổ sung cho nhân viên hỗ trợ..."
                        className="input"
                      />
                      <button
                        type="button"
                        onClick={() => handleReply(activeTicket.id)}
                        className="btn btn-dark"
                      >
                        Gửi phản hồi
                      </button>
                    </div>
                  ) : (
                    <div className="alert-box alert-ok">
                      Phiếu hỗ trợ này đã được xử lý hoàn tất và đóng lại.
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function TicketsPage() {
  return (
    <Suspense
      fallback={
        <div className="container">
          <div className="surface-card" style={{ padding: 36 }}>
            Đang tải hệ thống Ticket...
          </div>
        </div>
      }
    >
      <TicketsContent />
    </Suspense>
  );
}
