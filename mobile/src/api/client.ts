import { supabase } from "../lib/supabase";
import type {
  AnalyticsSummaryRequest,
  AnalyticsSummaryResponse,
  ConfirmLogPayload,
  ConfirmLogResponse,
  CreateWorkoutPayload,
  CreateWorkoutResponse,
  DevNotificationType,
  ExpenseLog,
  ExpensesListResponse,
  HealthAnalyticsQuery,
  HealthAnalyticsResponse,
  HealthDashboardResponse,
  IncomeLog,
  IncomeSourceType,
  MealLog,
  MealsListResponse,
  MeResponse,
  OnboardingPayload,
  ParsedLogDraft,
  ParseInputType,
  StepSource,
  StepsSyncResponse,
  UpdateExpensePayload,
  UpdateMealPayload,
  UpdateSettingsPayload,
  WealthAnalyticsQuery,
  WealthAnalyticsResponse,
  WealthDashboardResponse,
  WealthGrowthResponse,
  WorkoutsListResponse,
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

async function getAuthToken(): Promise<string> {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.access_token) {
    throw new ApiError("Not authenticated", 401);
  }
  return session.access_token;
}

async function parseResponse<T>(res: Response): Promise<T> {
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
    headers.Authorization = `Bearer ${await getAuthToken()}`;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });
  return parseResponse<T>(res);
}

export interface FileAttachment {
  uri: string;
  name: string;
  type: string;
  base64?: string;
}

interface MultipartField {
  name: string;
  value?: string;
  file?: FileAttachment;
}

function encodeUTF8(str: string): Uint8Array {
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(str);
  }
  const out: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let code = str.charCodeAt(i);
    if (code < 0x80) {
      out.push(code);
    } else if (code < 0x800) {
      out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code < 0xd800 || code >= 0xe000) {
      out.push(
        0xe0 | (code >> 12),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
    } else {
      i++;
      code = 0x10000 + (((code & 0x3ff) << 10) | (str.charCodeAt(i) & 0x3ff));
      out.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
    }
  }
  return new Uint8Array(out);
}

/**
 * Builds an RFC-compliant multipart/form-data payload directly as raw bytes.
 * This bypasses Expo SDK 58 / RN 0.88 FormData compatibility issues across
 * iOS, Android (Expo Go), and Web.
 */
