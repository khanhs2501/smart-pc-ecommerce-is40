import { Router } from "express";
import { z } from "zod";
import {
  ComponentCategory,
  OrderStatus,
  SerialStatus,
  TicketCategory,
  TicketStatus,
  UserRole,
  WarrantyStatus,
} from "@prisma/client";
import { asyncHandler } from "../middleware/error";
import { authenticate, authorize } from "../middleware/auth";
import { authService } from "../services/auth.service";
import { catalogService } from "../services/catalog.service";
import { inventoryService } from "../services/inventory.service";
import { orderService } from "../services/order.service";
import { warrantyService } from "../services/warranty.service";
import { ticketService } from "../services/ticket.service";
import { analyticsService } from "../services/analytics.service";

export const adminRouter = Router();

// All routes in /api/v1/admin require authentication
adminRouter.use(authenticate);

// ===========================================================================
// 1. ADMIN ANALYTICS & RBAC USER MANAGEMENT (ADMIN only)
// ===========================================================================
adminRouter.get(
  "/analytics",
  authorize(UserRole.ADMIN, UserRole.SUPPORT_SALES, UserRole.WAREHOUSE_TECH),
  asyncHandler(async (_req, res) => {
    const data = await analyticsService.getDashboardSummary();
    res.json({ success: true, data });
  })
);

adminRouter.get(
  "/users",
  authorize(UserRole.ADMIN),
  asyncHandler(async (_req, res) => {
    const data = await authService.listUsers();
    res.json({ success: true, data });
  })
);

adminRouter.patch(
  "/users/:id/role",
  authorize(UserRole.ADMIN),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        role: z.nativeEnum(UserRole),
        isActive: z.boolean().optional(),
      })
      .parse(req.body);
    const data = await authService.updateUserRole(
      String(req.params.id),
      body.role,
      body.isActive
    );
    res.json({ success: true, data });
  })
);

// ===========================================================================
// 2. CATALOG & SKU CREATION (ADMIN, WAREHOUSE_TECH)
// ===========================================================================
adminRouter.post(
  "/catalog/products",
  authorize(UserRole.ADMIN, UserRole.WAREHOUSE_TECH),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        categoryCode: z.nativeEnum(ComponentCategory),
        name: z.string().min(2),
        slug: z.string().min(2),
        brand: z.string().min(1),
        shortDesc: z.string().min(2),
        description: z.string().min(2),
        imageUrl: z.string().optional(),
        variant: z.object({
          sku: z.string().min(2),
          variantName: z.string().min(1),
          price: z.number().int().positive(),
          compareAtPrice: z.number().int().positive().optional(),
          warrantyMonths: z.number().int().min(1).optional(),
          specsJson: z.record(z.unknown()),
        }),
      })
      .parse(req.body);

    const data = await catalogService.createProductWithVariant(body);
    res.status(201).json({ success: true, data });
  })
);

adminRouter.post(
  "/catalog/products/:productId/variants",
  authorize(UserRole.ADMIN, UserRole.WAREHOUSE_TECH),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        sku: z.string().min(2),
        variantName: z.string().min(1),
        price: z.number().int().positive(),
        compareAtPrice: z.number().int().positive().optional(),
        warrantyMonths: z.number().int().min(1).optional(),
        specsJson: z.record(z.unknown()),
      })
      .parse(req.body);

    const data = await catalogService.addVariantToProduct(
      String(req.params.productId),
      body
    );
    res.status(201).json({ success: true, data });
  })
);

adminRouter.get(
  "/catalog/variants",
  authorize(UserRole.ADMIN, UserRole.WAREHOUSE_TECH, UserRole.SUPPORT_SALES),
  asyncHandler(async (req, res) => {
    const category = req.query.category
      ? (String(req.query.category).toUpperCase() as ComponentCategory)
      : undefined;
    const data = await catalogService.listAllVariantsForBuilder(category);
    res.json({ success: true, data });
  })
);

// ===========================================================================
// 3. PHYSICAL SERIAL NUMBER INVENTORY (WAREHOUSE_TECH, ADMIN)
// ===========================================================================
adminRouter.get(
  "/inventory/serials",
  authorize(UserRole.WAREHOUSE_TECH, UserRole.ADMIN),
  asyncHandler(async (req, res) => {
    const status = req.query.status
      ? (String(req.query.status).toUpperCase() as SerialStatus)
      : undefined;
    const data = await inventoryService.listInventoryItems({
      variantId: req.query.variantId ? String(req.query.variantId) : undefined,
      sku: req.query.sku ? String(req.query.sku) : undefined,
      status,
      search: req.query.search ? String(req.query.search) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : 120,
    });
    res.json({ success: true, data });
  })
);

adminRouter.get(
  "/inventory/variants/:variantId/available-serials",
  authorize(UserRole.WAREHOUSE_TECH, UserRole.ADMIN),
  asyncHandler(async (req, res) => {
    const data = await inventoryService.getAvailableSerialsForVariant(
      String(req.params.variantId)
    );
    res.json({ success: true, data });
  })
);

