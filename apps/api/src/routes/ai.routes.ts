import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../middleware/error";
import { optionalAuthenticate } from "../middleware/auth";
import { aiService } from "../services/ai.service";

export const aiRouter = Router();

/**
 * Dedicated AI Configuration & Product Advisor Endpoint
 * Connects Gemini Helium Function Calling + Real PostgreSQL Inventory + Smart PC Builder Reverse Verifier
 */
aiRouter.post(
  "/advise",
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        message: z
          .string()
          .min(2, "Vui lòng nhập yêu cầu tư vấn cấu hình hoặc linh kiện."),
        previousInteractionId: z.string().optional(),
      })
      .parse(req.body);

    const data = await aiService.advise(body);
    res.json({ success: true, data });
  })
);
