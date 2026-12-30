import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../middleware/error";
import { paymentService } from "../services/payment.service";

export const webhookRouter = Router();

/**
 * VNPay IPN / Return Callback Endpoint (GET or POST)
 * Verifies cryptographic HMAC-SHA512 signature (vnp_SecureHash) and updates paymentStatus = PAID
 */
webhookRouter.get(
  "/vnpay",
  asyncHandler(async (req, res) => {
    const query: Record<string, string> = {};
    for (const [k, v] of Object.entries(req.query)) {
      if (typeof v === "string") query[k] = v;
    }
    const result = await paymentService.handleVnpayWebhook(query);
    res.json({ success: true, data: result });
  })
);

webhookRouter.post(
  "/vnpay",
  asyncHandler(async (req, res) => {
    const result = await paymentService.handleVnpayWebhook(
      req.body as Record<string, string>
    );
    res.json({ success: true, data: result });
  })
);

/**
 * PayOS Webhook Endpoint
 * Verifies cryptographic HMAC-SHA256 signature and updates paymentStatus = PAID
 */
webhookRouter.post(
  "/payos",
  asyncHandler(async (req, res) => {
    const result = await paymentService.handlePayosWebhook(req.body);
    res.json({ success: true, data: result });
  })
);

/**
 * Interactive Sandbox Bank Action Endpoint
 * Signs a real HMAC-SHA512 (VNPay) or HMAC-SHA256 (PayOS) payload and triggers the webhook pipeline
 */
webhookRouter.post(
  "/sandbox/simulate",
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        provider: z.enum(["VNPAY", "PAYOS"]),
        transactionRef: z.string().min(1),
        outcome: z.enum(["SUCCESS", "CANCELLED"]).default("SUCCESS"),
      })
      .parse(req.body);

    const data = await paymentService.simulateSandboxGatewayAction(body);
    res.json({ success: true, data });
  })
);
