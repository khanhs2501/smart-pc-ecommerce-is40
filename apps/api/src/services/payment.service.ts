import crypto from "crypto";
import { PaymentMethod, PaymentStatus } from "@prisma/client";
import { prisma } from "../prisma";
import { config } from "../config";
import { AppError } from "../middleware/error";

function sortObjectKeys(obj: Record<string, string | number>): Record<string, string> {
  const sorted: Record<string, string> = {};
  const keys = Object.keys(obj).sort();
  for (const k of keys) {
    if (obj[k] !== undefined && obj[k] !== null && obj[k] !== "") {
      sorted[k] = String(obj[k]);
    }
  }
  return sorted;
}

export function computeVnpaySecureHash(
  params: Record<string, string | number>,
  secret = config.vnpay.hashSecret
): string {
  const filtered: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(params)) {
    if (k === "vnp_SecureHash" || k === "vnp_SecureHashType") continue;
    filtered[k] = v;
  }
  const sorted = sortObjectKeys(filtered);
  const signData = Object.entries(sorted)
    .map(
      ([k, v]) =>
        `${encodeURIComponent(k)}=${encodeURIComponent(v).replace(/%20/g, "+")}`
    )
    .join("&");

  return crypto.createHmac("sha512", secret).update(signData, "utf-8").digest("hex");
}

export function computePayosSignature(
  data: Record<string, string | number>,
  checksumKey = config.payos.checksumKey
): string {
  const sorted = sortObjectKeys(data);
  const canonical = Object.entries(sorted)
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
  return crypto
    .createHmac("sha256", checksumKey)
    .update(canonical, "utf-8")
    .digest("hex");
}

