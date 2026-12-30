import { Router } from "express";
import { z } from "zod";
import {
  ComponentCategory,
  PaymentMethod,
  TicketCategory,
  TicketPriority,
} from "@prisma/client";
import { asyncHandler } from "../middleware/error";
import { authenticate } from "../middleware/auth";
import { authService } from "../services/auth.service";
import { catalogService } from "../services/catalog.service";
import { orderService } from "../services/order.service";
import { paymentService } from "../services/payment.service";
import { pcBuilderService } from "../services/pcbuilder.service";
import { warrantyService } from "../services/warranty.service";
import { ticketService } from "../services/ticket.service";

export const clientRouter = Router();

// ===========================================================================
// 1. AUTHENTICATION (JWT Access Token + Refresh Token)
// ===========================================================================
const registerSchema = z.object({
  email: z.string().email("Email không đúng định dạng"),
  password: z.string().min(6, "Mật khẩu tối thiểu 6 ký tự"),
  fullName: z.string().min(2, "Họ tên tối thiểu 2 ký tự"),
  phone: z.string().optional(),
  address: z.string().optional(),
});

clientRouter.post(
  "/auth/register",
  asyncHandler(async (req, res) => {
    const body = registerSchema.parse(req.body);
    const data = await authService.register({
      ...body,
      userAgent: req.headers["user-agent"],
    });
    res.status(201).json({ success: true, data });
  })
);

clientRouter.post(
  "/auth/login",
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        email: z.string().email(),
        password: z.string().min(1),
      })
      .parse(req.body);
    const data = await authService.login({
      ...body,
      userAgent: req.headers["user-agent"],
    });
    res.json({ success: true, data });
  })
);

clientRouter.post(
  "/auth/refresh",
  asyncHandler(async (req, res) => {
    const { refreshToken } = z
      .object({ refreshToken: z.string().min(1) })
      .parse(req.body);
    const data = await authService.refresh(
      refreshToken,
      req.headers["user-agent"]
    );
    res.json({ success: true, data });
  })
);

clientRouter.post(
  "/auth/logout",
  asyncHandler(async (req, res) => {
    const data = await authService.logout(req.body?.refreshToken);
    res.json({ success: true, data });
  })
);

clientRouter.get(
  "/auth/me",
  authenticate,
  asyncHandler(async (req, res) => {
    const data = await authService.getMe(req.user!.id);
    res.json({ success: true, data });
  })
);

// ===========================================================================
// 2. CATALOG, PRODUCTS & SKU VARIANTS
// ===========================================================================
clientRouter.get(
  "/catalog/categories",
  asyncHandler(async (_req, res) => {
    const data = await catalogService.listCategories();
    res.json({ success: true, data });
  })
);

clientRouter.get(
  "/catalog/products",
  asyncHandler(async (req, res) => {
    const category = req.query.category
      ? (String(req.query.category).toUpperCase() as ComponentCategory)
      : undefined;
    const data = await catalogService.listProducts({
      category,
      brand: req.query.brand ? String(req.query.brand) : undefined,
      search: req.query.search ? String(req.query.search) : undefined,
      minPrice: req.query.minPrice ? Number(req.query.minPrice) : undefined,
      maxPrice: req.query.maxPrice ? Number(req.query.maxPrice) : undefined,
      inStockOnly: req.query.inStockOnly === "true",
    });
    res.json({ success: true, data });
  })
);

clientRouter.get(
  "/catalog/products/:slug",
  asyncHandler(async (req, res) => {
    const data = await catalogService.getProductBySlug(String(req.params.slug));
    res.json({ success: true, data });
  })
);

// ===========================================================================
// 3. SMART PC BUILDER (Compatibility Engine & Auto-Filtering)
// ===========================================================================
clientRouter.post(
  "/pc-builder/evaluate",
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        items: z
          .array(
            z.object({
              variantId: z.string().optional(),
              sku: z.string().optional(),
              quantity: z.number().int().min(1).default(1),
            })
          )
          .default([]),
      })
      .parse(req.body);
    const data = await pcBuilderService.evaluateSelection(body.items);
    res.json({ success: true, data });
  })
);

clientRouter.post(
  "/pc-builder/candidates",
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        category: z.nativeEnum(ComponentCategory),
        currentItems: z
          .array(
            z.object({
              variantId: z.string().optional(),
              sku: z.string().optional(),
              quantity: z.number().int().min(1).default(1),
            })
          )
          .default([]),
        onlyCompatible: z.boolean().optional().default(false),
        inStockOnly: z.boolean().optional().default(false),
      })
      .parse(req.body);

    const data = await pcBuilderService.listCandidatesForSlot(body);
    res.json({ success: true, data });
  })
);

// ===========================================================================
// 4. CART, CHECKOUT & CUSTOMER ORDERS
// ===========================================================================
clientRouter.get(
  "/cart",
  authenticate,
  asyncHandler(async (req, res) => {
    const data = await orderService.getOrCreateCart(req.user!.id);
    res.json({ success: true, data });
  })
);

