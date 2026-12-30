const API_BASE = process.env.NEXT_PUBLIC_API_URL || "/api/v1";

const ACCESS_TOKEN_KEY = "pcforge_access_token";
const REFRESH_TOKEN_KEY = "pcforge_refresh_token";

export function getStoredTokens() {
  if (typeof window === "undefined") {
    return { accessToken: null, refreshToken: null };
  }
  return {
    accessToken: localStorage.getItem(ACCESS_TOKEN_KEY),
    refreshToken: localStorage.getItem(REFRESH_TOKEN_KEY),
  };
}

export function setStoredTokens(accessToken: string, refreshToken: string) {
  if (typeof window === "undefined") return;
  localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
}

export function clearStoredTokens() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {},
  retryOn401 = true
): Promise<T> {
  const { accessToken, refreshToken } = getStoredTokens();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...((options.headers as Record<string, string>) || {}),
  };

  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401 && retryOn401 && refreshToken) {
    const refreshRes = await fetch(`${API_BASE}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    });

    if (refreshRes.ok) {
      const refreshJson = await refreshRes.json();
      if (refreshJson?.data?.accessToken && refreshJson?.data?.refreshToken) {
        setStoredTokens(
          refreshJson.data.accessToken,
          refreshJson.data.refreshToken
        );
        return apiFetch<T>(path, options, false);
      }
    } else {
      clearStoredTokens();
    }
  }

  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    const message =
      json?.error?.message || `Yêu cầu thất bại (HTTP ${res.status})`;
    throw new Error(message);
  }

  return json.data as T;
}

export function formatVnd(amount: number | undefined | null): string {
  return `${Number(amount || 0).toLocaleString("vi-VN")} ₫`;
}

export function formatDateTimeVi(iso: string | Date | undefined | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const ROLE_LABELS_VI: Record<string, string> = {
  CUSTOMER: "Khách hàng",
  WAREHOUSE_TECH: "Kho & Kỹ thuật Bảo hành",
  SUPPORT_SALES: "CSKH & Bán hàng",
  ADMIN: "Quản trị hệ thống (Admin)",
};

export const ORDER_STATUS_VI: Record<
  string,
  { label: string; badge: "badge-warn" | "badge-info" | "badge-ok" | "badge-err" }
> = {
  PENDING_APPROVAL: { label: "Chờ duyệt đơn", badge: "badge-warn" },
  PACKING: { label: "Đang đóng gói / Gán SN", badge: "badge-info" },
  SHIPPING: { label: "Đang giao hàng", badge: "badge-info" },
  COMPLETED: { label: "Hoàn tất (Đã kích hoạt BH)", badge: "badge-ok" },
  CANCELLED: { label: "Đã hủy", badge: "badge-err" },
};

export const TICKET_STATUS_VI: Record<
  string,
  { label: string; badge: "badge-warn" | "badge-info" | "badge-ok" }
> = {
  NEW: { label: "Mới tiếp nhận", badge: "badge-warn" },
  IN_PROGRESS: { label: "Đang xử lý", badge: "badge-info" },
  CLOSED: { label: "Đã đóng", badge: "badge-ok" },
};
