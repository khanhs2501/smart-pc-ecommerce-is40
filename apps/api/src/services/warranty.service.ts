import { WarrantyStatus } from "@prisma/client";
import { prisma } from "../prisma";
import { AppError } from "../middleware/error";

function enrichWarrantyRecord<
  T extends { expiresAt: Date; activatedAt: Date; status: WarrantyStatus }
>(record: T) {
  const nowMs = Date.now();
  const expMs = new Date(record.expiresAt).getTime();
  const remainingDays = Math.max(
    0,
    Math.ceil((expMs - nowMs) / (1000 * 60 * 60 * 24))
  );
  const effectiveStatus =
    record.status === WarrantyStatus.ACTIVE && expMs < nowMs
      ? WarrantyStatus.EXPIRED
      : record.status;

  return {
    ...record,
    effectiveStatus,
    remainingDays,
    isValidForClaim:
      effectiveStatus === WarrantyStatus.ACTIVE ||
      effectiveStatus === WarrantyStatus.UNDER_RMA,
  };
}

export const warrantyService = {
  /**
   * Public & Customer E-Warranty lookup by Serial Number OR Order Code
   */
  async lookup(query: string) {
    const q = query.trim().toUpperCase();
    if (!q) {
      throw new AppError(
        400,
        "Vui lòng nhập Serial Number hoặc Mã đơn hàng để tra cứu bảo hành.",
        "EMPTY_QUERY"
      );
    }

    const records = await prisma.warrantyRecord.findMany({
      where: {
        OR: [
          { serialNumberSnapshot: { equals: q, mode: "insensitive" } },
          { warrantyCode: { equals: q, mode: "insensitive" } },
          { order: { orderCode: { equals: q, mode: "insensitive" } } },
        ],
      },
      orderBy: { activatedAt: "desc" },
      include: {
        order: {
          select: {
            id: true,
            orderCode: true,
            recipientName: true,
            completedAt: true,
          },
        },
        tickets: {
          select: {
            id: true,
            ticketCode: true,
            subject: true,
            status: true,
            createdAt: true,
          },
          orderBy: { createdAt: "desc" },
        },
      },
    });

    return {
      query: q,
      totalFound: records.length,
      records: records.map(enrichWarrantyRecord),
    };
  },

  async listCustomerWarranties(customerId: string) {
    const records = await prisma.warrantyRecord.findMany({
      where: { customerId },
      orderBy: { activatedAt: "desc" },
      include: {
        order: { select: { orderCode: true, completedAt: true } },
      },
    });
    return records.map(enrichWarrantyRecord);
  },

  async listAllWarranties(filters?: {
    status?: WarrantyStatus;
    search?: string;
  }) {
    const records = await prisma.warrantyRecord.findMany({
      where: {
        ...(filters?.status ? { status: filters.status } : {}),
        ...(filters?.search
          ? {
              OR: [
                {
                  serialNumberSnapshot: {
                    contains: filters.search,
                    mode: "insensitive",
                  },
                },
                {
                  warrantyCode: {
                    contains: filters.search,
                    mode: "insensitive",
                  },
                },
                {
                  order: {
                    orderCode: {
                      contains: filters.search,
                      mode: "insensitive",
                    },
                  },
                },
              ],
            }
          : {}),
      },
      orderBy: { activatedAt: "desc" },
      include: {
        customer: { select: { id: true, fullName: true, email: true, phone: true } },
        order: { select: { orderCode: true, completedAt: true } },
      },
    });
    return records.map(enrichWarrantyRecord);
  },

  async updateWarrantyStatus(
    warrantyId: string,
    input: { status: WarrantyStatus; notes?: string; incrementClaim?: boolean }
  ) {
    const existing = await prisma.warrantyRecord.findUnique({
      where: { id: warrantyId },
    });
    if (!existing) {
      throw new AppError(
        404,
        "Không tìm thấy hồ sơ bảo hành điện tử.",
        "WARRANTY_NOT_FOUND"
      );
    }

    const updated = await prisma.warrantyRecord.update({
      where: { id: warrantyId },
      data: {
        status: input.status,
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.incrementClaim ? { claimCount: { increment: 1 } } : {}),
      },
    });

    return enrichWarrantyRecord(updated);
  },
};
