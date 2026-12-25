import { supabase } from "../lib/supabase";
import type {
  MeResponse,
  OnboardingPayload,
  UpdateSettingsPayload,
} from "../types/api";

const API_BASE_URL = (process.env.EXPO_PUBLIC_API_URL ?? "").replace(/\/$/, "");

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  requiresAuth = true,
): Promise<T> {
  if (!API_BASE_URL) {
    throw new ApiError(
      "EXPO_PUBLIC_API_URL is not configured in mobile/.env",
      0,
    );
  }

  const headers: Record<string, string> = {
    Accept: "application/json",
    "Content-Type": "application/json",
    ...((options.headers as Record<string, string>) ?? {}),
  };

  if (requiresAuth) {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session?.access_token) {
      throw new ApiError("Not authenticated", 401);
    }
    headers.Authorization = `Bearer ${session.access_token}`;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  const text = await res.text();
  let json: unknown = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }

  if (!res.ok) {
    const message =
      json &&
      typeof json === "object" &&
      "error" in json &&
      typeof (json as { error: unknown }).error === "string"
        ? (json as { error: string }).error
        : `Request failed (HTTP ${res.status})`;
    throw new ApiError(message, res.status);
  }

  return json as T;
}

export const api = {
  health: () =>
    request<{ status: string; database: string }>("/api/health", {}, false),

  getMe: () => request<MeResponse>("/api/me"),

  completeOnboarding: (payload: OnboardingPayload) =>
    request<MeResponse>("/api/onboarding", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateSettings: (payload: UpdateSettingsPayload) =>
    request<MeResponse>("/api/profile/settings", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
};
