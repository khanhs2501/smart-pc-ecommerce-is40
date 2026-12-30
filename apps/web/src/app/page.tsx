"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Barcode,
  Bot,
  CheckCircle2,
  Search,
  ShieldCheck,
  ShoppingCart,
  Wrench,
} from "lucide-react";
import { apiFetch, formatVnd } from "../lib/api";
import { useApp } from "../context/AppContext";
import { HardwareVisual } from "../components/HardwareVisual";

interface VariantSpec {
  id: string;
  specKey: string;
  specLabel: string;
  specValue: string;
  unit?: string | null;
}

interface ProductVariant {
  id: string;
  sku: string;
  variantName: string;
  price: number;
  compareAtPrice?: number | null;
  warrantyMonths: number;
  inStock: number;
  specsJson: Record<string, unknown>;
  specAttributes: VariantSpec[];
}

interface ProductItem {
  id: string;
  name: string;
  slug: string;
  brand: string;
  shortDesc: string;
  category: {
    code: string;
    name: string;
  };
  variants: ProductVariant[];
}

interface CategoryItem {
  id: string;
  code: string;
  name: string;
  _count?: { products: number };
}

export default function StorefrontPage() {
  const router = useRouter();
  const { user, addToCart, upsertBuilderSlot, showToast } = useApp();

  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>("");
  const [search, setSearch] = useState<string>("");
  const [inStockOnly, setInStockOnly] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedVariantByProduct, setSelectedVariantByProduct] = useState<
    Record<string, string>
  >({});

  useEffect(() => {
    apiFetch<CategoryItem[]>("/catalog/categories")
      .then(setCategories)
      .catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (selectedCategory) params.set("category", selectedCategory);
    if (search.trim()) params.set("search", search.trim());
    if (inStockOnly) params.set("inStockOnly", "true");

    apiFetch<ProductItem[]>(`/catalog/products?${params.toString()}`)
      .then((list) => {
        setProducts(list);
        setSelectedVariantByProduct((prev) => {
          const next = { ...prev };
          for (const p of list) {
            if (!next[p.id] && p.variants[0]) {
              next[p.id] = p.variants[0].id;
            }
          }
          return next;
        });
      })
      .catch((err) => showToast(err.message))
      .finally(() => setLoading(false));
  }, [selectedCategory, search, inStockOnly, showToast]);

  const handleBuyClick = async (variant: ProductVariant) => {
    if (!user) {
      showToast("Vui lòng chọn nhanh vai trò 'Khách hàng' trên thanh trên cùng hoặc đăng nhập để mua hàng.");
      router.push("/login");
      return;
    }
    try {
      await addToCart(variant.id, 1);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không thể thêm vào giỏ");
    }
  };

  const handleAddToBuilder = (product: ProductItem, variant: ProductVariant) => {
    const allSkusInCat = products
      .filter((p) => p.category.code === product.category.code)
      .flatMap((p) => p.variants.map((v) => v.sku));

    upsertBuilderSlot(
      { variantId: variant.id, sku: variant.sku, quantity: 1 },
      product.category.code === "STORAGE",
      allSkusInCat
    );
    showToast(`Đã đưa "${product.name} (${variant.sku})" vào Smart PC Builder`);
    router.push("/pc-builder");
  };

  return (
    <div className="container">
      {/* Hero Banner */}
      <section className="hero-banner">
        <div>
          <div className="hero-eyebrow">
            PRECISION HARDWARE E-COMMERCE · SKU & SERIAL NUMBER ERP
          </div>
          <h1 className="hero-heading">
            Nền tảng Linh kiện Máy tính tích hợp Smart PC Builder & AI Tư vấn
          </h1>
          <p className="hero-lead">
            Quản lý tồn kho thực chiến tới từng mã <strong>Serial Number</strong>,
            tự động kiểm tra 5 nhóm ràng buộc phần cứng (Socket, DDR4/DDR5,
            công suất PSU, kích thước Case/VGA/Tản, khe M.2/SATA) và kích hoạt
            bảo hành điện tử ngay khi giao hàng hoàn tất.
          </p>
          <div className="hero-cta-row">
            <Link
              href="/pc-builder"
              className="btn btn-primary btn-lg"
              id="hero-cta-builder"
            >
              <Wrench size={17} />
              Mở Smart PC Builder
            </Link>
            <Link
              href="/ai-advisor"
              className="btn btn-dark btn-lg"
              id="hero-cta-ai"
            >
              <Bot size={17} />
              Nhờ AI Tư vấn Cấu hình
            </Link>
            <Link
              href="/warranty"
              className="btn btn-outline btn-lg"
              id="hero-cta-warranty"
            >
              <ShieldCheck size={17} />
              Tra cứu E-Warranty
            </Link>
          </div>
        </div>

        <div className="hero-image-frame">
          <img
            src="/hero-workstation.jpg"
            alt="Workstation PC lắp ráp chuẩn kỹ thuật tại PCForge"
          />
        </div>
      </section>

      {/* 4 Core Differentiator Pillars */}
      <section className="pillars-bar" aria-label="Điểm nổi bật hệ thống">
        <div className="pillar-item">
          <div className="pillar-icon">
            <Barcode size={18} />
          </div>
          <div>
            <div className="pillar-title">Quản lý SKU & Serial Number</div>
            <div className="pillar-desc">
              Xuất kho định danh từng thanh RAM, CPU, VGA theo mã SN vật lý.
            </div>
          </div>
        </div>
        <div className="pillar-item">
          <div className="pillar-icon">
            <CheckCircle2 size={18} />
          </div>
          <div>
            <div className="pillar-title">Kiểm tra Ràng buộc Phần cứng</div>
            <div className="pillar-desc">
              Chặn sai Socket, sai chuẩn RAM, thiếu công suất PSU & cấn vỏ Case.
            </div>
          </div>
        </div>
        <div className="pillar-item">
          <div className="pillar-icon">
            <Bot size={18} />
          </div>
          <div>
            <div className="pillar-title">AI Function Calling + Kiểm chứng</div>
            <div className="pillar-desc">
              Truy vấn tồn kho thật, chạy ngược qua bộ luật PC Builder 100%.
            </div>
          </div>
        </div>
        <div className="pillar-item">
          <div className="pillar-icon">
            <ShieldCheck size={18} />
          </div>
          <div>
            <div className="pillar-title">E-Warranty & Ticket Hậu mãi</div>
            <div className="pillar-desc">
              Tự kích hoạt bảo hành theo SN khi giao xong, hỗ trợ RMA xuyên suốt.
            </div>
          </div>
        </div>
      </section>

      {/* Filter & Search Toolbar */}
      <section>
        <div className="filter-bar">
          <div>
            <h2 style={{ fontSize: 20, fontWeight: 700 }}>
              Danh mục Linh kiện & Biến thể SKU
            </h2>
            <p style={{ fontSize: 13.5, color: "var(--ink-muted)" }}>
              Chọn từng biến thể (dung lượng, tốc độ Bus, màu sắc) ngay trên thẻ
              sản phẩm để xem mã SKU và số lượng Serial Number khả dụng.
            </p>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              flexWrap: "wrap",
            }}
          >
            <div style={{ position: "relative", minWidth: 270 }}>
              <Search
                size={15}
                style={{
                  position: "absolute",
                  left: 11,
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "var(--ink-muted)",
                }}
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm tên linh kiện, hãng, mã SKU..."
                className="input"
                style={{ paddingLeft: 34 }}
                id="catalog-search-input"
              />
            </div>

            <label
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                fontSize: 13,
                cursor: "pointer",
                userSelect: "none",
              }}
            >
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => setInStockOnly(e.target.checked)}
                id="catalog-instock-toggle"
              />
              Chỉ hiện SKU còn Serial Number
            </label>
          </div>
        </div>

        {/* Category Pills */}
        <div className="category-pills">
          <button
            type="button"
            onClick={() => setSelectedCategory("")}
            className={`cat-pill ${selectedCategory === "" ? "active" : ""}`}
            id="cat-filter-all"
          >
            Tất cả linh kiện
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.code)}
              className={`cat-pill ${selectedCategory === cat.code ? "active" : ""}`}
              id={`cat-filter-${cat.code.toLowerCase()}`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {loading ? (
          <div
            className="surface-card"
            style={{ padding: 40, textAlign: "center", color: "var(--ink-muted)" }}
          >
            Đang tải dữ liệu sản phẩm và tồn kho Serial Number từ PostgreSQL...
          </div>
        ) : products.length === 0 ? (
          <div
            className="surface-card"
            style={{ padding: 40, textAlign: "center", color: "var(--ink-muted)" }}
          >
            Không tìm thấy linh kiện phù hợp với bộ lọc hiện tại.
          </div>
        ) : (
          <div className="product-grid">
            {products.map((product) => {
              const activeVariant =
                product.variants.find(
                  (v) => v.id === selectedVariantByProduct[product.id]
                ) || product.variants[0];

              return (
                <article key={product.id} className="product-card">
                  <div className="product-visual-box">
                    <div>
                      <span className="badge badge-neutral" style={{ marginBottom: 6 }}>
                        {product.category.code} · {product.brand}
                      </span>
                      <div
                        className="mono"
                        style={{
                          fontSize: 11.5,
                          color: "var(--ink-muted)",
                          marginTop: 4,
                        }}
                      >
                        SKU: <strong>{activeVariant.sku}</strong>
                      </div>
                      <div style={{ marginTop: 6 }}>
                        {activeVariant.inStock > 0 ? (
                          <span className="badge badge-ok">
                            Sẵn kho: {activeVariant.inStock} SN
                          </span>
                        ) : (
                          <span className="badge badge-err">
                            Hết hàng (0 SN)
                          </span>
                        )}
                      </div>
                    </div>
                    <div
                      style={{
                        color: "var(--ink-primary)",
                        opacity: 0.78,
                        paddingRight: 6,
                      }}
                    >
                      <HardwareVisual category={product.category.code} size={44} />
                    </div>
                  </div>

                  <div className="product-body">
                    <Link
                      href={`/products/${product.slug}`}
                      className="product-title"
                    >
                      {product.name}
                    </Link>

                    <p
                      style={{
                        fontSize: 12.5,
                        color: "var(--ink-secondary)",
                        lineHeight: 1.45,
                      }}
                    >
                      {product.shortDesc}
                    </p>

                    {/* Variant Selector */}
                    {product.variants.length > 1 ? (
                      <div>
                        <div
                          style={{
                            fontSize: 11.5,
                            fontWeight: 600,
                            color: "var(--ink-muted)",
                            marginBottom: 5,
                          }}
                        >
                          Chọn biến thể ({product.variants.length} SKU):
                        </div>
                        <div className="variant-selector-wrap">
                          {product.variants.map((v) => (
                            <button
                              key={v.id}
                              type="button"
                              onClick={() =>
                                setSelectedVariantByProduct((prev) => ({
                                  ...prev,
                                  [product.id]: v.id,
                                }))
                              }
                              className={`variant-chip ${v.id === activeVariant.id ? "active" : ""}`}
                              title={v.variantName}
                            >
                              {v.variantName}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div
                        style={{
                          fontSize: 12,
                          color: "var(--ink-muted)",
                          background: "var(--bg-elevated)",
                          padding: "4px 8px",
                          borderRadius: 5,
                          border: "1px solid var(--border-hairline)",
                        }}
                      >
                        Phiên bản: {activeVariant.variantName}
                      </div>
                    )}

                    <div className="price-row">
                      <div>
                        <div className="price-current">
                          {formatVnd(activeVariant.price)}
                        </div>
                        {activeVariant.compareAtPrice && (
                          <div className="price-old">
                            {formatVnd(activeVariant.compareAtPrice)}
                          </div>
                        )}
                      </div>
                      <span
                        className="mono"
                        style={{ fontSize: 11.5, color: "var(--ink-muted)" }}
                      >
                        BH {activeVariant.warrantyMonths}T
                      </span>
                    </div>

                    <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                      <button
                        type="button"
                        disabled={activeVariant.inStock <= 0}
                        onClick={() => handleBuyClick(activeVariant)}
                        className="btn btn-primary btn-sm"
                        style={{ flex: 1 }}
                      >
                        <ShoppingCart size={14} />
                        Thêm giỏ
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleAddToBuilder(product, activeVariant)
                        }
                        className="btn btn-outline btn-sm"
                        title="Đưa linh kiện này vào Smart PC Builder"
                      >
                        <Wrench size={14} />
                        Build PC
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
