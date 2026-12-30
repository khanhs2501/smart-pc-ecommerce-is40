"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Shield, UserPlus } from "lucide-react";
import { useApp } from "../../context/AppContext";

const RBAC_DEMO_ROLES = [
  {
    role: "CUSTOMER",
    title: "Khách hàng (Customer)",
    email: "khachhang@pcforge.vn",
    perms:
      "Mua hàng, Smart PC Builder, AI Tư vấn, Thanh toán VNPay/PayOS, Tra cứu E-Warranty & gửi Ticket",
  },
  {
    role: "WAREHOUSE_TECH",
    title: "Nhân viên Kho & Kỹ thuật",
    email: "warehouse@pcforge.vn",
    perms:
      "Nhập lô Serial Number vào kho, Đóng gói & gán mã SN cho đơn hàng, Kiểm tra & duyệt Bảo hành RMA",
  },
  {
    role: "SUPPORT_SALES",
    title: "Nhân viên CSKH & Bán hàng",
    email: "support@pcforge.vn",
    perms:
      "Duyệt đơn hàng, xác nhận giao hàng (kích hoạt E-Warranty tự động), tiếp nhận & phản hồi Ticket",
  },
  {
    role: "ADMIN",
    title: "Quản trị viên (Admin)",
    email: "admin@pcforge.vn",
    perms:
      "Toàn quyền hệ thống, CRUD danh mục/sản phẩm/SKU, phân quyền nhân sự RBAC, xem thống kê doanh thu",
  },
];

export default function LoginRegisterPage() {
  const router = useRouter();
  const { loginWithCredentials, registerAccount, showToast } = useApp();

  const [tab, setTab] = useState<"LOGIN" | "REGISTER">("LOGIN");
  const [email, setEmail] = useState("khachhang@pcforge.vn");
  const [password, setPassword] = useState("Password@123");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (tab === "LOGIN") {
        const u = await loginWithCredentials(email, password);
        router.push(u.role === "CUSTOMER" ? "/" : "/workspace");
      } else {
        await registerAccount({
          email,
          password,
          fullName,
          phone,
          address,
        });
        router.push("/");
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Lỗi xác thực");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container">
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1.15fr",
          gap: 24,
          maxWidth: 980,
          margin: "0 auto",
        }}
      >
        {/* Login / Register Card */}
        <div className="surface-card" style={{ padding: 26 }}>
          <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>
            <button
              type="button"
              onClick={() => setTab("LOGIN")}
              className={`btn btn-sm ${tab === "LOGIN" ? "btn-dark" : "btn-subtle"}`}
              style={{ flex: 1 }}
            >
              <KeyRound size={14} />
              Đăng nhập JWT
            </button>
            <button
              type="button"
              onClick={() => setTab("REGISTER")}
              className={`btn btn-sm ${tab === "REGISTER" ? "btn-dark" : "btn-subtle"}`}
              style={{ flex: 1 }}
            >
              <UserPlus size={14} />
              Đăng ký Khách hàng
            </button>
          </div>

          <form
            onSubmit={handleSubmit}
            style={{ display: "flex", flexDirection: "column", gap: 14 }}
          >
            {tab === "REGISTER" && (
              <div className="form-group">
                <label className="form-label">Họ và tên *</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Nguyễn Văn A"
                  className="input"
                />
              </div>
            )}

            <div className="form-group">
              <label className="form-label">Email *</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input"
                id="auth-email-input"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Mật khẩu *</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input"
                id="auth-password-input"
              />
            </div>

            {tab === "REGISTER" && (
              <>
                <div className="form-group">
                  <label className="form-label">Số điện thoại</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="input"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Địa chỉ giao hàng</label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="input"
                  />
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="btn btn-primary btn-lg"
              style={{ marginTop: 4 }}
              id="auth-submit-btn"
            >
              {submitting
                ? "Đang xác thực..."
                : tab === "LOGIN"
                  ? "Đăng nhập (Cấp Access + Refresh Token)"
                  : "Tạo tài khoản"}
            </button>
          </form>
        </div>

        {/* RBAC Quick Demo Accounts */}
        <div className="surface-card" style={{ padding: 26 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              marginBottom: 8,
            }}
          >
            <Shield size={19} />
            <h2 style={{ fontSize: 17.5, fontWeight: 700 }}>
              Ma trận Phân quyền RBAC (Tài khoản Demo Đồ án)
            </h2>
          </div>
          <p
            style={{
              fontSize: 13,
              color: "var(--ink-secondary)",
              marginBottom: 16,
            }}
          >
            Bấm vào bất kỳ thẻ vai trò nào bên dưới để tự động đăng nhập và kiểm
            thử phân quyền API (mật khẩu chung:{" "}
            <strong className="mono">Password@123</strong>).
          </p>

          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {RBAC_DEMO_ROLES.map((item) => (
              <div
                key={item.role}
                style={{
                  padding: "12px 14px",
                  borderRadius: "var(--radius-sm)",
                  border: "1px solid var(--border-hairline)",
                  background: "var(--bg-elevated)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>
                    {item.title}
                  </div>
                  <div
                    className="mono"
                    style={{ fontSize: 11.5, color: "var(--accent-copper)" }}
                  >
                    {item.email}
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: "var(--ink-secondary)",
                      marginTop: 3,
                    }}
                  >
                    {item.perms}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    setSubmitting(true);
                    try {
                      const u = await loginWithCredentials(
                        item.email,
                        "Password@123"
                      );
                      router.push(u.role === "CUSTOMER" ? "/" : "/workspace");
                    } catch (err) {
                      showToast(
                        err instanceof Error ? err.message : "Lỗi đăng nhập"
                      );
                    } finally {
                      setSubmitting(false);
                    }
                  }}
                  className="btn btn-dark btn-sm"
                >
                  Đăng nhập
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
