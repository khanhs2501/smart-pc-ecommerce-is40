import type { Metadata } from "next";
import "./globals.css";
import { AppProvider } from "../context/AppContext";
import { Navbar } from "../components/Navbar";

export const metadata: Metadata = {
  title: "PCForge IS-40 | Hệ thống TMĐT Linh kiện Máy tính, Smart PC Builder & AI Tư vấn",
  description:
    "Đề tài số 40 chuyên ngành Hệ thống thông tin (IS): Thương mại điện tử linh kiện máy tính quản lý theo SKU & Serial Number, Smart PC Builder kiểm tra tương thích phần cứng, AI tư vấn cấu hình, E-Warranty và Ticket.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi">
      <body>
        <AppProvider>
          <Navbar />
          <main className="page-main">{children}</main>
          <footer
            style={{
              borderTop: "1px solid var(--border-hairline)",
              background: "var(--bg-surface)",
              padding: "24px 0",
              fontSize: "13px",
              color: "var(--ink-muted)",
            }}
          >
            <div
              className="container"
              style={{
                display: "flex",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 12,
              }}
            >
              <div>
                <strong>PCForge Vietnam — Đề tài số 40 (Hệ Đại học - Chuyên ngành IS)</strong>{" "}
                · GVHD: Ngô Hữu Dũng
              </div>
              <div className="mono">
                SKU & Serial Number · Smart PC Builder · Gemini Function Calling · VNPay/PayOS · E-Warranty
              </div>
            </div>
          </footer>
        </AppProvider>
      </body>
    </html>
  );
}