async function buildMultipartBody(fields: MultipartField[]): Promise<{
  body: string | Uint8Array;
  contentType: string;
}> {
  const boundary = `----HealthWealthBoundary${Date.now()}${Math.random().toString(16).slice(2)}`;
  const hasBinaryFile = fields.some((f) => Boolean(f.file));

  if (!hasBinaryFile) {
    let textBody = "";
    for (const field of fields) {
      if (field.value !== undefined) {
        textBody +=
          `--${boundary}\r\n` +
          `Content-Disposition: form-data; name="${field.name}"\r\n\r\n` +
          `${field.value}\r\n`;
      }
    }
    textBody += `--${boundary}--\r\n`;
    return {
      body: textBody,
      contentType: `multipart/form-data; boundary=${boundary}`,
    };
  }

  const chunks: Uint8Array[] = [];

  for (const field of fields) {
    if (field.file) {
      const fileRes = await fetch(field.file.uri);
      const fileBytes = new Uint8Array(await fileRes.arrayBuffer());
      const safeName = field.file.name.replace(/["\r\n]/g, "_");
      const header =
        `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="${field.name}"; filename="${safeName}"\r\n` +
        `Content-Type: ${field.file.type}\r\n\r\n`;
      chunks.push(encodeUTF8(header), fileBytes, encodeUTF8("\r\n"));
    } else if (field.value !== undefined) {
      const header =
        `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="${field.name}"\r\n\r\n` +
        `${field.value}\r\n`;
      chunks.push(encodeUTF8(header));
    }
  }

  chunks.push(encodeUTF8(`--${boundary}--\r\n`));

  const totalLength = chunks.reduce((sum, c) => sum + c.byteLength, 0);
  const body = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return {
    body,
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}

async function multipartRequest<T>(
  path: string,
  fields: MultipartField[],
): Promise<T> {
  if (!API_BASE_URL) {
    throw new ApiError(
      "EXPO_PUBLIC_API_URL is not configured in mobile/.env",
      0,
    );
  }

  const token = await getAuthToken();
  const { body, contentType } = await buildMultipartBody(fields);

  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
      "Content-Type": contentType,
    },
    body: body as unknown as BodyInit,
  });
  return parseResponse<T>(res);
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

  // Phase 2 — Multimodal parse & atomic confirm
  parseLog: (params: {
    inputType: ParseInputType;
    text?: string;
    file?: FileAttachment;
  }) => {
    const fields: MultipartField[] = [
      { name: "input_type", value: params.inputType },
    ];
    if (params.text?.trim()) {
      fields.push({ name: "text", value: params.text.trim() });
    }
    if (params.file) {
      if (params.file.base64) {
        fields.push({ name: "file_base64", value: params.file.base64 });
        fields.push({ name: "file_mime", value: params.file.type });
      } else {
        fields.push({ name: "file", file: params.file });
      }
    }
    return multipartRequest<ParsedLogDraft>("/api/logs/parse", fields);
  },

  confirmLog: (payload: ConfirmLogPayload, photo?: FileAttachment) => {
    const fields: MultipartField[] = [
      { name: "payload", value: JSON.stringify(payload) },
    ];
    if (photo) {
      if (photo.base64) {
        fields.push({ name: "photo_base64", value: photo.base64 });
      } else {
        fields.push({ name: "photo", file: photo });
      }
    }
    return multipartRequest<ConfirmLogResponse>("/api/logs/confirm", fields);
  },

  // Phase 2 — Food CRUD
  getMeals: (date?: string) => {
    const qs = date ? `?date=${encodeURIComponent(date)}` : "";
    return request<MealsListResponse>(`/api/meals${qs}`);
  },

  updateMeal: (id: string, payload: UpdateMealPayload) =>
    request<MealLog>(`/api/meals/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteMeal: (id: string) =>
    request<{ deleted: string }>(`/api/meals/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),

  // Phase 2 — Expenses CRUD
  getExpenses: (date?: string) => {
    const qs = date ? `?date=${encodeURIComponent(date)}` : "";
    return request<ExpensesListResponse>(`/api/expenses${qs}`);
  },

  updateExpense: (id: string, payload: UpdateExpensePayload) =>
    request<ExpenseLog>(`/api/expenses/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteExpense: (id: string) =>
    request<{ deleted: string }>(`/api/expenses/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),

  // Phase 3 — Live Mirrored Dashboards (cached AI copy + deterministic math)
  getHealthDashboard: (date?: string) => {
    const qs = date ? `?date=${encodeURIComponent(date)}` : "";
    return request<HealthDashboardResponse>(`/api/dashboard/health${qs}`);
  },

  getWealthDashboard: (date?: string) => {
    const qs = date ? `?date=${encodeURIComponent(date)}` : "";
    return request<WealthDashboardResponse>(`/api/dashboard/wealth${qs}`);
  },

  // Phase 4 — Activity, Steps & Workouts
  syncSteps: (steps: number, source: StepSource, date?: string) =>
    request<StepsSyncResponse>("/api/activity/steps/sync", {
      method: "POST",
      body: JSON.stringify({ steps, source, date }),
    }),

  getWorkouts: (date?: string) => {
    const qs = date ? `?date=${encodeURIComponent(date)}` : "";
    return request<WorkoutsListResponse>(`/api/workouts${qs}`);
  },

  createWorkout: (payload: CreateWorkoutPayload) =>
    request<CreateWorkoutResponse>("/api/workouts", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  deleteWorkout: (id: string) =>
    request<{ deleted: string }>(`/api/workouts/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),

  // Phase 4 — Wealth Growth (Investments & Income)
  getWealthGrowth: (month?: string) => {
    const qs = month ? `?month=${encodeURIComponent(month)}` : "";
    return request<WealthGrowthResponse>(`/api/wealth/growth${qs}`);
  },

  createInvestment: (payload: { title: string; amount: number; category?: string }) =>
    request<ExpenseLog>("/api/investments", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  createIncome: (payload: {
    title: string;
    amount: number;
    source_type: IncomeSourceType;
  }) =>
    request<IncomeLog>("/api/income", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  deleteIncome: (id: string) =>
    request<{ deleted: string }>(`/api/income/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),

  // Phase 4 — Push Tokens & Dev Trigger
  registerPushToken: (expo_push_token: string, platform: "android" | "ios") =>
    request<{ status: string }>("/api/devices/push-token", {
      method: "POST",
      body: JSON.stringify({ expo_push_token, platform }),
    }),

  deletePushToken: (expo_push_token: string, platform: "android" | "ios") =>
    request<{ status: string }>("/api/devices/push-token", {
      method: "DELETE",
      body: JSON.stringify({ expo_push_token, platform }),
    }),

  triggerDevNotification: (type: DevNotificationType) =>
    request<{ triggered: string }>("/api/dev/notifications/trigger", {
      method: "POST",
      body: JSON.stringify({ type }),
    }),

  // Phase 5 — Multi-Horizon Past Analytics & Cached AI Summaries
  getHealthAnalytics: (params: HealthAnalyticsQuery, signal?: AbortSignal) => {
    const qs = new URLSearchParams();
    qs.set("horizon", params.horizon);
    if (params.anchor_date) qs.set("anchor_date", params.anchor_date);
    if (params.start_date) qs.set("start_date", params.start_date);
    if (params.end_date) qs.set("end_date", params.end_date);
    if (params.meal_type && params.meal_type !== "all") {
      qs.set("meal_type", params.meal_type);
    }
    if (params.activity_filter && params.activity_filter !== "all") {
      qs.set("activity_filter", params.activity_filter);
    }
    if (params.calorie_status && params.calorie_status !== "all") {
      qs.set("calorie_status", params.calorie_status);
    }
    return request<HealthAnalyticsResponse>(
      `/api/analytics/health?${qs.toString()}`,
      { signal },
    );
  },

  getWealthAnalytics: (params: WealthAnalyticsQuery, signal?: AbortSignal) => {
    const qs = new URLSearchParams();
    qs.set("horizon", params.horizon);
    if (params.anchor_date) qs.set("anchor_date", params.anchor_date);
    if (params.start_date) qs.set("start_date", params.start_date);
    if (params.end_date) qs.set("end_date", params.end_date);
    if (params.expense_type && params.expense_type !== "all") {
      qs.set("expense_type", params.expense_type);
    }
    if (params.category && params.category !== "all") {
      qs.set("category", params.category);
    }
    return request<WealthAnalyticsResponse>(
      `/api/analytics/wealth?${qs.toString()}`,
      { signal },
    );
  },

  getAnalyticsSummary: (
    payload: AnalyticsSummaryRequest,
    signal?: AbortSignal,
  ) =>
    request<AnalyticsSummaryResponse>("/api/analytics/summary", {
      method: "POST",
      body: JSON.stringify(payload),
      signal,
    }),
};
