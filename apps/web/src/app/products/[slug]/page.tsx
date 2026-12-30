"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Barcode,
  ShieldCheck,
  ShoppingCart,
  Wrench,
} from "lucide-react";
import { apiFetch, formatVnd } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { HardwareVisual } from "@/components/HardwareVisual";

interface SpecAttribute {
  id: string;
  specKey: string;
  specLabel: string;
  specValue: string;
  unit?: string | null;
}

interface ProductVariantDetail {
  id: string;
  sku: string;
  variantName: string;
  price: number;
  compareAtPrice?: number | null;
  warrantyMonths: number;
  inStock: number;
  specAttributes: SpecAttribute[];
}

interface ProductDetail {
  id: string;
  name: string;
  slug: string;
  brand: string;
  shortDesc: string;
  description: string;
  category: {
    code: string;
    name: string;
  };
  variants: ProductVariantDetail[];
}

export default function ProductDetailPage() {
  const params = useParams();
  const router = useRouter();
  const slug = String(params?.slug || "");
  const { user, addToCart, upsertBuilderSlot, showToast } = useApp();

  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string>("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    apiFetch<ProductDetail>(`/catalog/products/${slug}`)
      .then((data) => {
        setProduct(data);
        if (data.variants[0]) {
          setSelectedVariantId(data.variants[0].id);
        }
      })
      .catch((err) => showToast(err.message))
      .finally(() => setLoading(false));
  }, [slug, showToast]);

  if (loading) {
    return (
      <div className="container">
        <div className="surface-card" style={{ padding: 40 }}>
          Đang tải chi tiết linh kiện và bảng thông số chuẩn hóa...
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="container">
        <div className="surface-card" style={{ padding: 40 }}>
          Không tìm thấy sản phẩm.{" "}
          <Link href="/" style={{ color: "var(--accent-copper)" }}>
            Quay về trang chủ
          </Link>
        </div>
      </div>
    );
  }

  const activeVariant =
    product.variants.find((v) => v.id === selectedVariantId) ||
    product.variants[0];

  const handleAddToCart = async () => {
    if (!user) {
      showToast("Vui lòng đăng nhập tài khoản trước khi mua hàng.");
      router.push("/login");
      return;
    }
    try {
      await addToCart(activeVariant.id, 1);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Lỗi thêm giỏ hàng");
    }
  };

  return (
    <div className="container">
      <div style={{ marginBottom: 16 }}>
        <Link
          href="/"
          className="btn btn-subtle btn-sm"
          style={{ display: "inline-flex" }}
        >
          <ArrowLeft size={14} />
          Danh mục linh kiện
        </Link>
      </div>

      <div
        className="surface-card"
        style={{
          padding: 28,
          display: "grid",
          gridTemplateColumns: "0.9fr 1.1fr",
          gap: 28,
        }}
      >
        <div>
          <div
            style={{
              background: "linear-gradient(180deg, #fafaf7 0%, #ededdf 100%)",
              border: "1px solid var(--border-hairline)",
              borderRadius: "var(--radius-md)",
              padding: 40,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 16,
              minHeight: 260,
            }}
          >
            <HardwareVisual category={product.category.code} size={86} />
            <div className="mono" style={{ fontSize: 13, fontWeight: 600 }}>
              {product.category.name} · {product.brand}
            </div>
          </div>

          <div
            style={{
              marginTop: 18,
              padding: 16,
              borderRadius: "var(--radius-sm)",
              background: "var(--bg-elevated)",
              border: "1px solid var(--border-hairline)",
              fontSize: 13,
              display: "flex",
              flexDirection: "column",
              gap: 8,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Barcode size={16} />
              <span>
                Định danh kho vật lý theo từng <strong>Serial Number</strong> khi
                đóng gói xuất kho.
              </span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <ShieldCheck size={16} />
              <span>
                Bảo hành điện tử chính hãng{" "}
                <strong>{activeVariant.warrantyMonths} tháng</strong> (tự động
                kích hoạt khi đơn hoàn tất).
              </span>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div>
            <span className="badge badge-info">
              {product.category.code} · {product.brand}
            </span>
            <h1 className="page-title" style={{ marginTop: 8 }}>
              {product.name}
            </h1>
            <p className="page-subtitle">{product.description}</p>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "14px 16px",
              background: "var(--bg-elevated)",
              borderRadius: "var(--radius-sm)",
              border: "1px solid var(--border-hairline)",
              flexWrap: "wrap",
              gap: 10,
            }}
          >
            <div>
              <div
                className="mono"
                style={{
                  fontSize: 24,
                  fontWeight: 700,
                  color: "var(--accent-copper)",
                }}
              >
                {formatVnd(activeVariant.price)}
              </div>
              <div className="mono" style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                Mã SKU: <strong>{activeVariant.sku}</strong>
              </div>
            </div>
            <div>
              {activeVariant.inStock > 0 ? (
                <span className="badge badge-ok" style={{ fontSize: 13 }}>
                  Còn {activeVariant.inStock} Serial Number khả dụng
                </span>
              ) : (
                <span className="badge badge-err" style={{ fontSize: 13 }}>
                  Tạm hết Serial Number tồn kho
                </span>
              )}
            </div>
          </div>

          {/* SKU Variants */}
          <div>
            <div className="form-label" style={{ marginBottom: 8 }}>
              Chọn cấu hình biến thể SKU ({product.variants.length}):
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {product.variants.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setSelectedVariantId(v.id)}
                  style={{
                    textAlign: "left",
                    padding: "10px 14px",
                    borderRadius: "var(--radius-sm)",
                    border:
                      v.id === activeVariant.id
                        ? "2px solid var(--ink-primary)"
                        : "1px solid var(--border-strong)",
                    background:
                      v.id === activeVariant.id
                        ? "var(--bg-surface)"
                        : "var(--bg-elevated)",
                    cursor: "pointer",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 12,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13.5 }}>
                      {v.variantName}
                    </div>
                    <div
                      className="mono"
                      style={{ fontSize: 11.5, color: "var(--ink-muted)" }}
                    >
                      {v.sku} · Kho: {v.inStock} SN
                    </div>
                  </div>
                  <div className="mono" style={{ fontWeight: 700 }}>
                    {formatVnd(v.price)}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <button
              type="button"
              disabled={activeVariant.inStock <= 0}
              onClick={handleAddToCart}
              className="btn btn-primary btn-lg"
            >
              <ShoppingCart size={17} />
              Thêm vào Giỏ hàng
            </button>
            <button
              type="button"
              onClick={() => {
                upsertBuilderSlot(
                  {
                    variantId: activeVariant.id,
                    sku: activeVariant.sku,
                    quantity: 1,
                  },
                  product.category.code === "STORAGE",
                  product.variants.map((v) => v.sku)
                );
                showToast(`Đã nạp ${activeVariant.sku} vào Smart PC Builder`);
                router.push("/pc-builder");
              }}
              className="btn btn-dark btn-lg"
            >
              <Wrench size={17} />
              Đưa vào Smart PC Builder
            </button>
          </div>

          {/* Normalized Technical Specifications Table */}
          <div style={{ marginTop: 10 }}>
            <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 10 }}>
              Bảng Thông số Kỹ thuật Chuẩn hóa (Normalized Specifications)
            </h2>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Thuộc tính</th>
                    <th>Mã khóa (specKey)</th>
                    <th>Giá trị chuẩn hóa</th>
                  </tr>
                </thead>
                <tbody>
                  {activeVariant.specAttributes.map((attr) => (
                    <tr key={attr.id}>
                      <td style={{ fontWeight: 600 }}>{attr.specLabel}</td>
                      <td className="mono" style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                        {attr.specKey}
                      </td>
                      <td className="mono">
                        {attr.specValue} {attr.unit || ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
