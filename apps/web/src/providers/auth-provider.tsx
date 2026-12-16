// apps/web/src/providers/auth-provider.tsx
"use client";

import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { apiClient, setAccessToken } from "@/lib/api-client";
import { useRouter } from "next/navigation";

type User = {
  id: string;
  name: string;
  email: string;
  profile?: {
    avatarUrl: string | null;
  } | null;
};

type AuthContextType = {
  user: User | null;
  isLoading: boolean;
  login: (data: any) => Promise<void>;
  register: (data: any) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    const initSession = async () => {
      try {
        const res = await apiClient("/auth/web/refresh", { method: "POST" });
        if (res.ok) {
          const data = await res.json();
          setAccessToken(data.accessToken);
          setUser(data.user);
        }
      } catch (error) {
        console.log("No active session");
      } finally {
        setIsLoading(false);
      }
    };
    initSession();
  }, []);

  const login = async (data: any) => {
    const res = await apiClient("/auth/web/login", { method: "POST", body: JSON.stringify(data) });
    if (!res.ok) throw new Error((await res.json()).message || "Login failed");
    const session = await res.json();
    setAccessToken(session.accessToken);
    setUser(session.user);
    router.push("/dashboard");
  };

  const register = async (data: any) => {
    const res = await apiClient("/auth/web/register", { method: "POST", body: JSON.stringify(data) });
    if (!res.ok) throw new Error((await res.json()).message || "Registration failed");
    const session = await res.json();
    setAccessToken(session.accessToken);
    setUser(session.user);
    router.push("/dashboard");
  };

  const logout = async () => {
  try {
    await apiClient("/auth/web/logout", {
      method: "POST",
      signal: AbortSignal.timeout(8000),
    });
  } catch (error) {
    console.warn(
      "Server logout failed or timed out. Clearing local session.",
      error
    );
  } finally {
    setAccessToken(null);
    setUser(null);
    router.replace("/login");
  }
};

  return <AuthContext.Provider value={{ user, isLoading, login, register, logout }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within an AuthProvider");
  return ctx;
};