adminRouter.post(
  "/inventory/import",
  authorize(UserRole.WAREHOUSE_TECH, UserRole.ADMIN),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        variantId: z.string().min(1),
        batchCode: z.string().min(2),
        costPrice: z.number().int().nonnegative(),
        serialNumbers: z.array(z.string().min(2)).min(1),
        notes: z.string().optional(),
      })
      .parse(req.body);

    const data = await inventoryService.importSerialBatch({
      ...body,
      staffId: req.user!.id,
    });
    res.status(201).json({ success: true, data });
  })
);

// ===========================================================================
// 4. ORDER PROCESSING, PACKING SN ASSIGNMENT & E-WARRANTY ACTIVATION
// ===========================================================================
adminRouter.get(
  "/orders",
  authorize(UserRole.SUPPORT_SALES, UserRole.WAREHOUSE_TECH, UserRole.ADMIN),
  asyncHandler(async (req, res) => {
    const status = req.query.status
      ? (String(req.query.status).toUpperCase() as OrderStatus)
      : undefined;
    const data = await orderService.listOrders({
      status,
      search: req.query.search ? String(req.query.search) : undefined,
    });
    res.json({ success: true, data });
  })
);

adminRouter.post(
  "/orders/:id/approve",
  authorize(UserRole.SUPPORT_SALES, UserRole.ADMIN),
  asyncHandler(async (req, res) => {
    const data = await orderService.approveOrder(
      String(req.params.id),
      req.user!.id
    );
    res.json({ success: true, data });
  })
);

adminRouter.post(
  "/orders/:id/assign-serials",
  authorize(UserRole.WAREHOUSE_TECH, UserRole.ADMIN),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        autoFifo: z.boolean().optional().default(false),
        assignments: z
          .array(
            z.object({
              orderItemId: z.string().min(1),
              serialNumbers: z.array(z.string().min(1)),
            })
          )
          .optional(),
      })
      .parse(req.body);

    const data = await orderService.assignSerialNumbers({
      orderId: String(req.params.id),
      staffId: req.user!.id,
      autoFifo: body.autoFifo,
      assignments: body.assignments,
    });
    res.json({ success: true, data });
  })
);

adminRouter.post(
  "/orders/:id/ship",
  authorize(UserRole.WAREHOUSE_TECH, UserRole.SUPPORT_SALES, UserRole.ADMIN),
  asyncHandler(async (req, res) => {
    const data = await orderService.shipOrder(
      String(req.params.id),
      req.user!.id
    );
    res.json({ success: true, data });
  })
);

adminRouter.post(
  "/orders/:id/complete",
  authorize(UserRole.SUPPORT_SALES, UserRole.ADMIN),
  asyncHandler(async (req, res) => {
    const data = await orderService.completeOrder(
      String(req.params.id),
      req.user!.id
    );
    res.json({ success: true, data });
  })
);

adminRouter.post(
  "/orders/:id/cancel",
  authorize(UserRole.SUPPORT_SALES, UserRole.ADMIN),
  asyncHandler(async (req, res) => {
    const data = await orderService.cancelOrder(
      String(req.params.id),
      req.user!.id,
      req.body?.reason
    );
    res.json({ success: true, data });
  })
);

// ===========================================================================
// 5. E-WARRANTY & TICKET STAFF OPERATIONS
// ===========================================================================
adminRouter.get(
  "/warranties",
  authorize(UserRole.WAREHOUSE_TECH, UserRole.SUPPORT_SALES, UserRole.ADMIN),
  asyncHandler(async (req, res) => {
    const status = req.query.status
      ? (String(req.query.status).toUpperCase() as WarrantyStatus)
      : undefined;
    const data = await warrantyService.listAllWarranties({
      status,
      search: req.query.search ? String(req.query.search) : undefined,
    });
    res.json({ success: true, data });
  })
);

adminRouter.patch(
  "/warranties/:id",
  authorize(UserRole.WAREHOUSE_TECH, UserRole.ADMIN),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        status: z.nativeEnum(WarrantyStatus),
        notes: z.string().optional(),
        incrementClaim: z.boolean().optional(),
      })
      .parse(req.body);

    const data = await warrantyService.updateWarrantyStatus(
      String(req.params.id),
      body
    );
    res.json({ success: true, data });
  })
);

adminRouter.get(
  "/tickets",
  authorize(UserRole.SUPPORT_SALES, UserRole.WAREHOUSE_TECH, UserRole.ADMIN),
  asyncHandler(async (req, res) => {
    const status = req.query.status
      ? (String(req.query.status).toUpperCase() as TicketStatus)
      : undefined;
    const category = req.query.category
      ? (String(req.query.category).toUpperCase() as TicketCategory)
      : undefined;
    const data = await ticketService.listTickets({ status, category });
    res.json({ success: true, data });
  })
);

adminRouter.patch(
  "/tickets/:id/status",
  authorize(UserRole.SUPPORT_SALES, UserRole.WAREHOUSE_TECH, UserRole.ADMIN),
  asyncHandler(async (req, res) => {
    const { status } = z
      .object({ status: z.nativeEnum(TicketStatus) })
      .parse(req.body);
    const data = await ticketService.updateStatus({
      ticketId: String(req.params.id),
      staffId: req.user!.id,
      status,
    });
    res.json({ success: true, data });
  })
);