clientRouter.post(
  "/cart/items",
  authenticate,
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        variantId: z.string().min(1),
        quantity: z.number().int(),
        mode: z.enum(["ADD", "SET"]).optional().default("ADD"),
        sourceBuildName: z.string().optional(),
      })
      .parse(req.body);

    const data = await orderService.upsertCartItem({
      userId: req.user!.id,
      ...body,
    });
    res.json({ success: true, data });
  })
);

clientRouter.post(
  "/cart/pc-build",
  authenticate,
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        buildName: z.string().optional(),
        items: z.array(
          z.object({
            variantId: z.string().min(1),
            quantity: z.number().int().min(1).default(1),
          })
        ),
      })
      .parse(req.body);

    const data = await orderService.pushPcBuildToCart({
      userId: req.user!.id,
      ...body,
    });
    res.json({ success: true, data });
  })
);

clientRouter.delete(
  "/cart",
  authenticate,
  asyncHandler(async (req, res) => {
    const data = await orderService.clearCart(req.user!.id);
    res.json({ success: true, data });
  })
);

clientRouter.post(
  "/orders/checkout",
  authenticate,
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        recipientName: z.string().min(2),
        recipientPhone: z.string().min(8),
        shippingAddress: z.string().min(5),
        paymentMethod: z.nativeEnum(PaymentMethod).default(PaymentMethod.COD),
        note: z.string().optional(),
      })
      .parse(req.body);

    const data = await orderService.checkoutFromCart({
      userId: req.user!.id,
      ...body,
      clientIp: req.ip,
    });
    res.status(201).json({ success: true, data });
  })
);

clientRouter.get(
  "/orders/my",
  authenticate,
  asyncHandler(async (req, res) => {
    const data = await orderService.listOrders({ userId: req.user!.id });
    res.json({ success: true, data });
  })
);

clientRouter.get(
  "/orders/:idOrCode",
  authenticate,
  asyncHandler(async (req, res) => {
    const order = await orderService.getOrderDetail(
      String(req.params.idOrCode)
    );
    if (
      req.user!.role === "CUSTOMER" &&
      order.userId !== req.user!.id
    ) {
      res.status(403).json({
        success: false,
        error: {
          code: "FORBIDDEN",
          message: "Không được xem đơn hàng của tài khoản khác.",
        },
      });
      return;
    }
    res.json({ success: true, data: order });
  })
);

clientRouter.post(
  "/orders/:id/pay",
  authenticate,
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        provider: z.enum(["VNPAY", "PAYOS"]),
      })
      .parse(req.body);

    const data = await paymentService.createPaymentIntent({
      orderId: String(req.params.id),
      provider: body.provider,
      clientIp: req.ip,
    });
    res.json({ success: true, data });
  })
);

clientRouter.post(
  "/orders/:id/cancel",
  authenticate,
  asyncHandler(async (req, res) => {
    const order = await orderService.getOrderDetail(String(req.params.id));
    if (req.user!.role === "CUSTOMER" && order.userId !== req.user!.id) {
      res.status(403).json({
        success: false,
        error: { code: "FORBIDDEN", message: "Không có quyền hủy đơn này." },
      });
      return;
    }
    const data = await orderService.cancelOrder(
      order.id,
      req.user!.id,
      req.body?.reason
    );
    res.json({ success: true, data });
  })
);

// ===========================================================================
// 5. E-WARRANTY PUBLIC LOOKUP & CUSTOMER SUPPORT TICKETS
// ===========================================================================
clientRouter.get(
  "/warranty/lookup",
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || "");
    const data = await warrantyService.lookup(q);
    res.json({ success: true, data });
  })
);

clientRouter.get(
  "/warranty/my",
  authenticate,
  asyncHandler(async (req, res) => {
    const data = await warrantyService.listCustomerWarranties(req.user!.id);
    res.json({ success: true, data });
  })
);

clientRouter.get(
  "/tickets/my",
  authenticate,
  asyncHandler(async (req, res) => {
    const data = await ticketService.listTickets({ customerId: req.user!.id });
    res.json({ success: true, data });
  })
);

clientRouter.post(
  "/tickets",
  authenticate,
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        category: z.nativeEnum(TicketCategory).default(TicketCategory.TECHNICAL),
        priority: z.nativeEnum(TicketPriority).optional(),
        subject: z.string().min(4),
        message: z.string().min(5),
        orderCode: z.string().optional(),
        serialNumber: z.string().optional(),
      })
      .parse(req.body);

    const data = await ticketService.createTicket({
      customerId: req.user!.id,
      ...body,
    });
    res.status(201).json({ success: true, data });
  })
);

clientRouter.get(
  "/tickets/:id",
  authenticate,
  asyncHandler(async (req, res) => {
    const data = await ticketService.getTicketById(String(req.params.id), {
      id: req.user!.id,
      role: req.user!.role,
    });
    res.json({ success: true, data });
  })
);

clientRouter.post(
  "/tickets/:id/messages",
  authenticate,
  asyncHandler(async (req, res) => {
    const { message } = z
      .object({ message: z.string().min(1) })
      .parse(req.body);
    const data = await ticketService.addMessage({
      ticketId: String(req.params.id),
      senderId: req.user!.id,
      senderRole: req.user!.role,
      message,
    });
    res.json({ success: true, data });
  })
);
