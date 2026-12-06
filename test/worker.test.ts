import { describe, expect, it } from "vitest";
import { SELF, env } from "cloudflare:test";
import {
  createSessionToken,
  decryptSecret,
  encryptSecret,
  maskSecret,
  timingSafeStringEqual,
  verifySessionToken,
} from "../src/crypto";
import {
  computeDailyTargetMinutes,
  evaluateScheduleTick,
  getMonthlyCalendar,
  getTotalSignedDays,
  mergeOfficialSignedDates,
  saveDayRecord,
} from "../src/storage";
import { getBeijingDate, getBeijingMonth, getRecentMonths, isValidMonthString } from "../src/time";

describe("crypto utilities", () => {
  it("performs constant-time string comparison", async () => {
    expect(await timingSafeStringEqual("secret-123", "secret-123")).toBe(true);
    expect(await timingSafeStringEqual("secret-123", "secret-124")).toBe(false);
    expect(await timingSafeStringEqual("short", "much-longer-string")).toBe(false);
  });

  it("encrypts and decrypts secrets with AES-GCM", async () => {
    const plaintext = "eyJhbGciOiJIUzI1NiJ9.test.payload";
    const encrypted = await encryptSecret(plaintext, "master-password");
    expect(encrypted.startsWith("v1:")).toBe(true);
    expect(encrypted).not.toContain(plaintext);

    const decrypted = await decryptSecret(encrypted, "master-password");
    expect(decrypted).toBe(plaintext);
  });

  it("signs and verifies HMAC session tokens", async () => {
    const token = await createSessionToken("admin-pass");
    expect(await verifySessionToken(token, "admin-pass")).toBe(true);
    expect(await verifySessionToken(token, "wrong-pass")).toBe(false);
    expect(await verifySessionToken(`${token}tampered`, "admin-pass")).toBe(false);
  });

  it("masks secrets safely", () => {
    expect(maskSecret("Bearer abcdefghijklmnop")).toBe("Bearer...mnop");
    expect(maskSecret("123456")).toBe("12****");
  });
});

describe("time utilities", () => {
  it("converts UTC boundary to Asia/Shanghai date correctly", () => {
    // 2026-05-01 16:30:00 UTC => 2026-05-02 00:30:00 Asia/Shanghai
    const utcDate = new Date("2026-05-01T16:30:00.000Z");
    expect(getBeijingDate(utcDate)).toBe("2026-05-02");
    expect(getBeijingMonth(utcDate)).toBe("2026-05");
  });

  it("validates YYYY-MM format and generates full 13-month year span", () => {
    expect(isValidMonthString("2026-05")).toBe(true);
    expect(isValidMonthString("2026-13")).toBe(false);
    expect(isValidMonthString("2026-5")).toBe(false);
    const span = getRecentMonths("2026-12", 13);
    expect(span).toHaveLength(13);
    expect(span[0]).toBe("2026-12");
    expect(span[12]).toBe("2025-12");
  });
});

