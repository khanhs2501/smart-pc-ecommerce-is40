"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  apiFetch,
  clearStoredTokens,
  getStoredTokens,
  setStoredTokens,
} from "../lib/api";

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  phone?: string | null;
  address?: string | null;
  role: "CUSTOMER" | "WAREHOUSE_TECH" | "SUPPORT_SALES" | "ADMIN";
}

export interface BuilderDraftItem {
  variantId: string;
  sku: string;
  quantity: number;
}

interface AppContextValue {
  user: AuthUser | null;
  loadingAuth: boolean;
  cartCount: number;
  toast: string | null;
  builderDraft: BuilderDraftItem[];
  showToast: (msg: string) => void;
  loginWithCredentials: (email: string, password: string) => Promise<AuthUser>;
  registerAccount: (payload: {
    email: string;
    password: string;
    fullName: string;
    phone?: string;
    address?: string;
  }) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshCartCount: () => Promise<void>;
  addToCart: (variantId: string, quantity?: number) => Promise<void>;
  setBuilderDraft: React.Dispatch<React.SetStateAction<BuilderDraftItem[]>>;
  upsertBuilderSlot: (
    item: BuilderDraftItem,
    allowMultiInCategory?: boolean,
    replaceSkusInCategory?: string[]
  ) => void;
}

const BUILDER_STORAGE_KEY = "pcforge_builder_draft_v1";

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [cartCount, setCartCount] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [builderDraft, setBuilderDraft] = useState<BuilderDraftItem[]>([]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 3600);
  }, []);

  const refreshCartCount = useCallback(async () => {
    const { accessToken } = getStoredTokens();
    if (!accessToken) {
      setCartCount(0);
      return;
    }
    try {
      const cart = await apiFetch<{ totalQuantity: number }>("/cart");
      setCartCount(cart.totalQuantity || 0);
    } catch {
      setCartCount(0);
    }
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(BUILDER_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setBuilderDraft(parsed);
      }
    } catch {
      // ignore storage error
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(BUILDER_STORAGE_KEY, JSON.stringify(builderDraft));
    } catch {
      // ignore storage error
    }
  }, [builderDraft]);

  useEffect(() => {
    async function initAuth() {
      const { accessToken, refreshToken } = getStoredTokens();
      if (!accessToken && !refreshToken) {
        setLoadingAuth(false);
        return;
      }
      try {
        const me = await apiFetch<AuthUser>("/auth/me");
        setUser(me);
        await refreshCartCount();
      } catch {
        clearStoredTokens();
        setUser(null);
      } finally {
        setLoadingAuth(false);
      }
    }
    initAuth();
  }, [refreshCartCount]);

  const loginWithCredentials = useCallback(
    async (email: string, password: string) => {
      const res = await apiFetch<{
        user: AuthUser;
        accessToken: string;
        refreshToken: string;
      }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      setStoredTokens(res.accessToken, res.refreshToken);
      setUser(res.user);
      await refreshCartCount();
      showToast(`Đã đăng nhập: ${res.user.fullName}`);
      return res.user;
    },
    [refreshCartCount, showToast]
  );

  const registerAccount = useCallback(
    async (payload: {
      email: string;
      password: string;
      fullName: string;
      phone?: string;
      address?: string;
    }) => {
      const res = await apiFetch<{
        user: AuthUser;
        accessToken: string;
        refreshToken: string;
      }>("/auth/register", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setStoredTokens(res.accessToken, res.refreshToken);
      setUser(res.user);
      await refreshCartCount();
      showToast(`Chào mừng ${res.user.fullName}!`);
      return res.user;
    },
    [refreshCartCount, showToast]
  );

  const logout = useCallback(async () => {
    const { refreshToken } = getStoredTokens();
    try {
      await apiFetch("/auth/logout", {
        method: "POST",
        body: JSON.stringify({ refreshToken }),
      });
    } catch {
      // ignore
    }
    clearStoredTokens();
    setUser(null);
    setCartCount(0);
    showToast("Đã đăng xuất tài khoản.");
  }, [showToast]);

  const addToCart = useCallback(
    async (variantId: string, quantity = 1) => {
      if (!user) {
        throw new Error("Vui lòng đăng nhập tài khoản trước khi thêm vào giỏ hàng.");
      }
      const cart = await apiFetch<{ totalQuantity: number }>("/cart/items", {
        method: "POST",
        body: JSON.stringify({ variantId, quantity, mode: "ADD" }),
      });
      setCartCount(cart.totalQuantity);
      showToast("Đã thêm linh kiện vào giỏ hàng!");
    },
    [user, showToast]
  );

  const upsertBuilderSlot = useCallback(
    (
      item: BuilderDraftItem,
      allowMultiInCategory = false,
      replaceSkusInCategory: string[] = []
    ) => {
      setBuilderDraft((prev) => {
        if (allowMultiInCategory) {
          const existingIdx = prev.findIndex(
            (x) => x.variantId === item.variantId || x.sku === item.sku
          );
          if (existingIdx >= 0) {
            const copy = [...prev];
            copy[existingIdx] = {
              ...copy[existingIdx],
              quantity: copy[existingIdx].quantity + item.quantity,
            };
            return copy;
          }
          return [...prev, item];
        }
        const filtered = prev.filter(
          (x) =>
            x.variantId !== item.variantId &&
            !replaceSkusInCategory.includes(x.sku)
        );
        return [...filtered, item];
      });
    },
    []
  );

  return (
    <AppContext.Provider
      value={{
        user,
        loadingAuth,
        cartCount,
        toast,
        builderDraft,
        showToast,
        loginWithCredentials,
        registerAccount,
        logout,
        refreshCartCount,
        addToCart,
        setBuilderDraft,
        upsertBuilderSlot,
      }}
    >
      {children}
      {toast && (
        <div className="toast-banner" role="status">
          {toast}
        </div>
      )}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp must be used inside AppProvider");
  }
  return ctx;
}
