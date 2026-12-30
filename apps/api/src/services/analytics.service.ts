import {
  OrderStatus,
  PaymentStatus,
  SerialStatus,
  TicketStatus,
  WarrantyStatus,
} from "@prisma/client";
import { prisma } from "../prisma";
import { catalogService } from "./catalog.service";

export const analyticsService = {
  async getDashboardSummary() {
    const [
      paidOrdersAgg,
      ordersByStatus,
      serialsByStatus,
      activeWarrantiesCount,
      openTicketsCount,
      totalCustomers,
      recentOrders,
      allVariants,
    ] = await Promise.all([
      prisma.order.aggregate({
        where: {
          OR: [
            { paymentStatus: PaymentStatus.PAID },
            { status: OrderStatus.COMPLETED },
          ],
          status: { not: OrderStatus.CANCELLED },
        },
        _sum: { totalAmount: true },
        _count: { _all: true },
      }),
      prisma.order.groupBy({
        by: ["status"],
        _count: { _all: true },
      }),
      prisma.inventoryItem.groupBy({
        by: ["status"],
        _count: { _all: true },
      }),
      prisma.warrantyRecord.count({
        where: { status: WarrantyStatus.ACTIVE },
      }),
      prisma.supportTicket.count({
        where: { status: { in: [TicketStatus.NEW, TicketStatus.IN_PROGRESS] } },
      }),
      prisma.user.count({ where: { role: "CUSTOMER" } }),
      prisma.order.findMany({
        take: 8,
        orderBy: { createdAt: "desc" },
        include: {
          user: { select: { fullName: true, email: true } },
        },
      }),
      catalogService.listAllVariantsForBuilder(),
    ]);

    const lowStockSkus = allVariants
      .filter((v) => v.inStock <= 3)
      .sort((a, b) => a.inStock - b.inStock)
      .slice(0, 10);

    // Revenue by category
    const soldOrderItems = await prisma.orderItem.findMany({
      where: {
        order: {
          OR: [
            { paymentStatus: PaymentStatus.PAID },
            { status: OrderStatus.COMPLETED },
          ],
          status: { not: OrderStatus.CANCELLED },
        },
      },
      include: {
        variant: {
          include: {
            product: { include: { category: true } },
          },
        },
      },
    });

    const revByCatMap = new Map<
      string,
      { category: string; categoryName: string; revenue: number; unitsSold: number }
    >();
    for (const oi of soldOrderItems) {
      const code = oi.variant.product.category.code;
      const name = oi.variant.product.category.name;
      const cur = revByCatMap.get(code) || {
        category: code,
        categoryName: name,
        revenue: 0,
        unitsSold: 0,
      };
      cur.revenue += oi.unitPrice * oi.quantity;
      cur.unitsSold += oi.quantity;
      revByCatMap.set(code, cur);
    }

    const serialStats: Record<string, number> = {
      [SerialStatus.IN_STOCK]: 0,
      [SerialStatus.RESERVED]: 0,
      [SerialStatus.SOLD]: 0,
      [SerialStatus.WARRANTY_RMA]: 0,
      [SerialStatus.DEFECTIVE]: 0,
    };
    for (const s of serialsByStatus) {
      serialStats[s.status] = s._count._all;
    }

    const orderStats: Record<string, number> = {
      [OrderStatus.PENDING_APPROVAL]: 0,
      [OrderStatus.PACKING]: 0,
      [OrderStatus.SHIPPING]: 0,
      [OrderStatus.COMPLETED]: 0,
      [OrderStatus.CANCELLED]: 0,
    };
    for (const o of ordersByStatus) {
      orderStats[o.status] = o._count._all;
    }

    return {
      kpis: {
        totalRevenueVnd: paidOrdersAgg._sum.totalAmount || 0,
        paidOrdersCount: paidOrdersAgg._count._all,
        totalCustomers,
        inStockSerialsCount: serialStats[SerialStatus.IN_STOCK],
        soldSerialsCount: serialStats[SerialStatus.SOLD],
        activeWarrantiesCount,
        openTicketsCount,
      },
      orderStats,
      serialStats,
      revenueByCategory: Array.from(revByCatMap.values()).sort(
        (a, b) => b.revenue - a.revenue
      ),
      lowStockSkus,
      recentOrders,
    };
  },
};
