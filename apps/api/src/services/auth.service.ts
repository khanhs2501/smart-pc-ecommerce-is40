import bcrypt from "bcryptjs";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { User, UserRole } from "@prisma/client";
import { prisma } from "../prisma";
import { config } from "../config";
import { AppError } from "../middleware/error";

function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

function sanitizeUser(user: User) {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone,
    address: user.address,
    role: user.role,
    isActive: user.isActive,
    createdAt: user.createdAt,
  };
}

async function issueTokens(user: User, userAgent?: string) {
  const accessToken = jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      fullName: user.fullName,
    },
    config.jwt.accessSecret,
    { expiresIn: config.jwt.accessExpiresIn as jwt.SignOptions["expiresIn"] }
  );

  const jti = crypto.randomUUID();
  const refreshToken = jwt.sign(
    { sub: user.id, jti, type: "refresh" },
    config.jwt.refreshSecret,
    { expiresIn: `${config.jwt.refreshExpiresInDays}d` }
  );

  const expiresAt = new Date(
    Date.now() + config.jwt.refreshExpiresInDays * 24 * 60 * 60 * 1000
  );

  await prisma.refreshToken.create({
    data: {
      tokenHash: hashToken(refreshToken),
      userId: user.id,
      userAgent: userAgent?.slice(0, 255),
      expiresAt,
    },
  });

  return { accessToken, refreshToken, expiresAt };
}

export const authService = {
  async register(input: {
    email: string;
    password: string;
    fullName: string;
    phone?: string;
    address?: string;
    userAgent?: string;
  }) {
    const email = input.email.trim().toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new AppError(409, "Email này đã được đăng ký.", "EMAIL_EXISTS");
    }

    const passwordHash = await bcrypt.hash(input.password, 10);
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        fullName: input.fullName.trim(),
        phone: input.phone?.trim(),
        address: input.address?.trim(),
        role: UserRole.CUSTOMER,
      },
    });

    const tokens = await issueTokens(user, input.userAgent);
    return {
      user: sanitizeUser(user),
      ...tokens,
    };
  },

  async login(input: {
    email: string;
    password: string;
    userAgent?: string;
  }) {
    const email = input.email.trim().toLowerCase();
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new AppError(
        401,
        "Email hoặc mật khẩu không chính xác.",
        "INVALID_CREDENTIALS"
      );
    }
    if (!user.isActive) {
      throw new AppError(
        403,
        "Tài khoản đã bị vô hiệu hóa.",
        "ACCOUNT_DISABLED"
      );
    }

    const valid = await bcrypt.compare(input.password, user.passwordHash);
    if (!valid) {
      throw new AppError(
        401,
        "Email hoặc mật khẩu không chính xác.",
        "INVALID_CREDENTIALS"
      );
    }

    const tokens = await issueTokens(user, input.userAgent);
    return {
      user: sanitizeUser(user),
      ...tokens,
    };
  },

  async refresh(refreshToken: string, userAgent?: string) {
    if (!refreshToken) {
      throw new AppError(400, "Thiếu Refresh Token.", "MISSING_REFRESH_TOKEN");
    }

    try {
      jwt.verify(refreshToken, config.jwt.refreshSecret);
    } catch {
      throw new AppError(
        401,
        "Refresh Token không hợp lệ hoặc đã hết hạn.",
        "INVALID_REFRESH_TOKEN"
      );
    }

    const tokenHash = hashToken(refreshToken);
    const stored = await prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (
      !stored ||
      stored.revokedAt ||
      stored.expiresAt.getTime() < Date.now() ||
      !stored.user.isActive
    ) {
      throw new AppError(
        401,
        "Phiên đăng nhập đã bị thu hồi hoặc hết hạn.",
        "REFRESH_TOKEN_REVOKED"
      );
    }

    await prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    const tokens = await issueTokens(stored.user, userAgent);
    return {
      user: sanitizeUser(stored.user),
      ...tokens,
    };
  },

  async logout(refreshToken?: string) {
    if (!refreshToken) return { loggedOut: true };
    const tokenHash = hashToken(refreshToken);
    await prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { loggedOut: true };
  },

  async getMe(userId: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new AppError(404, "Không tìm thấy người dùng.", "USER_NOT_FOUND");
    }
    return sanitizeUser(user);
  },

  async listUsers() {
    const users = await prisma.user.findMany({
      orderBy: { createdAt: "desc" },
    });
    return users.map(sanitizeUser);
  },

  async updateUserRole(
    targetUserId: string,
    role: UserRole,
    isActive?: boolean
  ) {
    const user = await prisma.user.update({
      where: { id: targetUserId },
      data: {
        role,
        ...(typeof isActive === "boolean" ? { isActive } : {}),
      },
    });
    return sanitizeUser(user);
  },
};
