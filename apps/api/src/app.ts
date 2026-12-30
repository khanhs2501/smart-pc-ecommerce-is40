import express from "express";
import cors from "cors";
import { clientRouter } from "./routes/client.routes";
import { adminRouter } from "./routes/admin.routes";
import { webhookRouter } from "./routes/webhook.routes";
import { aiRouter } from "./routes/ai.routes";
import { errorHandler } from "./middleware/error";

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: true,
      credentials: true,
    })
  );
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true }));

  app.get("/api/v1/health", (_req, res) => {
    res.json({
      success: true,
      service: "pcforge-is40-api",
      status: "healthy",
      timestamp: new Date().toISOString(),
    });
  });

  // Explicitly separated RESTful API domains (IS-40 Architecture Requirement)
  app.use("/api/v1", clientRouter);            // Web Client Storefront & Smart PC Builder
  app.use("/api/v1/admin", adminRouter);       // Admin / Warehouse / CSKH Management Dashboard
  app.use("/api/v1/webhooks", webhookRouter);  // Payment Gateway Webhooks (VNPay / PayOS)
  app.use("/api/v1/ai", aiRouter);             // AI Configuration & Product Advisor Service

  app.use(errorHandler);
  return app;
}
