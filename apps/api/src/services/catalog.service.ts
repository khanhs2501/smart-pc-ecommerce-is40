import { ComponentCategory, Prisma, SerialStatus } from "@prisma/client";
import { prisma } from "../prisma";
import { AppError } from "../middleware/error";

const SPEC_LABELS: Record<string, { label: string; unit?: string }> = {
  socket: { label: "Socket CPU" },
  generation: { label: "Thế hệ CPU" },
  cores: { label: "Số nhân" },
  threads: { label: "Số luồng" },
  baseClockGhz: { label: "Xung nhịp cơ bản", unit: "GHz" },
  boostClockGhz: { label: "Xung nhịp tối đa", unit: "GHz" },
  tdpW: { label: "Công suất tiêu thụ (TDP)", unit: "W" },
  chipset: { label: "Chipset" },
  formFactor: { label: "Kích thước chuẩn (Form Factor)" },
  ramType: { label: "Chuẩn RAM" },
  ramSlots: { label: "Số khe cắm RAM" },
  maxRamGb: { label: "Dung lượng RAM tối đa", unit: "GB" },
  maxRamBusMhz: { label: "Bus RAM hỗ trợ tối đa", unit: "MHz" },
  m2Slots: { label: "Số khe M.2 NVMe" },
  sataPorts: { label: "Số cổng SATA" },
  capacityGb: { label: "Dung lượng", unit: "GB" },
  modules: { label: "Số thanh trong Kit" },
  busMhz: { label: "Tốc độ Bus", unit: "MHz" },
  color: { label: "Màu sắc" },
  vramGb: { label: "Bộ nhớ VRAM", unit: "GB" },
  recommendedPsuW: { label: "Nguồn khuyến nghị", unit: "W" },
  lengthMm: { label: "Chiều dài VGA", unit: "mm" },
  powerConnector: { label: "Chuẩn nguồn phụ" },
  wattageW: { label: "Công suất thực", unit: "W" },
  efficiency: { label: "Chứng nhận hiệu suất" },
  modular: { label: "Kiểu cáp nguồn" },
  maxGpuLengthMm: { label: "Hỗ trợ VGA dài tối đa", unit: "mm" },
  maxCoolerHeightMm: { label: "Hỗ trợ tản khí cao tối đa", unit: "mm" },
  maxRadiatorMm: { label: "Hỗ trợ Radiator tối đa", unit: "mm" },
  interface: { label: "Chuẩn giao tiếp" },
  readMbPs: { label: "Tốc độ đọc", unit: "MB/s" },
  writeMbPs: { label: "Tốc độ ghi", unit: "MB/s" },
  coolerType: { label: "Loại tản nhiệt" },
  heightMm: { label: "Chiều cao tản nhiệt", unit: "mm" },
  radiatorSizeMm: { label: "Kích thước Radiator", unit: "mm" },
  maxTdpW: { label: "Khả năng giải nhiệt tối đa", unit: "W" },
};

export function extractNormalizedSpecRows(
  specsJson: Record<string, unknown>
): Array<{
  specKey: string;
  specLabel: string;
  specValue: string;
  numericValue?: number;
  unit?: string;
}> {
  const rows: Array<{
    specKey: string;
    specLabel: string;
    specValue: string;
    numericValue?: number;
    unit?: string;
  }> = [];

  for (const [key, val] of Object.entries(specsJson || {})) {
    if (val === undefined || val === null || val === "") continue;
    const meta = SPEC_LABELS[key] || { label: key };
    const stringVal = Array.isArray(val) ? val.join(", ") : String(val);
    const numVal =
      typeof val === "number" && Number.isFinite(val) ? val : undefined;

    rows.push({
      specKey: key,
      specLabel: meta.label,
      specValue: stringVal,
      numericValue: numVal,
      unit: meta.unit,
    });
  }
  return rows;
}

