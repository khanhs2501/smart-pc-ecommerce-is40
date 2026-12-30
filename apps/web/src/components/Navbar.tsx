"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Cpu,
  ShoppingCart,
  Wrench,
  Bot,
  ShieldCheck,
  PackageCheck,
  LifeBuoy,
  LayoutGrid,
  LogOut,
  UserCheck,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import { ROLE_LABELS_VI } from "../lib/api";

const DEMO_ACCOUNTS = [
  {
    label: "Khách hàng",
    email: "khachhang@pcforge.vn",
    role: "CUSTOMER",
  },
  {
    label: "Kho / Kỹ thuật",
    email: "warehouse@pcforge.vn",
    role: "WAREHOUSE_TECH",
  },
  {
    label: "CSKH / Bán hàng",
    email: "support@pcforge.vn",
    role: "SUPPORT_SALES",
  },
  {
    label: "Admin",
    email: "admin@pcforge.vn",
    role: "ADMIN",
  },
];

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, cartCount, loginWithCredentials, logout, showToast } = useApp();
  const [switchingRole, setSwitchingRole] = useState(false);

  const handleQuickDemoSwitch = async (email: string, role: string) => {
    setSwitchingRole(true);
    try {
      await loginWithCredentials(email, "Password@123");
      if (role !== "CUSTOMER" && pathname === "/login") {
        router.push("/workspace");
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Lỗi chuyển tài khoản");
    } finally {
      setSwitchingRole(false);
    }
  };

  const isStaff =
    user &&
    ["ADMIN", "WAREHOUSE_TECH", "SUPPORT_SALES"].includes(user.role);

  return (
    <>
      <div className="demo-strip">
        <div className="demo-strip-inner">
          <div>
            <strong>Đề tài 40 (IS)</strong> — Chuyển nhanh 4 vai trò RBAC để kiểm
            thử nghiệp vụ (Mật khẩu chung:{" "}
            <span className="mono">Password@123</span>):
          </div>
          <div className="demo-role-pills">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.role}
                type="button"
                disabled={switchingRole}
                onClick={() => handleQuickDemoSwitch(acc.email, acc.role)}
                className={`demo-role-btn ${user?.role === acc.role ? "active" : ""}`}
                id={`quick-role-${acc.role.toLowerCase()}`}
              >
                {acc.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <header className="site-header">
        <div className="header-inner">
          <Link href="/" className="brand-mark" id="nav-brand-logo">
            <span className="brand-icon-box">
              <Cpu size={19} />
            </span>
            <span>
              PCForge IS-40
              <span className="brand-sub">SKU · Serial Number · AI Builder</span>
            </span>
          </Link>

          <nav className="nav-links" aria-label="Điều hướng chính">
            <Link
              href="/"
              className={`nav-link ${pathname === "/" ? "active" : ""}`}
              id="nav-storefront"
            >
              Linh kiện
            </Link>
            <Link
              href="/pc-builder"
              className={`nav-link ${pathname === "/pc-builder" ? "active" : ""}`}
              id="nav-pc-builder"
            >
              <Wrench size={15} />
              Smart PC Builder
            </Link>
            <Link
              href="/ai-advisor"
              className={`nav-link ${pathname === "/ai-advisor" ? "active" : ""}`}
              id="nav-ai-advisor"
            >
              <Bot size={15} />
              AI Tư vấn
            </Link>
            <Link
              href="/warranty"
              className={`nav-link ${pathname === "/warranty" ? "active" : ""}`}
              id="nav-warranty"
            >
              <ShieldCheck size={15} />
              E-Warranty
            </Link>
            <Link
              href="/orders"
              className={`nav-link ${pathname === "/orders" ? "active" : ""}`}
              id="nav-orders"
            >
              <PackageCheck size={15} />
              Đơn hàng
            </Link>
            <Link
              href="/tickets"
              className={`nav-link ${pathname === "/tickets" ? "active" : ""}`}
              id="nav-tickets"
            >
              <LifeBuoy size={15} />
              Ticket
            </Link>
            {isStaff && (
              <Link
                href="/workspace"
                className={`nav-link staff-link ${pathname === "/workspace" ? "active" : ""}`}
                id="nav-workspace"
              >
                <LayoutGrid size={15} />
                Điều hành ({ROLE_LABELS_VI[user.role]})
              </Link>
            )}
          </nav>

          <div className="header-actions">
            <Link href="/cart" className="cart-pill" id="nav-cart-btn">
              <ShoppingCart size={16} />
              <span>Giỏ hàng</span>
              <span className="cart-count-badge">{cartCount}</span>
            </Link>

            {user ? (
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span
                  className="badge badge-neutral"
                  title={user.email}
                  style={{ padding: "6px 10px" }}
                >
                  <UserCheck size={13} />
                  {user.fullName.split("(")[0].trim()}
                </span>
                <button
                  type="button"
                  onClick={logout}
                  className="btn btn-outline btn-sm"
                  title="Đăng xuất"
                  id="nav-logout-btn"
                >
                  <LogOut size={14} />
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                className="btn btn-dark btn-sm"
                id="nav-login-btn"
              >
                Đăng nhập
              </Link>
            )}
          </div>
        </div>
      </header>
    </>
  );
}
