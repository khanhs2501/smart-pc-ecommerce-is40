import { SerialStatus, StockMovementType } from "@prisma/client";
import { prisma } from "../prisma";
import { AppError } from "../middleware/error";

export const inventoryService = {
  async importSerialBatch(input: {
    variantId: string;
    batchCode: string;
    costPrice: number;
    serialNumbers: string[];
    notes?: string;
    staffId: string;
  }) {
    const variant = await prisma.productVariant.findUnique({
      where: { id: input.variantId },
      include: { product: true },
    });
    if (!variant) {
      throw new AppError(404, "Không tìm thấy mã SKU.", "VARIANT_NOT_FOUND");
    }

    const cleanedSerials = Array.from(
      new Set(
        input.serialNumbers
          .map((s) => s.trim().toUpperCase())
          .filter((s) => s.length > 0)
      )
    );

    if (cleanedSerials.length === 0) {
      throw new AppError(
        400,
        "Danh sách Serial Number nhập kho không được rỗng.",
        "EMPTY_SERIAL_LIST"
      );
    }

    const existing = await prisma.inventoryItem.findMany({
      where: { serialNumber: { in: cleanedSerials } },
      select: { serialNumber: true },
    });

    if (existing.length > 0) {
      throw new AppError(
        409,
        `Phát hiện Serial Number đã tồn tại trong hệ thống: ${existing.map((e) => e.serialNumber).join(", ")}`,
        "DUPLICATE_SERIAL_NUMBER",
        { duplicates: existing.map((e) => e.serialNumber) }
      );
    }

    const createdItems = await prisma.$transaction(async (tx) => {
      const items = [];
      for (const sn of cleanedSerials) {
        const item = await tx.inventoryItem.create({
          data: {
            variantId: variant.id,
            serialNumber: sn,
            batchCode: input.batchCode.trim().toUpperCase(),
            costPrice: input.costPrice,
            status: SerialStatus.IN_STOCK,
            importedById: input.staffId,
            notes: input.notes,
          },
        });

        await tx.stockMovement.create({
          data: {
            inventoryItemId: item.id,
            type: StockMovementType.INBOUND,
            referenceCode: input.batchCode.trim().toUpperCase(),
            performedById: input.staffId,
            note:
              input.notes ||
              `Nhập kho lô ${input.batchCode.trim().toUpperCase()} cho SKU ${variant.sku}`,
          },
        });
        items.push(item);
      }
      return items;
    });

    return {
      variantSku: variant.sku,
      productName: `${variant.product.name} (${variant.variantName})`,
      importedCount: createdItems.length,
      items: createdItems,
    };
  },

  async listInventoryItems(filters: {
    variantId?: string;
    sku?: string;
    status?: SerialStatus;
    search?: string;
    limit?: number;
  }) {
    const items = await prisma.inventoryItem.findMany({
      where: {
        ...(filters.variantId ? { variantId: filters.variantId } : {}),
        ...(filters.sku
          ? {
              variant: {
                sku: { equals: filters.sku, mode: "insensitive" },
              },
            }
          : {}),
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.search
          ? {
              OR: [
                {
                  serialNumber: {
                    contains: filters.search,
                    mode: "insensitive",
                  },
                },
                {
                  batchCode: {
                    contains: filters.search,
                    mode: "insensitive",
                  },
                },
                {
                  variant: {
                    sku: { contains: filters.search, mode: "insensitive" },
                  },
                },
              ],
            }
          : {}),
      },
      take: filters.limit || 120,
      orderBy: { importedAt: "desc" },
      include: {
        variant: {
          include: {
            product: { include: { category: true } },
          },
        },
        soldOrderItem: {
          include: {
            order: {
              select: {
                id: true,
                orderCode: true,
                status: true,
                recipientName: true,
              },
            },
          },
        },
        warrantyRecord: true,
        movements: {
          orderBy: { createdAt: "desc" },
          take: 5,
        },
      },
    });

    return items;
  },

  async getAvailableSerialsForVariant(variantId: string) {
    return prisma.inventoryItem.findMany({
      where: {
        variantId,
        status: SerialStatus.IN_STOCK,
      },
      orderBy: { importedAt: "asc" }, // FIFO (Nhập trước - Xuất trước)
    });
  },
};
