import {
  afterAll,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";

const mockGetSession = jest.fn<() => Promise<{ data: { session: { access_token: string } | null } }>>();

jest.mock("../lib/supabase", () => ({
  supabase: {
    auth: {
      getSession: () => mockGetSession(),
    },
  },
}));

describe("API client", () => {
  const ORIGINAL_URL = process.env.EXPO_PUBLIC_API_URL;
  const ORIGINAL_FETCH = globalThis.fetch;

  beforeEach(() => {
    jest.resetModules();
    process.env.EXPO_PUBLIC_API_URL = "http://localhost:8090";
    mockGetSession.mockReset();
  });

  afterAll(() => {
    process.env.EXPO_PUBLIC_API_URL = ORIGINAL_URL;
    globalThis.fetch = ORIGINAL_FETCH;
  });

  it("throws 401 ApiError when session has no access token", async () => {
    mockGetSession.mockResolvedValue({ data: { session: null } });
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { api, ApiError } = require("../api/client") as typeof import("../api/client");

    await expect(api.getMe()).rejects.toThrow(ApiError);
    await expect(api.getMe()).rejects.toMatchObject({ status: 401 });
  });

  it("attaches Bearer token and fetches health dashboard with date query", async () => {
    mockGetSession.mockResolvedValue({
      data: { session: { access_token: "jwt-123" } },
    });
    const fetchMock = jest.fn<typeof fetch>().mockResolvedValue({
      ok: true,
      text: async () => JSON.stringify({ date: "2026-12-27", streak_days: 3 }),
    } as unknown as Response);
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { api } = require("../api/client") as typeof import("../api/client");
    const res = await api.getHealthDashboard("2026-12-27");

    expect(res.streak_days).toBe(3);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:8090/api/dashboard/health?date=2026-12-27",
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "Bearer jwt-123",
        }),
      }),
    );
  });

  it("sends base64 payload for parseLog audio/photo without binary FormData failure", async () => {
    mockGetSession.mockResolvedValue({
      data: { session: { access_token: "jwt-abc" } },
    });
    const fetchMock = jest.fn<typeof fetch>().mockResolvedValue({
      ok: true,
      text: async () => JSON.stringify({ meal: null, expenses: [] }),
    } as unknown as Response);
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { api } = require("../api/client") as typeof import("../api/client");
    await api.parseLog({
      inputType: "photo",
      file: {
        uri: "file:///tmp/meal.jpg",
        name: "meal.jpg",
        type: "image/jpeg",
        base64: "QUJDRA==",
      },
    });

    const [, init] = fetchMock.mock.calls[0];
    const headers = init?.headers as Record<string, string>;
    expect(init?.method).toBe("POST");
    expect(headers["Content-Type"]).toContain("multipart/form-data; boundary=");
    expect(typeof init?.body).toBe("string");
    expect(String(init?.body)).toContain('name="file_base64"');
    expect(String(init?.body)).toContain("QUJDRA==");
  });
});
