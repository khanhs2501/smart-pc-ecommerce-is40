import { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { UserRole } from "@prisma/client";
import { config } from "../config";
import { AppError } from "./error";

export interface AuthTokenPayload {
  sub: string;
  email: string;
  role: UserRole;
  fullName: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        role: UserRole;
        fullName: string;
      };
    }
  }
}

export function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    next(
      new AppError(
        401,
        "Yêu cầu đăng nhập (Thiếu JWT Access Token).",
        "UNAUTHORIZED"
      )
    );
    return;
  }

  const token = header.slice("Bearer ".length).trim();
  try {
    const decoded = jwt.verify(
      token,
      config.jwt.accessSecret
    ) as AuthTokenPayload;
    req.user = {
      id: decoded.sub,
      email: decoded.email,
      role: decoded.role,
      fullName: decoded.fullName,
    };
    next();
  } catch {
    next(
      new AppError(
        401,
        "Access Token không hợp lệ hoặc đã hết hạn.",
        "TOKEN_EXPIRED_OR_INVALID"
      )
    );
  }
}

export function optionalAuthenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    next();
    return;
  }
  const token = header.slice("Bearer ".length).trim();
  try {
    const decoded = jwt.verify(
      token,
      config.jwt.accessSecret
    ) as AuthTokenPayload;
    req.user = {
      id: decoded.sub,
      email: decoded.email,
      role: decoded.role,
      fullName: decoded.fullName,
    };
  } catch {
    // Ignore optional invalid token
  }
  next();
}

export function authorize(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, "Chưa xác thực người dùng.", "UNAUTHORIZED"));
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(
        new AppError(
          403,
          `Từ chối truy cập: Vai trò "${req.user.role}" không có quyền thực hiện nghiệp vụ này (Yêu cầu: ${allowedRoles.join(", ")}).`,
          "FORBIDDEN_RBAC"
        )
      );
      return;
    }
    next();
  };
}