describe("Worker HTTP & E2E flows (single-account)", () => {
  it("serves dashboard HTML on GET / with new app icon", async () => {
    const res = await SELF.fetch("https://example.com/");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");
    const html = await res.text();
    expect(html).toContain("九号出行自动签到");
    expect(html).toContain("/icon.png");
    expect(html).not.toContain("brand-badge");
    expect(html).not.toContain("accountSelect");
  });

  it("serves PNG app icon on /icon.png and /favicon.ico", async () => {
    for (const path of ["/icon.png", "/favicon.ico", "/apple-touch-icon.png"]) {
      const res = await SELF.fetch(`https://example.com${path}`);
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe("image/png");
      const buf = new Uint8Array(await res.arrayBuffer());
      // PNG magic bytes: 89 50 4E 47
      expect(buf[0]).toBe(0x89);
      expect(buf[1]).toBe(0x50);
      expect(buf[2]).toBe(0x4e);
      expect(buf[3]).toBe(0x47);
    }
  });

  it("returns minimal health status without leaking config details", async () => {
    const res = await SELF.fetch("https://example.com/api/health");
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.ok).toBe(true);
    expect(typeof body.serverTime).toBe("string");
    expect("adminConfigured" in body).toBe(false);
    expect("gotifyConfigured" in body).toBe(false);
  });

  it("sets strict security and CSP headers on HTML response", async () => {
    const res = await SELF.fetch("https://example.com/");
    expect(res.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
    expect(res.headers.get("x-frame-options")).toBe("DENY");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("handles malformed cookies and invalid JSON gracefully without 500", async () => {
    const badCookieRes = await SELF.fetch("https://example.com/api/bootstrap", {
      headers: { Cookie: "nb_session=%E0%A4%A" },
    });
    expect(badCookieRes.status).toBe(401);

    const badJsonRes = await SELF.fetch("https://example.com/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{not-json",
    });
    expect(badJsonRes.status).toBe(400);
  });

  it("blocks cross-origin CSRF attempts on cookie-authenticated write APIs", async () => {
    const loginRes = await SELF.fetch("https://example.com/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: "test-admin-secret" }),
    });
    const setCookie = loginRes.headers.get("set-cookie")!;
    expect(setCookie).toContain("SameSite=Strict");
    const cookieHeader = setCookie.split(";")[0];

    const csrfRes = await SELF.fetch("https://example.com/api/schedule", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookieHeader,
        Origin: "https://evil.example.org",
      },
      body: JSON.stringify({ enabled: false, hour: 8, minute: 0, jitterMinutes: 0 }),
    });
    expect(csrfRes.status).toBe(403);
  });

  it("rejects loopback, private LAN, and metadata URLs in Gotify config", async () => {
    for (const badUrl of [
      "http://127.0.0.1:8080",
      "http://localhost:8080",
      "http://192.168.1.10:8080",
      "http://10.0.0.5:8080",
      "http://172.16.0.1:8080",
      "http://169.254.169.254/latest",
      "https://user:pass@gotify.example.com",
    ]) {
      const res = await SELF.fetch("https://example.com/api/gotify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer test-admin-secret",
        },
        body: JSON.stringify({ enabled: true, url: badUrl, token: "token123" }),
      });
      expect(res.status).toBe(400);
    }
  });

  it("rate-limits repeated invalid Bearer header auth attempts", async () => {
    const ip = "203.0.113.99";
    for (let i = 0; i < 5; i++) {
      const res = await SELF.fetch("https://example.com/api/bootstrap", {
        headers: {
          Authorization: "Bearer wrong-guess",
          "CF-Connecting-IP": ip,
        },
      });
      expect(res.status).toBe(401);
    }
    const lockedRes = await SELF.fetch("https://example.com/api/bootstrap", {
      headers: {
        Authorization: "Bearer test-admin-secret",
        "CF-Connecting-IP": ip,
      },
    });
    expect(lockedRes.status).toBe(429);
  });

  it("blocks unauthenticated API access", async () => {
    const res = await SELF.fetch("https://example.com/api/bootstrap");
    expect(res.status).toBe(401);
  });

  it("supports login cookie, encrypted KV credentials, /api/token hot-update, and calendar read", async () => {
    // 1. Login with admin password
    const loginRes = await SELF.fetch("https://example.com/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: "test-admin-secret" }),
    });
    expect(loginRes.status).toBe(200);
    const setCookie = loginRes.headers.get("set-cookie");
    expect(setCookie).toContain("nb_session=");
    const cookieHeader = setCookie!.split(";")[0];

    // 2. Save credentials via API (stored encrypted in KV)
    const saveRes = await SELF.fetch("https://example.com/api/credentials", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader },
      body: JSON.stringify({
        appId: "appid_9876543210",
        authorization: "secret_initial_token_abcdef",
      }),
    });
    expect(saveRes.status).toBe(200);
    const saved = (await saveRes.json()) as {
      ok: boolean;
      credentials: { configured: boolean; maskedAuthorization: string; source: string };
    };
    expect(saved.ok).toBe(true);
    expect(saved.credentials.configured).toBe(true);
    expect(saved.credentials.source).toBe("kv");
    expect(saved.credentials.maskedAuthorization).not.toContain("secret_initial_token");

    // Verify raw KV value does NOT contain plaintext secret
    const rawKv = await env.NINEBOT_SIGN_KV.get("credentials:v1");
    expect(rawKv).toBeTruthy();
    expect(rawKv).not.toContain("secret_initial_token_abcdef");
    expect(rawKv).not.toContain("appid_9876543210");

    // 3. Hot-update token via Bearer header (/api/token)
    const updateRes = await SELF.fetch("https://example.com/api/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer test-admin-secret",
      },
      body: JSON.stringify({
        authorization: "refreshed_token_xyz999",
      }),
    });
    expect(updateRes.status).toBe(200);
    const updated = (await updateRes.json()) as {
      ok: boolean;
      credentials: { maskedAuthorization: string; maskedAppId: string };
    };
    expect(updated.credentials.maskedAuthorization).toContain("z999");
    expect(updated.credentials.maskedAppId).toContain("3210");

    // 4. Write a calendar record and verify re-check preserves first "success"
    await saveDayRecord(env, {
      date: "2026-05-02",
      status: "success",
      consecutiveDays: 12,
      signedAt: "2026-05-02 08:00:05",
      trigger: "cron",
      durationMs: 320,
      summary: "签到成功（连续 12 天）",
      logs: ["签到成功"],
    });

    await saveDayRecord(env, {
      date: "2026-05-02",
      status: "already",
      consecutiveDays: 12,
      signedAt: "2026-05-02 12:30:00",
      trigger: "manual",
      durationMs: 180,
      summary: "今日已完成签到（连续 12 天）",
      logs: ["手动复查"],
    });

    const calRes = await SELF.fetch("https://example.com/api/calendar?month=2026-05", {
      headers: { Cookie: cookieHeader },
    });
    expect(calRes.status).toBe(200);
    const calBody = (await calRes.json()) as {
      ok: boolean;
      calendar: { days: Record<string, { consecutiveDays: number; status: string; signedAt: string; logs: string[] }> };
    };
    expect(calBody.calendar.days["2026-05-02"]?.status).toBe("success");
    expect(calBody.calendar.days["2026-05-02"]?.signedAt).toBe("2026-05-02 08:00:05");
    expect(calBody.calendar.days["2026-05-02"]?.logs.length).toBe(2);

    // Re-checking an "already" day also preserves its original signedAt
    await saveDayRecord(env, {
      date: "2026-05-03",
      status: "already",
      consecutiveDays: 13,
      signedAt: "2026-05-03 08:01:00",
      trigger: "cron",
      durationMs: 200,
      summary: "今日已完成签到（连续 13 天）",
      logs: ["首次检测已签"],
    });
    await saveDayRecord(env, {
      date: "2026-05-03",
      status: "already",
      consecutiveDays: 13,
      signedAt: "2026-05-03 14:20:00",
      trigger: "manual",
      durationMs: 150,
      summary: "今日已完成签到（连续 13 天）",
      logs: ["下午手动复查"],
    });
    const mayAfter = await getMonthlyCalendar(env, "2026-05");
    expect(mayAfter.days["2026-05-03"]?.signedAt).toBe("2026-05-03 08:01:00");
    expect(mayAfter.days["2026-05-03"]?.trigger).toBe("cron");

    // 5. Merging official calendar dates fills missing days across months without overwriting local logs
    const mergeRes = await mergeOfficialSignedDates(env, [
      "2026-04-30",
      "2026-05-01",
      "2026-05-02",
    ]);
    expect(mergeRes.added).toBe(2);
    expect(mergeRes.totalSynced).toBe(3);

    const aprilCal = await getMonthlyCalendar(env, "2026-04");
    const mayCal = await getMonthlyCalendar(env, "2026-05");
    expect(aprilCal.days["2026-04-30"]?.status).toBe("synced");
    expect(mayCal.days["2026-05-01"]?.status).toBe("synced");
    expect(mayCal.days["2026-05-02"]?.status).toBe("success");

    // 6. Total signed days counts all distinct signed dates across months
    expect(await getTotalSignedDays(env)).toBe(4); // 04-30, 05-01, 05-02, 05-03
  });

  it("validates schedule tick evaluation rules", () => {
    const base = {
      enabled: true,
      hour: 8,
      minute: 30,
      jitterMinutes: 0,
      updatedAt: "2026-05-01 07:00:00",
    };

    expect(
      evaluateScheduleTick({ schedule: { ...base, enabled: false }, nowHour: 9, nowMinute: 0, todayRecord: null }),
    ).toEqual({ shouldRun: false, reason: "schedule_disabled" });

    expect(
      evaluateScheduleTick({ schedule: base, nowHour: 8, nowMinute: 15, todayRecord: null }),
    ).toEqual({ shouldRun: false, reason: "before_scheduled_time" });

    expect(
      evaluateScheduleTick({ schedule: base, nowHour: 8, nowMinute: 30, todayRecord: null }),
    ).toEqual({ shouldRun: true, reason: "due" });

    expect(
      evaluateScheduleTick({
        schedule: base,
        nowHour: 9,
        nowMinute: 0,
        todayRecord: {
          date: "2026-05-01",
          status: "success",
          consecutiveDays: 5,
          signedAt: "2026-05-01 08:30:02",
          trigger: "cron",
          durationMs: 100,
          summary: "ok",
          logs: [],
        },
      }),
    ).toEqual({ shouldRun: false, reason: "already_signed_today" });

    const failedRecord = {
      date: "2026-05-01",
      status: "failed" as const,
      consecutiveDays: null,
      signedAt: "2026-05-01 08:30:05",
      trigger: "cron" as const,
      durationMs: 100,
      summary: "fail",
      logs: [],
    };
    // Avoid 15-minute spam after a failure unless user updated credentials or schedule
    expect(
      evaluateScheduleTick({ schedule: base, nowHour: 8, nowMinute: 45, todayRecord: failedRecord }),
    ).toEqual({ shouldRun: false, reason: "failed_already_notified_today" });

    expect(
      evaluateScheduleTick({
        schedule: base,
        nowHour: 9,
        nowMinute: 0,
        todayRecord: failedRecord,
        credentialsUpdatedAt: "2026-05-01 08:50:00",
      }),
    ).toEqual({ shouldRun: true, reason: "due" });
  });

  it("computes deterministic daily jitter targets strictly inside configured window", async () => {
    const schedule = {
      enabled: true,
      hour: 7,
      minute: 0,
      jitterMinutes: 30,
      updatedAt: "2026-05-01 06:00:00",
    };

    const targets = new Set<number>();
    for (let day = 1; day <= 20; day++) {
      const date = `2026-05-${String(day).padStart(2, "0")}`;
      const res = await computeDailyTargetMinutes({ date, schedule, salt: "test-salt" });
      expect(res.targetTotalMinutes).toBeGreaterThanOrEqual(7 * 60);
      expect(res.targetTotalMinutes).toBeLessThanOrEqual(7 * 60 + 30);
      expect(res.targetTotalMinutes % 5).toBe(0);
      targets.add(res.targetTotalMinutes);
    }
    // Across 20 distinct days, random slot distribution should hit multiple times
    expect(targets.size).toBeGreaterThan(2);

    // Clamps cleanly before midnight when start + jitter crosses 23:55
    const lateRes = await computeDailyTargetMinutes({
      date: "2026-05-01",
      schedule: { enabled: true, hour: 23, minute: 40, jitterMinutes: 40 },
      salt: "test-salt",
    });
    expect(lateRes.windowEndTotalMinutes).toBe(23 * 60 + 55);
    expect(lateRes.targetTotalMinutes).toBeGreaterThanOrEqual(23 * 60 + 40);
    expect(lateRes.targetTotalMinutes).toBeLessThanOrEqual(23 * 60 + 55);
  });

  it("supports updating schedule with jitterMinutes via /api/schedule", async () => {
    const res = await SELF.fetch("https://example.com/api/schedule", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer test-admin-secret",
      },
      body: JSON.stringify({ enabled: true, hour: 7, minute: 10, jitterMinutes: 40 }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      todayTargetTime: string;
      schedule: { enabled: boolean; hour: number; minute: number; jitterMinutes: number };
    };
    expect(body.ok).toBe(true);
    expect(body.schedule.hour).toBe(7);
    expect(body.schedule.minute).toBe(10);
    expect(body.schedule.jitterMinutes).toBe(40);
    expect(body.todayTargetTime).toMatch(/^07:[1-5][05]$/);

    const badRes = await SELF.fetch("https://example.com/api/schedule", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer test-admin-secret",
      },
      body: JSON.stringify({ enabled: true, hour: 9, minute: 7, jitterMinutes: 30 }),
    });
    expect(badRes.status).toBe(400);

    const badJitterRes = await SELF.fetch("https://example.com/api/schedule", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer test-admin-secret",
      },
      body: JSON.stringify({ enabled: true, hour: 9, minute: 0, jitterMinutes: 999 }),
    });
    expect(badJitterRes.status).toBe(400);
  });

  it("supports encrypted Gotify config via /api/gotify without leaking plaintext", async () => {
    const saveRes = await SELF.fetch("https://example.com/api/gotify", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer test-admin-secret",
      },
      body: JSON.stringify({
        enabled: true,
        url: "https://gotify.my-private-domain.com/",
        token: "A1B2C3D4E5F6SecretGotifyToken",
        notifyMode: "fail_only",
        prioritySuccess: 3,
        priorityFail: 9,
      }),
    });
    expect(saveRes.status).toBe(200);
    const saved = (await saveRes.json()) as {
      ok: boolean;
      gotify: {
        configured: boolean;
        enabled: boolean;
        notifyMode: string;
        prioritySuccess: number;
        priorityFail: number;
        maskedToken: string;
        source: string;
      };
    };
    expect(saved.ok).toBe(true);
    expect(saved.gotify.configured).toBe(true);
    expect(saved.gotify.notifyMode).toBe("fail_only");
    expect(saved.gotify.prioritySuccess).toBe(3);
    expect(saved.gotify.priorityFail).toBe(9);
    expect(saved.gotify.source).toBe("kv");
    expect(saved.gotify.maskedToken).not.toContain("SecretGotifyToken");

    const rawKv = await env.NINEBOT_SIGN_KV.get("settings:gotify");
    expect(rawKv).toBeTruthy();
    expect(rawKv).not.toContain("SecretGotifyToken");
    expect(rawKv).not.toContain("my-private-domain.com");
  });

  it("rate-limits repeated invalid login attempts", async () => {
    const ip = "203.0.113.42";
    for (let i = 0; i < 5; i++) {
      const res = await SELF.fetch("https://example.com/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip },
        body: JSON.stringify({ password: "wrong-password" }),
      });
      expect(res.status).toBe(401);
    }
    const lockedRes = await SELF.fetch("https://example.com/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip },
      body: JSON.stringify({ password: "test-admin-secret" }),
    });
    expect(lockedRes.status).toBe(429);
  });
});
