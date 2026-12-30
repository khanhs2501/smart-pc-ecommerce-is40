import {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  SerialStatus,
  StockMovementType,
  WarrantyStatus,
} from "@prisma/client";
import { prisma } from "../prisma";
import { AppError } from "../middleware/error";
import { catalogService } from "./catalog.service";
import { paymentService } from "./payment.service";

function generateOrderCode(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `ORD-${datePart}-${rand}`;
}

function generateWarrantyCode(seqHint: string): string {
  const year = new Date().getFullYear();
  const suffix = seqHint.replace(/[^A-Z0-9]/gi, "").slice(-6).toUpperCase();
  const rand = Math.floor(100 + Math.random() * 900);
  return `EW-${year}-${suffix}${rand}`;
}

function addMonths(date: Date, months: number): Date {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
}

export const orderService = {
  // =========================================================================
  // CART MANAGEMENT
  // =========================================================================
  async getOrCreateCart(userId: string) {
    let cart = await prisma.cart.findUnique({
      where: { userId },
      include: {
        items: {
          orderBy: { createdAt: "asc" },
          include: {
            variant: {
              include: {
                product: { include: { category: true } },
              },
            },
          },
        },
      },
    });

    if (!cart) {
      cart = await prisma.cart.create({
        data: { userId },
        include: {
          items: {
            include: {
              variant: {
                include: {
                  product: { include: { category: true } },
                },
              },
            },
          },
        },
      });
    }

    const stockMap = await catalogService.getStockCountMap(
      cart.items.map((i) => i.variantId)
    );

    const items = cart.items.map((item) => ({
      ...item,
      availableStock: stockMap.get(item.variantId) || 0,
      lineTotal: item.variant.price * item.quantity,
    }));

    return {
      id: cart.id,
      userId: cart.userId,
      items,
      totalQuantity: items.reduce((s, i) => s + i.quantity, 0),
      subtotalAmount: items.reduce((s, i) => s + i.lineTotal, 0),
    };
  },

  async upsertCartItem(input: {
    userId: string;
    variantId: string;
    quantity: number;
    mode?: "ADD" | "SET";
    sourceBuildName?: string;
  }) {
    const variant = await prisma.productVariant.findUnique({
      where: { id: input.variantId },
      include: { product: true },
    });
    if (!variant || !variant.isActive) {
      throw new AppError(404, "Sản phẩm không tồn tại.", "VARIANT_NOT_FOUND");
    }

    const cart = await prisma.cart.upsert({
      where: { userId: input.userId },
      update: {},
      create: { userId: input.userId },
    });

    const existing = await prisma.cartItem.findUnique({
      where: {
        cartId_variantId: {
          cartId: cart.id,
          variantId: variant.id,
        },
      },
    });

    const nextQty =
      input.mode === "SET"
        ? input.quantity
        : (existing?.quantity || 0) + input.quantity;

    if (nextQty <= 0) {
      if (existing) {
        await prisma.cartItem.delete({ where: { id: existing.id } });
      }
      return this.getOrCreateCart(input.userId);
    }

    const available = await prisma.inventoryItem.count({
      where: { variantId: variant.id, status: SerialStatus.IN_STOCK },
    });

    if (nextQty > available) {
      throw new AppError(
        400,
        `SKU "${variant.sku}" hiện chỉ còn ${available} sản phẩm khả dụng trong kho (yêu cầu: ${nextQty}).`,
        "INSUFFICIENT_STOCK"
      );
    }

    await prisma.cartItem.upsert({
      where: {
        cartId_variantId: {
          cartId: cart.id,
          variantId: variant.id,
        },
      },
      update: {
        quantity: nextQty,
        ...(input.sourceBuildName
          ? { sourceBuildName: input.sourceBuildName }
          : {}),
      },
      create: {
        cartId: cart.id,
        variantId: variant.id,
        quantity: nextQty,
        sourceBuildName: input.sourceBuildName,
      },
    });

    return this.getOrCreateCart(input.userId);
  },

  async pushPcBuildToCart(input: {
    userId: string;
    buildName?: string;
    items: Array<{ variantId: string; quantity: number }>;
  }) {
    if (!input.items || input.items.length === 0) {
      throw new AppError(
        400,
        "Cấu hình PC chưa có linh kiện nào.",
        "EMPTY_BUILD"
      );
    }

    const label = input.buildName || "Cấu hình Smart PC Builder";
    for (const item of input.items) {
      await this.upsertCartItem({
        userId: input.userId,
        variantId: item.variantId,
        quantity: item.quantity,
        mode: "ADD",
        sourceBuildName: label,
      });
    }

    return this.getOrCreateCart(input.userId);
  },

  async clearCart(userId: string) {
    const cart = await prisma.cart.findUnique({ where: { userId } });
    if (cart) {
      await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
    }
    return this.getOrCreateCart(userId);
  },

  // =========================================================================
  // CHECKOUT & ORDER LIFECYCLE
  // =========================================================================
  async checkoutFromCart(input: {
    userId: string;
    recipientName: string;
    recipientPhone: string;
    shippingAddress: string;
    paymentMethod: PaymentMethod;
    note?: string;
    clientIp?: string;
  }) {
    const cart = await this.getOrCreateCart(input.userId);
    if (cart.items.length === 0) {
      throw new AppError(
        400,
        "Giỏ hàng đang trống, không thể đặt hàng.",
        "EMPTY_CART"
      );
    }

    for (const item of cart.items) {
      if (item.availableStock < item.quantity) {
        throw new AppError(
          400,
          `Linh kiện "${item.variant.product.name} (${item.variant.sku})" không đủ tồn kho Serial Number (còn ${item.availableStock}, đặt ${item.quantity}).`,
          "INSUFFICIENT_STOCK"
        );
      }
    }

    const subtotalAmount = cart.subtotalAmount;
    const shippingFee = subtotalAmount >= 5_000_000 ? 0 : 45_000;
    const totalAmount = subtotalAmount + shippingFee;
    const orderCode = generateOrderCode();

    const order = await prisma.$transaction(async (tx) => {
      const created = await tx.order.create({
        data: {
          orderCode,
          userId: input.userId,
          recipientName: input.recipientName.trim(),
          recipientPhone: input.recipientPhone.trim(),
          shippingAddress: input.shippingAddress.trim(),
          note: input.note?.trim(),
          subtotalAmount,
          shippingFee,
          totalAmount,
          paymentMethod: input.paymentMethod,
          paymentStatus: PaymentStatus.UNPAID,
          status: OrderStatus.PENDING_APPROVAL,
          items: {
            create: cart.items.map((item) => ({
              variantId: item.variantId,
              skuSnapshot: item.variant.sku,
              productNameSnapshot: `${item.variant.product.name} - ${item.variant.variantName}`,
              unitPrice: item.variant.price,
              quantity: item.quantity,
              warrantyMonthsSnapshot: item.variant.warrantyMonths,
            })),
          },
        },
        include: {
          items: true,
        },
      });

      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
      return created;
    });

    let paymentIntent = null;
    if (
      input.paymentMethod === PaymentMethod.VNPAY ||
      input.paymentMethod === PaymentMethod.PAYOS
    ) {
      paymentIntent = await paymentService.createPaymentIntent({
        orderId: order.id,
        provider: input.paymentMethod,
        clientIp: input.clientIp,
      });
    }

    const fullOrder = await this.getOrderDetail(order.id);
    return {
      order: fullOrder,
      paymentIntent,
    };
  },

  async getOrderDetail(orderIdOrCode: string) {
    const order = await prisma.order.findFirst({
      where: {
        OR: [{ id: orderIdOrCode }, { orderCode: orderIdOrCode }],
      },
      include: {
        user: {
          select: { id: true, email: true, fullName: true, phone: true },
        },
        items: {
          include: {
            assignedSerials: {
              select: {
                id: true,
                serialNumber: true,
                status: true,
                batchCode: true,
              },
            },
            variant: {
              include: { product: { include: { category: true } } },
            },
          },
        },
        paymentTransactions: {
          orderBy: { createdAt: "desc" },
        },
        warranties: true,
      },
    });

    if (!order) {
      throw new AppError(404, "Không tìm thấy đơn hàng.", "ORDER_NOT_FOUND");
    }
    return order;
  },

  async listOrders(filters: {
    userId?: string;
    status?: OrderStatus;
    search?: string;
  }) {
    return prisma.order.findMany({
      where: {
        ...(filters.userId ? { userId: filters.userId } : {}),
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.search
          ? {
              OR: [
                {
                  orderCode: {
                    contains: filters.search,
                    mode: "insensitive",
                  },
                },
                {
                  recipientName: {
                    contains: filters.search,
                    mode: "insensitive",
                  },
                },
                {
                  recipientPhone: {
                    contains: filters.search,
                    mode: "insensitive",
                  },
                },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { id: true, email: true, fullName: true } },
        items: {
          include: {
            assignedSerials: {
              select: { id: true, serialNumber: true, status: true },
            },
          },
        },
        paymentTransactions: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
        warranties: true,
      },
    });
  },

  /**
   * Step 1 (Sales/Admin): Approve order -> transitions to PACKING (chờ kho xuất & gán Serial Number)
   */
  async approveOrder(orderId: string, staffId: string) {
    const order = await this.getOrderDetail(orderId);
    if (order.status !== OrderStatus.PENDING_APPROVAL) {
      throw new AppError(
        400,
        `Chỉ có thể duyệt đơn ở trạng thái PENDING_APPROVAL (hiện tại: ${order.status}).`,
        "INVALID_ORDER_TRANSITION"
      );
    }

    await prisma.order.update({
      where: { id: order.id },
      data: {
        status: OrderStatus.PACKING,
        approvedById: staffId,
      },
    });

    return this.getOrderDetail(order.id);
  },

  /**
   * Step 2 (Warehouse/Tech/Admin): Assign physical Serial Numbers to OrderItems during PACKING.
   * Supports explicit barcode list OR automatic FIFO picking from IN_STOCK Serial Numbers.
   */
  async assignSerialNumbers(input: {
    orderId: string;
    staffId: string;
    autoFifo?: boolean;
    assignments?: Array<{ orderItemId: string; serialNumbers: string[] }>;
  }) {
    const order = await this.getOrderDetail(input.orderId);
    if (
      order.status !== OrderStatus.PACKING &&
      order.status !== OrderStatus.PENDING_APPROVAL
    ) {
      throw new AppError(
        400,
        `Chỉ có thể gán Serial Number khi đơn hàng đang chờ duyệt hoặc đóng gói (hiện tại: ${order.status}).`,
        "INVALID_ORDER_STATE_FOR_SN"
      );
    }

    await prisma.$transaction(async (tx) => {
      if (order.status === OrderStatus.PENDING_APPROVAL) {
        await tx.order.update({
          where: { id: order.id },
          data: {
            status: OrderStatus.PACKING,
            approvedById: input.staffId,
          },
        });
      }

      for (const orderItem of order.items) {
        const manualEntry = input.assignments?.find(
          (a) => a.orderItemId === orderItem.id
        );

        let targetSerials: string[] = [];

        if (manualEntry && manualEntry.serialNumbers.length > 0) {
          targetSerials = Array.from(
            new Set(
              manualEntry.serialNumbers.map((s) => s.trim().toUpperCase())
            )
          );
          if (targetSerials.length !== orderItem.quantity) {
            throw new AppError(
              400,
              `Mục "${orderItem.skuSnapshot}" yêu cầu gán đúng ${orderItem.quantity} Serial Number (đã gửi: ${targetSerials.length}).`,
              "SERIAL_COUNT_MISMATCH"
            );
          }

          // Release previously reserved SNs for this orderItem if re-assigning
          const previous = await tx.inventoryItem.findMany({
            where: {
              soldOrderItemId: orderItem.id,
              status: SerialStatus.RESERVED,
            },
          });
          for (const prev of previous) {
            if (!targetSerials.includes(prev.serialNumber)) {
              await tx.inventoryItem.update({
                where: { id: prev.id },
                data: {
                  status: SerialStatus.IN_STOCK,
                  soldOrderItemId: null,
                },
              });
            }
          }

          for (const sn of targetSerials) {
            const inv = await tx.inventoryItem.findUnique({
              where: { serialNumber: sn },
            });
            if (!inv || inv.variantId !== orderItem.variantId) {
              throw new AppError(
                400,
                `Serial Number "${sn}" không tồn tại hoặc không thuộc mã SKU "${orderItem.skuSnapshot}".`,
                "INVALID_SERIAL_FOR_SKU"
              );
            }
            if (
              inv.status !== SerialStatus.IN_STOCK &&
              !(
                inv.status === SerialStatus.RESERVED &&
                inv.soldOrderItemId === orderItem.id
              )
            ) {
              throw new AppError(
                409,
                `Serial Number "${sn}" đang ở trạng thái "${inv.status}", không thể xuất cho đơn này.`,
                "SERIAL_NOT_AVAILABLE"
              );
            }

            if (inv.soldOrderItemId !== orderItem.id) {
              await tx.inventoryItem.update({
                where: { id: inv.id },
                data: {
                  status: SerialStatus.RESERVED,
                  soldOrderItemId: orderItem.id,
                },
              });
              await tx.stockMovement.create({
                data: {
                  inventoryItemId: inv.id,
                  type: StockMovementType.RESERVE,
                  referenceCode: order.orderCode,
                  performedById: input.staffId,
                  note: `Giữ hàng & gán SN cho đơn ${order.orderCode}`,
                },
              });
            }
          }
        } else if (input.autoFifo) {
          const alreadyAssignedCount = orderItem.assignedSerials.length;
          const needed = orderItem.quantity - alreadyAssignedCount;
          if (needed > 0) {
            const fifoItems = await tx.inventoryItem.findMany({
              where: {
                variantId: orderItem.variantId,
                status: SerialStatus.IN_STOCK,
              },
              orderBy: { importedAt: "asc" },
              take: needed,
            });

            if (fifoItems.length < needed) {
              throw new AppError(
                400,
                `Kho không đủ Serial Number khả dụng cho SKU "${orderItem.skuSnapshot}" (thiếu ${needed - fifoItems.length} SN).`,
                "INSUFFICIENT_SERIAL_STOCK"
              );
            }

            for (const inv of fifoItems) {
              await tx.inventoryItem.update({
                where: { id: inv.id },
                data: {
                  status: SerialStatus.RESERVED,
                  soldOrderItemId: orderItem.id,
                },
              });
              await tx.stockMovement.create({
                data: {
                  inventoryItemId: inv.id,
                  type: StockMovementType.RESERVE,
                  referenceCode: order.orderCode,
                  performedById: input.staffId,
                  note: `Tự động gán SN (FIFO) cho đơn ${order.orderCode}`,
                },
              });
            }
          }
        }
      }

      await tx.order.update({
        where: { id: order.id },
        data: { packedById: input.staffId },
      });
    });

    return this.getOrderDetail(order.id);
  },

  /**
   * Step 3: Hand over to carrier (PACKING -> SHIPPING).
   * Enforces strict rule: 100% of OrderItems must have assigned physical Serial Numbers!
   */
  async shipOrder(orderId: string, staffId: string) {
    const order = await this.getOrderDetail(orderId);
    if (order.status !== OrderStatus.PACKING) {
      throw new AppError(
        400,
        `Đơn hàng phải ở trạng thái PACKING trước khi xuất giao (hiện tại: ${order.status}).`,
        "INVALID_ORDER_TRANSITION"
      );
    }

    for (const item of order.items) {
      if (item.assignedSerials.length !== item.quantity) {
        throw new AppError(
          400,
          `Chưa gán đủ Serial Number cho "${item.skuSnapshot}" (${item.assignedSerials.length}/${item.quantity}). Vui lòng gán đủ SN trước khi xuất kho.`,
          "MISSING_SERIAL_ASSIGNMENT"
        );
      }
    }

    await prisma.$transaction(async (tx) => {
      for (const item of order.items) {
        for (const sn of item.assignedSerials) {
          await tx.inventoryItem.update({
            where: { id: sn.id },
            data: { status: SerialStatus.SOLD },
          });
          await tx.stockMovement.create({
            data: {
              inventoryItemId: sn.id,
              type: StockMovementType.OUTBOUND_SALE,
              referenceCode: order.orderCode,
              performedById: staffId,
              note: `Xuất kho giao hàng đơn ${order.orderCode}`,
            },
          });
        }
      }

      await tx.order.update({
        where: { id: order.id },
        data: { status: OrderStatus.SHIPPING },
      });
    });

    return this.getOrderDetail(order.id);
  },

  /**
   * Step 4: Delivery Completed (SHIPPING -> COMPLETED).
   * Automatically activates E-Warranty for EVERY assigned Serial Number!
   */
  async completeOrder(orderId: string, _actorId: string) {
    const order = await this.getOrderDetail(orderId);
    if (order.status !== OrderStatus.SHIPPING) {
      throw new AppError(
        400,
        `Chỉ có thể hoàn tất đơn hàng đang ở trạng thái SHIPPING (hiện tại: ${order.status}).`,
        "INVALID_ORDER_TRANSITION"
      );
    }

    const now = new Date();

    await prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: order.id },
        data: {
          status: OrderStatus.COMPLETED,
          completedAt: now,
          paymentStatus: PaymentStatus.PAID,
        },
      });

      for (const item of order.items) {
        for (const sn of item.assignedSerials) {
          const existingWarranty = await tx.warrantyRecord.findUnique({
            where: { inventoryItemId: sn.id },
          });
          if (!existingWarranty) {
            await tx.warrantyRecord.create({
              data: {
                warrantyCode: generateWarrantyCode(sn.serialNumber),
                inventoryItemId: sn.id,
                orderId: order.id,
                customerId: order.userId,
                serialNumberSnapshot: sn.serialNumber,
                skuSnapshot: item.skuSnapshot,
                productNameSnapshot: item.productNameSnapshot,
                warrantyMonths: item.warrantyMonthsSnapshot,
                activatedAt: now,
                expiresAt: addMonths(now, item.warrantyMonthsSnapshot),
                status: WarrantyStatus.ACTIVE,
              },
            });
          }
        }
      }
    });

    return this.getOrderDetail(order.id);
  },

  /**
   * Cancel order & release any reserved Serial Numbers back to IN_STOCK
   */
  async cancelOrder(orderId: string, actorId: string, reason?: string) {
    const order = await this.getOrderDetail(orderId);
    if (
      order.status !== OrderStatus.PENDING_APPROVAL &&
      order.status !== OrderStatus.PACKING
    ) {
      throw new AppError(
        400,
        `Không thể hủy đơn hàng ở trạng thái ${order.status}.`,
        "CANNOT_CANCEL_ORDER"
      );
    }

    await prisma.$transaction(async (tx) => {
      for (const item of order.items) {
        for (const sn of item.assignedSerials) {
          await tx.inventoryItem.update({
            where: { id: sn.id },
            data: {
              status: SerialStatus.IN_STOCK,
              soldOrderItemId: null,
            },
          });
          await tx.stockMovement.create({
            data: {
              inventoryItemId: sn.id,
              type: StockMovementType.RELEASE_CANCEL,
              referenceCode: order.orderCode,
              performedById: actorId,
              note: `Hoàn trả SN về kho do hủy đơn ${order.orderCode}`,
            },
          });
        }
      }

      await tx.order.update({
        where: { id: order.id },
        data: {
          status: OrderStatus.CANCELLED,
          cancelledReason: reason || "Hủy theo yêu cầu",
          ...(order.paymentStatus === PaymentStatus.PAID
            ? { paymentStatus: PaymentStatus.REFUNDED }
            : {}),
        },
      });
    });

    return this.getOrderDetail(order.id);
  },
};