export const paymentService = {
  async createPaymentIntent(input: {
    orderId: string;
    provider: "VNPAY" | "PAYOS";
    clientIp?: string;
  }) {
    const order = await prisma.order.findUnique({
      where: { id: input.orderId },
    });
    if (!order) {
      throw new AppError(404, "Không tìm thấy đơn hàng.", "ORDER_NOT_FOUND");
    }
    if (order.paymentStatus === PaymentStatus.PAID) {
      throw new AppError(400, "Đơn hàng này đã được thanh toán.", "ALREADY_PAID");
    }

    const transactionRef = `${input.provider}-${order.orderCode}-${Date.now().toString().slice(-5)}`;

    let payUrl = "";
    if (input.provider === "VNPAY") {
      const createDate = new Date()
        .toISOString()
        .replace(/[-:TZ.]/g, "")
        .slice(0, 14);
      const vnpParams: Record<string, string | number> = {
        vnp_Version: "2.1.0",
        vnp_Command: "pay",
        vnp_TmnCode: config.vnpay.tmnCode,
        vnp_Locale: "vn",
        vnp_CurrCode: "VND",
        vnp_TxnRef: transactionRef,
        vnp_OrderInfo: `Thanh toan don hang ${order.orderCode}`,
        vnp_OrderType: "computer_components",
        vnp_Amount: order.totalAmount * 100,
        vnp_ReturnUrl: config.vnpay.returnUrl,
        vnp_IpAddr: input.clientIp || "127.0.0.1",
        vnp_CreateDate: createDate,
      };
      const secureHash = computeVnpaySecureHash(vnpParams);

      if (config.vnpay.vnpUrl) {
        const sorted = sortObjectKeys(vnpParams);
        const qs = Object.entries(sorted)
          .map(
            ([k, v]) =>
              `${encodeURIComponent(k)}=${encodeURIComponent(v).replace(/%20/g, "+")}`
          )
          .join("&");
        payUrl = `${config.vnpay.vnpUrl}?${qs}&vnp_SecureHash=${secureHash}`;
      } else {
        // Built-in interactive VNPay Sandbox Gateway Simulator (executes real HMAC-SHA512 signed webhook)
        payUrl = `/payment/sandbox?provider=VNPAY&orderCode=${encodeURIComponent(order.orderCode)}&txnRef=${encodeURIComponent(transactionRef)}&amount=${order.totalAmount}`;
      }
    } else {
      // PayOS
      payUrl = `/payment/sandbox?provider=PAYOS&orderCode=${encodeURIComponent(order.orderCode)}&txnRef=${encodeURIComponent(transactionRef)}&amount=${order.totalAmount}`;
    }

    const txRecord = await prisma.paymentTransaction.create({
      data: {
        orderId: order.id,
        provider:
          input.provider === "VNPAY"
            ? PaymentMethod.VNPAY
            : PaymentMethod.PAYOS,
        transactionRef,
        amount: order.totalAmount,
        status: "PENDING",
        payUrl,
      },
    });

    return {
      transactionId: txRecord.id,
      transactionRef,
      provider: input.provider,
      amount: order.totalAmount,
      payUrl,
    };
  },

  /**
   * Processes VNPay Return / IPN Webhook with HMAC-SHA512 signature verification
   */
  async handleVnpayWebhook(queryParams: Record<string, string>) {
    const receivedHash = queryParams.vnp_SecureHash;
    if (!receivedHash) {
      throw new AppError(
        400,
        "Thiếu chữ ký bảo mật vnp_SecureHash.",
        "MISSING_WEBHOOK_SIGNATURE"
      );
    }

    const expectedHash = computeVnpaySecureHash(queryParams);
    if (expectedHash.toLowerCase() !== receivedHash.toLowerCase()) {
      throw new AppError(
        400,
        "Chữ ký HMAC-SHA512 của VNPay không hợp lệ (Phát hiện giả mạo dữ liệu).",
        "INVALID_WEBHOOK_SIGNATURE"
      );
    }

    const txnRef = queryParams.vnp_TxnRef;
    const responseCode = queryParams.vnp_ResponseCode;
    const vnpTransactionNo = queryParams.vnp_TransactionNo || `VNP-${Date.now()}`;

    const txRecord = await prisma.paymentTransaction.findUnique({
      where: { transactionRef: txnRef },
      include: { order: true },
    });
    if (!txRecord) {
      throw new AppError(
        404,
        `Không tìm thấy giao dịch thanh toán ${txnRef}.`,
        "TRANSACTION_NOT_FOUND"
      );
    }

    const isSuccess = responseCode === "00";

    const updated = await prisma.$transaction(async (tx) => {
      const updatedTx = await tx.paymentTransaction.update({
        where: { id: txRecord.id },
        data: {
          status: isSuccess ? "SUCCESS" : "FAILED",
          gatewayTransId: vnpTransactionNo,
          signatureVerified: true,
          rawCallbackJson: queryParams,
          paidAt: isSuccess ? new Date() : null,
        },
      });

      const updatedOrder = await tx.order.update({
        where: { id: txRecord.orderId },
        data: {
          paymentStatus: isSuccess ? PaymentStatus.PAID : PaymentStatus.FAILED,
        },
      });

      return { transaction: updatedTx, order: updatedOrder };
    });

    return {
      RspCode: "00",
      Message: isSuccess
        ? "Xác nhận thanh toán VNPay thành công."
        : "Đã ghi nhận giao dịch thất bại.",
      orderCode: updated.order.orderCode,
      paymentStatus: updated.order.paymentStatus,
    };
  },

  /**
   * Processes PayOS Webhook with HMAC-SHA256 signature verification
   */
  async handlePayosWebhook(payload: {
    code: string;
    desc?: string;
    data: Record<string, string | number>;
    signature: string;
  }) {
    if (!payload?.signature || !payload?.data) {
      throw new AppError(
        400,
        "Payload Webhook PayOS thiếu dữ liệu hoặc chữ ký.",
        "MISSING_WEBHOOK_SIGNATURE"
      );
    }

    const expectedSig = computePayosSignature(payload.data);
    if (expectedSig.toLowerCase() !== payload.signature.toLowerCase()) {
      throw new AppError(
        400,
        "Chữ ký HMAC-SHA256 của PayOS không hợp lệ.",
        "INVALID_WEBHOOK_SIGNATURE"
      );
    }

    const txnRef = String(payload.data.transactionRef || payload.data.orderCode || "");
    const txRecord = await prisma.paymentTransaction.findUnique({
      where: { transactionRef: txnRef },
      include: { order: true },
    });

    if (!txRecord) {
      throw new AppError(
        404,
        `Không tìm thấy giao dịch PayOS ${txnRef}.`,
        "TRANSACTION_NOT_FOUND"
      );
    }

    const isSuccess = payload.code === "00";

    const updated = await prisma.$transaction(async (tx) => {
      const updatedTx = await tx.paymentTransaction.update({
        where: { id: txRecord.id },
        data: {
          status: isSuccess ? "SUCCESS" : "FAILED",
          gatewayTransId: String(payload.data.reference || `PAYOS-${Date.now()}`),
          signatureVerified: true,
          rawCallbackJson: payload as unknown as object,
          paidAt: isSuccess ? new Date() : null,
        },
      });

      const updatedOrder = await tx.order.update({
        where: { id: txRecord.orderId },
        data: {
          paymentStatus: isSuccess ? PaymentStatus.PAID : PaymentStatus.FAILED,
        },
      });

      return { transaction: updatedTx, order: updatedOrder };
    });

    return {
      success: true,
      orderCode: updated.order.orderCode,
      paymentStatus: updated.order.paymentStatus,
    };
  },

  /**
   * Sandbox helper: Simulates the bank/gateway signing and delivering a real webhook callback
   * so demos & automated tests verify the complete cryptographic webhook pipeline.
   */
  async simulateSandboxGatewayAction(input: {
    provider: "VNPAY" | "PAYOS";
    transactionRef: string;
    outcome: "SUCCESS" | "CANCELLED";
  }) {
    const txRecord = await prisma.paymentTransaction.findUnique({
      where: { transactionRef: input.transactionRef },
      include: { order: true },
    });
    if (!txRecord) {
      throw new AppError(
        404,
        "Không tìm thấy mã tham chiếu giao dịch.",
        "TRANSACTION_NOT_FOUND"
      );
    }

    if (input.provider === "VNPAY") {
      const params: Record<string, string> = {
        vnp_Amount: String(txRecord.amount * 100),
        vnp_BankCode: "NCB",
        vnp_OrderInfo: `Thanh toan don hang ${txRecord.order.orderCode}`,
        vnp_PayDate: new Date()
          .toISOString()
          .replace(/[-:TZ.]/g, "")
          .slice(0, 14),
        vnp_ResponseCode: input.outcome === "SUCCESS" ? "00" : "24",
        vnp_TmnCode: config.vnpay.tmnCode,
        vnp_TransactionNo: `${Math.floor(10000000 + Math.random() * 89999999)}`,
        vnp_TxnRef: txRecord.transactionRef,
      };
      params.vnp_SecureHash = computeVnpaySecureHash(params);
      return this.handleVnpayWebhook(params);
    } else {
      const data: Record<string, string | number> = {
        amount: txRecord.amount,
        description: `TT ${txRecord.order.orderCode}`,
        reference: `FT${Math.floor(10000000 + Math.random() * 89999999)}`,
        transactionDateTime: new Date().toISOString(),
        transactionRef: txRecord.transactionRef,
      };
      const signature = computePayosSignature(data);
      return this.handlePayosWebhook({
        code: input.outcome === "SUCCESS" ? "00" : "01",
        desc: input.outcome === "SUCCESS" ? "success" : "cancelled",
        data,
        signature,
      });
    }
  },
};