export const catalogService = {
  async listCategories() {
    const categories = await prisma.category.findMany({
      orderBy: { sortOrder: "asc" },
      include: {
        _count: {
          select: { products: true },
        },
      },
    });
    return categories;
  },

  async getStockCountMap(variantIds?: string[]): Promise<Map<string, number>> {
    const grouped = await prisma.inventoryItem.groupBy({
      by: ["variantId"],
      where: {
        status: SerialStatus.IN_STOCK,
        ...(variantIds ? { variantId: { in: variantIds } } : {}),
      },
      _count: { _all: true },
    });

    const map = new Map<string, number>();
    for (const row of grouped) {
      map.set(row.variantId, row._count._all);
    }
    return map;
  },

  async listProducts(filters: {
    category?: ComponentCategory;
    brand?: string;
    search?: string;
    minPrice?: number;
    maxPrice?: number;
    inStockOnly?: boolean;
  }) {
    const where: Prisma.ProductWhereInput = {
      isActive: true,
      ...(filters.category
        ? { category: { code: filters.category } }
        : {}),
      ...(filters.brand
        ? { brand: { equals: filters.brand, mode: "insensitive" } }
        : {}),
      ...(filters.search
        ? {
            OR: [
              { name: { contains: filters.search, mode: "insensitive" } },
              { brand: { contains: filters.search, mode: "insensitive" } },
              { shortDesc: { contains: filters.search, mode: "insensitive" } },
              {
                variants: {
                  some: {
                    OR: [
                      {
                        sku: {
                          contains: filters.search,
                          mode: "insensitive",
                        },
                      },
                      {
                        variantName: {
                          contains: filters.search,
                          mode: "insensitive",
                        },
                      },
                    ],
                  },
                },
              },
            ],
          }
        : {}),
    };

    const products = await prisma.product.findMany({
      where,
      orderBy: [{ category: { sortOrder: "asc" } }, { createdAt: "asc" }],
      include: {
        category: true,
        variants: {
          where: {
            isActive: true,
            ...(typeof filters.minPrice === "number" ||
            typeof filters.maxPrice === "number"
              ? {
                  price: {
                    ...(typeof filters.minPrice === "number"
                      ? { gte: filters.minPrice }
                      : {}),
                    ...(typeof filters.maxPrice === "number"
                      ? { lte: filters.maxPrice }
                      : {}),
                  },
                }
              : {}),
          },
          orderBy: { price: "asc" },
          include: {
            specAttributes: true,
          },
        },
      },
    });

    const allVariantIds = products.flatMap((p) => p.variants.map((v) => v.id));
    const stockMap = await this.getStockCountMap(allVariantIds);

    return products
      .map((p) => {
        const enrichedVariants = p.variants
          .map((v) => ({
            ...v,
            inStock: stockMap.get(v.id) || 0,
          }))
          .filter((v) => (!filters.inStockOnly ? true : v.inStock > 0));

        return {
          ...p,
          variants: enrichedVariants,
          minPrice:
            enrichedVariants.length > 0
              ? Math.min(...enrichedVariants.map((v) => v.price))
              : 0,
          totalInStock: enrichedVariants.reduce((s, v) => s + v.inStock, 0),
        };
      })
      .filter((p) => p.variants.length > 0);
  },

  async getProductBySlug(slug: string) {
    const product = await prisma.product.findUnique({
      where: { slug },
      include: {
        category: true,
        variants: {
          where: { isActive: true },
          orderBy: { price: "asc" },
          include: {
            specAttributes: true,
          },
        },
      },
    });

    if (!product) {
      throw new AppError(
        404,
        "Không tìm thấy sản phẩm yêu cầu.",
        "PRODUCT_NOT_FOUND"
      );
    }

    const stockMap = await this.getStockCountMap(
      product.variants.map((v) => v.id)
    );

    return {
      ...product,
      variants: product.variants.map((v) => ({
        ...v,
        inStock: stockMap.get(v.id) || 0,
      })),
    };
  },

  async listAllVariantsForBuilder(category?: ComponentCategory) {
    const variants = await prisma.productVariant.findMany({
      where: {
        isActive: true,
        product: {
          isActive: true,
          ...(category ? { category: { code: category } } : {}),
        },
      },
      orderBy: { price: "asc" },
      include: {
        product: {
          include: { category: true },
        },
        specAttributes: true,
      },
    });

    const stockMap = await this.getStockCountMap(variants.map((v) => v.id));

    return variants.map((v) => ({
      id: v.id,
      sku: v.sku,
      variantName: v.variantName,
      fullName: `${v.product.name} — ${v.variantName}`,
      productName: v.product.name,
      productSlug: v.product.slug,
      brand: v.product.brand,
      imageUrl: v.product.imageUrl,
      category: v.product.category.code,
      categoryName: v.product.category.name,
      price: v.price,
      compareAtPrice: v.compareAtPrice,
      warrantyMonths: v.warrantyMonths,
      inStock: stockMap.get(v.id) || 0,
      specs: (v.specsJson as Record<string, unknown>) || {},
      specAttributes: v.specAttributes,
    }));
  },

  async createProductWithVariant(input: {
    categoryCode: ComponentCategory;
    name: string;
    slug: string;
    brand: string;
    shortDesc: string;
    description: string;
    imageUrl?: string;
    variant: {
      sku: string;
      variantName: string;
      price: number;
      compareAtPrice?: number;
      warrantyMonths?: number;
      specsJson: Record<string, unknown>;
    };
  }) {
    const category = await prisma.category.findUnique({
      where: { code: input.categoryCode },
    });
    if (!category) {
      throw new AppError(404, "Danh mục không tồn tại.", "CATEGORY_NOT_FOUND");
    }

    const specRows = extractNormalizedSpecRows(input.variant.specsJson);

    return prisma.product.create({
      data: {
        categoryId: category.id,
        name: input.name,
        slug: input.slug,
        brand: input.brand,
        shortDesc: input.shortDesc,
        description: input.description,
        imageUrl: input.imageUrl,
        variants: {
          create: {
            sku: input.variant.sku.toUpperCase(),
            variantName: input.variant.variantName,
            price: input.variant.price,
            compareAtPrice: input.variant.compareAtPrice,
            warrantyMonths: input.variant.warrantyMonths ?? 36,
            specsJson: input.variant.specsJson as Prisma.InputJsonValue,
            specAttributes: {
              create: specRows,
            },
          },
        },
      },
      include: {
        category: true,
        variants: { include: { specAttributes: true } },
      },
    });
  },

  async addVariantToProduct(
    productId: string,
    input: {
      sku: string;
      variantName: string;
      price: number;
      compareAtPrice?: number;
      warrantyMonths?: number;
      specsJson: Record<string, unknown>;
    }
  ) {
    const specRows = extractNormalizedSpecRows(input.specsJson);
    return prisma.productVariant.create({
      data: {
        productId,
        sku: input.sku.toUpperCase(),
        variantName: input.variantName,
        price: input.price,
        compareAtPrice: input.compareAtPrice,
        warrantyMonths: input.warrantyMonths ?? 36,
        specsJson: input.specsJson as Prisma.InputJsonValue,
        specAttributes: {
          create: specRows,
        },
      },
      include: { specAttributes: true },
    });
  },
};
