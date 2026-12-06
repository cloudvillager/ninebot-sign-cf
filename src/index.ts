import {
  SESSION_COOKIE_NAME,
  buildClearSessionCookie,
  buildSessionCookie,
  createSessionToken,
  parseCookie,
  timingSafeStringEqual,
  verifySessionToken,
} from "./crypto";
import { sendGotifyTestMessage, sendSignResultToGotify } from "./gotify";
import { getAppIconBytes } from "./icon";
import { fetchOfficialCalendar, fetchOfficialCalendarHistory, runSign } from "./ninebot";
import {
  checkLoginRateLimit,
  clearKvCredentials,
  clearKvGotifyConfig,
  clearLoginFailures,
  computeDailyTargetMinutes,
  evaluateScheduleTick,
  getLastRunMeta,
  getMaskedCredentials,
  getMaskedGotifyConfig,
  getMonthlyCalendar,
  getScheduleConfig,
  getTotalSignedDays,
  loadCredentials,
  mergeOfficialSignedDates,
  recordLoginFailure,
  saveCredentials,
  saveDayRecord,
  saveGotifyConfig,
  saveLastRunMeta,
  saveScheduleConfig,
} from "./storage";
import {
  formatHourMinute,
  getBeijingDate,
  getBeijingDateTime,
  getBeijingHourMinute,
  getBeijingMonth,
  isValidMonthString,
} from "./time";
import type { AppEnv, DaySignRecord, LastRunMeta, TriggerSource } from "./types";
import { renderDashboardHtml } from "./ui";

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

const HTML_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const MAX_JSON_BODY_BYTES = 16 * 1024;

class BadRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BadRequestError";
  }
}

function jsonResponse(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...SECURITY_HEADERS,
      ...extraHeaders,
    },
  });
}

function getClientIp(request: Request): string {
  return request.headers.get("CF-Connecting-IP") || "unknown";
}

function getAdminPassword(env: AppEnv): string | null {
  const pwd = env.ADMIN_PASSWORD?.trim();
  return pwd ? pwd : null;
}

type AuthMethod = "header" | "cookie" | null;

async function authenticateRequest(request: Request, env: AppEnv): Promise<AuthMethod> {
  const adminPassword = getAdminPassword(env);
  if (!adminPassword) return null;

  // 1. Header auth (suitable for iOS Shortcuts / curl / capture scripts)
  const authHeader = request.headers.get("Authorization")?.trim();
  if (authHeader?.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token && (await timingSafeStringEqual(token, adminPassword))) {
      return "header";
    }
  }
  const directHeader = request.headers.get("X-Admin-Password")?.trim();
  if (directHeader && (await timingSafeStringEqual(directHeader, adminPassword))) {
    return "header";
  }

  // 2. Signed HttpOnly session cookie
  const cookieToken = parseCookie(request.headers.get("Cookie"), SESSION_COOKIE_NAME);
  if (cookieToken && (await verifySessionToken(cookieToken, adminPassword))) {
    return "cookie";
  }

  return null;
}

/**
 * Defense-in-depth CSRF check for cookie-authenticated state-changing requests.
 */
function isSameOriginAllowed(request: Request, url: URL): boolean {
  const fetchSite = request.headers.get("Sec-Fetch-Site")?.trim().toLowerCase();
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return false;
  }
  const origin = request.headers.get("Origin")?.trim();
  if (origin && origin !== url.origin) {
    return false;
  }
  return true;
}

async function executeSignJob(
  env: AppEnv,
  trigger: TriggerSource,
  options?: { notify?: boolean },
): Promise<{ record: DaySignRecord; meta: LastRunMeta }> {
  const creds = await loadCredentials(env);
  if (!creds) {
    throw new Error("尚未配置九号出行凭证，请点击「更新凭证」或配置 Cloudflare Secrets");
  }

  const record = await runSign(creds, trigger);
  await saveDayRecord(env, record);

  // Best-effort sync of Ninebot official calendar (fills past APP sign-ins without overwriting local logs)
  if (record.status !== "failed") {
    const syncRes = await fetchOfficialCalendar(creds);
    if (syncRes.ok) {
      await mergeOfficialSignedDates(env, syncRes.signedDates);
    } else {
      console.error(
        JSON.stringify({
          event: "official_calendar_sync_failed",
          error: syncRes.error,
        }),
      );
    }
  }

  let notified = false;
  let notifyDetail = "未触发推送";

  if (options?.notify !== false) {
    const notifyRes = await sendSignResultToGotify(env, record);
    notified = notifyRes.sent;
    notifyDetail = notifyRes.detail;
  }

  const existingLastRun = await getLastRunMeta(env);
  const keepExistingLastRun =
    record.status === "already" &&
    existingLastRun !== null &&
    existingLastRun.status !== "failed" &&
    existingLastRun.ranAt.startsWith(record.date);

  const meta: LastRunMeta = keepExistingLastRun
    ? {
        ...existingLastRun,
        consecutiveDays: record.consecutiveDays ?? existingLastRun.consecutiveDays,
        notified,
        notifyDetail,
      }
    : {
        ranAt: record.signedAt,
        trigger,
        status: record.status,
        consecutiveDays: record.consecutiveDays,
        summary: record.summary,
        notified,
        notifyDetail,
      };

  await saveLastRunMeta(env, meta);
  return { record, meta };
}

async function parseJsonBody<T>(request: Request): Promise<T> {
  const contentLength = Number(request.headers.get("content-length") || "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_JSON_BODY_BYTES) {
    throw new BadRequestError("请求体过大");
  }
  let text: string;
  try {
    text = await request.text();
  } catch {
    throw new BadRequestError("无法读取请求体");
  }
  if (text.length > MAX_JSON_BODY_BYTES) {
    throw new BadRequestError("请求体过大");
  }
  try {
    const parsed = JSON.parse(text) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new BadRequestError("请求体必须为 JSON 对象");
    }
    return parsed as T;
  } catch (err) {
    if (err instanceof BadRequestError) throw err;
    throw new BadRequestError("请求体不是有效的 JSON");
  }
}

async function handleApiRequest(request: Request, env: AppEnv): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();
  const isHttps = url.protocol === "https:";
  const adminPassword = getAdminPassword(env);

  // Public health endpoint (minimal non-sensitive info only)
  if (method === "GET" && path === "/api/health") {
    return jsonResponse({
      ok: true,
      serverTime: getBeijingDateTime(),
    });
  }

  // Login endpoint
  if (method === "POST" && path === "/api/login") {
    if (!isSameOriginAllowed(request, url)) {
      return jsonResponse({ error: "拒绝跨站请求" }, 403);
    }
    if (!adminPassword) {
      return jsonResponse(
        {
          error:
            "服务端尚未配置 ADMIN_PASSWORD Secret，请先在 Cloudflare 后台或通过 wrangler secret put ADMIN_PASSWORD 配置后再登录。",
        },
        503,
      );
    }

    const ip = getClientIp(request);
    const rate = await checkLoginRateLimit(env, ip);
    if (!rate.allowed) {
      return jsonResponse(
        {
          error: `登录失败次数过多，请 ${Math.ceil(rate.retryAfterSeconds / 60)} 分钟后再试`,
          retryAfterSeconds: rate.retryAfterSeconds,
        },
        429,
      );
    }

    const body = await parseJsonBody<{ password?: string }>(request);
    const provided = typeof body.password === "string" ? body.password : "";
    if (!provided || !(await timingSafeStringEqual(provided, adminPassword))) {
      const failState = await recordLoginFailure(env, ip);
      const msg = failState.locked
        ? "密码错误次数过多，已暂时锁定 15 分钟"
        : `密码错误，还可尝试 ${failState.remainingAttempts} 次`;
      return jsonResponse({ error: msg, remainingAttempts: failState.remainingAttempts }, 401);
    }

    await clearLoginFailures(env, ip);
    const token = await createSessionToken(adminPassword);
    return jsonResponse({ ok: true }, 200, { "Set-Cookie": buildSessionCookie(token, isHttps) });
  }

  // Logout endpoint
  if (method === "POST" && path === "/api/logout") {
    if (!isSameOriginAllowed(request, url)) {
      return jsonResponse({ error: "拒绝跨站请求" }, 403);
    }
    return jsonResponse({ ok: true }, 200, { "Set-Cookie": buildClearSessionCookie(isHttps) });
  }

  // All remaining /api/* endpoints require authentication
  if (!adminPassword) {
    return jsonResponse(
      {
        authenticated: false,
        adminConfigured: false,
        error: "未配置 ADMIN_PASSWORD Secret，系统已拒绝访问以保护数据安全",
      },
      503,
    );
  }

  const hasHeaderAuthAttempt = Boolean(
    request.headers.get("Authorization")?.trim() ||
      request.headers.get("X-Admin-Password")?.trim(),
  );
  const clientIp = getClientIp(request);

  if (hasHeaderAuthAttempt) {
    const rate = await checkLoginRateLimit(env, clientIp);
    if (!rate.allowed) {
      return jsonResponse(
        {
          authenticated: false,
          error: `鉴权失败次数过多，请 ${Math.ceil(rate.retryAfterSeconds / 60)} 分钟后再试`,
          retryAfterSeconds: rate.retryAfterSeconds,
        },
        429,
      );
    }
  }

  const authMethod = await authenticateRequest(request, env);
  if (!authMethod) {
    if (hasHeaderAuthAttempt) {
      await recordLoginFailure(env, clientIp);
    }
    return jsonResponse({ authenticated: false, error: "未登录或凭证无效" }, 401);
  }
  if (authMethod === "header") {
    await clearLoginFailures(env, clientIp);
  }

  // Enforce same-origin CSRF protection on cookie-authenticated state-changing requests
  if (authMethod === "cookie" && method !== "GET" && method !== "HEAD") {
    if (!isSameOriginAllowed(request, url)) {
      return jsonResponse({ error: "拒绝跨站写操作请求" }, 403);
    }
  }

  // GET /api/bootstrap
  if (method === "GET" && path === "/api/bootstrap") {
    const requestedMonth = url.searchParams.get("month") || getBeijingMonth();
    const month = isValidMonthString(requestedMonth) ? requestedMonth : getBeijingMonth();
    const todayMonth = getBeijingMonth();

    const [credentials, calendar, todayCalendar, lastRun, schedule, gotify, totalSignedDays] =
      await Promise.all([
        getMaskedCredentials(env),
        getMonthlyCalendar(env, month),
        month === todayMonth ? Promise.resolve(null) : getMonthlyCalendar(env, todayMonth),
        getLastRunMeta(env),
        getScheduleConfig(env),
        getMaskedGotifyConfig(env),
        getTotalSignedDays(env),
      ]);

    const currentMonthCal = todayCalendar ?? calendar;
    let consecutiveDays: number | null =
      typeof lastRun?.consecutiveDays === "number" ? lastRun.consecutiveDays : null;
    if (consecutiveDays === null) {
      const sorted = Object.values(currentMonthCal.days).sort((a, b) =>
        b.date.localeCompare(a.date),
      );
      for (const rec of sorted) {
        if (typeof rec.consecutiveDays === "number") {
          consecutiveDays = rec.consecutiveDays;
          break;
        }
      }
    }

    const today = getBeijingDate();
    const { targetTotalMinutes } = await computeDailyTargetMinutes({
      date: today,
      schedule,
      salt: env.ENCRYPTION_KEY?.trim() || env.ADMIN_PASSWORD?.trim() || "ninebot",
    });
    const todayTargetTime = formatHourMinute(
      Math.floor(targetTotalMinutes / 60),
      targetTotalMinutes % 60,
    );

    return jsonResponse({
      authenticated: true,
      appTitle: env.APP_TITLE || "九号出行自动签到",
      today,
      currentMonth: month,
      serverTime: getBeijingDateTime(),
      consecutiveDays,
      totalSignedDays,
      todayTargetTime,
      gotify,
      credentials,
      calendar,
      lastRun,
      schedule,
    });
  }

  // GET /api/calendar
  if (method === "GET" && path === "/api/calendar") {
    const month = url.searchParams.get("month")?.trim() || getBeijingMonth();
    if (!isValidMonthString(month)) {
      return jsonResponse({ error: "month 格式应为 YYYY-MM" }, 400);
    }
    const calendar = await getMonthlyCalendar(env, month);
    return jsonResponse({ ok: true, calendar });
  }

  // POST /api/sign
  if (method === "POST" && path === "/api/sign") {
    let body: { notify?: boolean } = {};
    if (request.headers.get("content-type")?.includes("application/json")) {
      body = await parseJsonBody<{ notify?: boolean }>(request);
    }
    try {
      const { record, meta } = await executeSignJob(env, "manual", { notify: body.notify });
      return jsonResponse({ ok: record.status !== "failed", record, meta });
    } catch (error) {
      return jsonResponse(
        { ok: false, error: error instanceof Error ? error.message : String(error) },
        400,
      );
    }
  }

  // GET /api/credentials
  if (method === "GET" && path === "/api/credentials") {
    const credentials = await getMaskedCredentials(env);
    return jsonResponse({ ok: true, credentials });
  }

  // POST /api/credentials or POST /api/token (update encrypted credentials, optional immediate sign)
  if (method === "POST" && (path === "/api/credentials" || path === "/api/token")) {
    const body = await parseJsonBody<{
      appId?: string;
      xAppId?: string;
      deviceId?: string;
      authorization?: string;
      runSign?: boolean;
    }>(request);

    try {
      await saveCredentials(env, {
        appId: body.appId || body.xAppId || body.deviceId,
        authorization: body.authorization,
      });

      const credentials = await getMaskedCredentials(env);
      let signRecord: DaySignRecord | null = null;
      if (body.runSign) {
        const res = await executeSignJob(env, "token-update", { notify: true });
        signRecord = res.record;
      }

      return jsonResponse({ ok: true, credentials, signRecord });
    } catch (error) {
      return jsonResponse(
        { ok: false, error: error instanceof Error ? error.message : String(error) },
        400,
      );
    }
  }

  // DELETE /api/credentials (clear KV override and fall back to Cloudflare Secrets)
  if (method === "DELETE" && path === "/api/credentials") {
    const res = await clearKvCredentials(env);
    const credentials = await getMaskedCredentials(env);
    return jsonResponse({ ok: true, ...res, credentials });
  }

  // POST /api/sync (batch backfill full 12-month span = 13 calendar months from Ninebot v2/calendar)
  if (method === "POST" && path === "/api/sync") {
    const creds = await loadCredentials(env);
    if (!creds) {
      return jsonResponse(
        { ok: false, error: "尚未配置九号出行凭证，请先点击「更新凭证」" },
        400,
      );
    }

    let body: { month?: string; months?: number } = {};
    if (request.headers.get("content-type")?.includes("application/json")) {
      body = await parseJsonBody<{ month?: string; months?: number }>(request);
    }

    const requestedMonth = body.month?.trim();
    const endMonth =
      requestedMonth && isValidMonthString(requestedMonth) ? requestedMonth : getBeijingMonth();
    const monthsCount =
      typeof body.months === "number" && Number.isFinite(body.months)
        ? Math.max(1, Math.min(13, Math.floor(body.months)))
        : 13;

    const syncRes =
      monthsCount === 1
        ? await fetchOfficialCalendar(creds, endMonth)
        : await fetchOfficialCalendarHistory(creds, endMonth, monthsCount);

    if (!syncRes.ok) {
      return jsonResponse(
        { ok: false, error: syncRes.error || "同步官方日历失败" },
        502,
      );
    }
    const merged = await mergeOfficialSignedDates(env, syncRes.signedDates);
    const totalSignedDays = await getTotalSignedDays(env);
    return jsonResponse({
      ok: true,
      endMonth,
      monthsSynced: syncRes.monthsSynced ?? monthsCount,
      failedMonths: syncRes.failedMonths ?? [],
      signedDates: syncRes.signedDates,
      added: merged.added,
      totalSynced: merged.totalSynced,
      totalSignedDays,
    });
  }

  // GET /api/schedule
  if (method === "GET" && path === "/api/schedule") {
    const schedule = await getScheduleConfig(env);
    return jsonResponse({ ok: true, schedule });
  }

  // POST /api/schedule
  if (method === "POST" && path === "/api/schedule") {
    const body = await parseJsonBody<{
      enabled?: boolean;
      hour?: number;
      minute?: number;
      jitterMinutes?: number;
    }>(request);

    try {
      const schedule = await saveScheduleConfig(env, {
        enabled: Boolean(body.enabled),
        hour: Number(body.hour),
        minute: Number(body.minute),
        jitterMinutes: body.jitterMinutes !== undefined ? Number(body.jitterMinutes) : 0,
      });
      const { targetTotalMinutes } = await computeDailyTargetMinutes({
        date: getBeijingDate(),
        schedule,
        salt: env.ENCRYPTION_KEY?.trim() || env.ADMIN_PASSWORD?.trim() || "ninebot",
      });
      const todayTargetTime = formatHourMinute(
        Math.floor(targetTotalMinutes / 60),
        targetTotalMinutes % 60,
      );
      return jsonResponse({ ok: true, schedule, todayTargetTime });
    } catch (error) {
      return jsonResponse(
        { ok: false, error: error instanceof Error ? error.message : String(error) },
        400,
      );
    }
  }

  // GET /api/gotify
  if (method === "GET" && path === "/api/gotify") {
    const gotify = await getMaskedGotifyConfig(env);
    return jsonResponse({ ok: true, gotify });
  }

  // POST /api/gotify
  if (method === "POST" && path === "/api/gotify") {
    const body = await parseJsonBody<{
      enabled?: boolean;
      url?: string;
      token?: string;
      notifyMode?: string;
      prioritySuccess?: number;
      priorityFail?: number;
    }>(request);

    try {
      await saveGotifyConfig(env, {
        enabled: Boolean(body.enabled),
        url: body.url,
        token: body.token,
        notifyMode: body.notifyMode,
        prioritySuccess:
          body.prioritySuccess !== undefined ? Number(body.prioritySuccess) : undefined,
        priorityFail: body.priorityFail !== undefined ? Number(body.priorityFail) : undefined,
      });
      const gotify = await getMaskedGotifyConfig(env);
      return jsonResponse({ ok: true, gotify });
    } catch (error) {
      return jsonResponse(
        { ok: false, error: error instanceof Error ? error.message : String(error) },
        400,
      );
    }
  }

  // DELETE /api/gotify
  if (method === "DELETE" && path === "/api/gotify") {
    const res = await clearKvGotifyConfig(env);
    const gotify = await getMaskedGotifyConfig(env);
    return jsonResponse({ ok: true, ...res, gotify });
  }

  // POST /api/gotify/test
  if (method === "POST" && path === "/api/gotify/test") {
    const result = await sendGotifyTestMessage(env);
    return jsonResponse({ ok: result.sent, detail: result.detail }, result.sent ? 200 : 400);
  }

  return jsonResponse({ error: "Not Found" }, 404);
}

export default {
  async fetch(request: Request, env: AppEnv): Promise<Response> {
    try {
      const url = new URL(request.url);
      if (url.pathname.startsWith("/api/")) {
        return await handleApiRequest(request, env);
      }

      if (
        request.method === "GET" &&
        (url.pathname === "/icon.png" ||
          url.pathname === "/favicon.ico" ||
          url.pathname === "/apple-touch-icon.png")
      ) {
        return new Response(getAppIconBytes(), {
          status: 200,
          headers: {
            "Content-Type": "image/png",
            "Cache-Control": "public, max-age=86400",
            ...SECURITY_HEADERS,
          },
        });
      }

      if (request.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) {
        const html = renderDashboardHtml(env.APP_TITLE || "九号出行自动签到");
        return new Response(html, {
          status: 200,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "no-store",
            "Content-Security-Policy": HTML_CSP,
            ...SECURITY_HEADERS,
          },
        });
      }

      return new Response("Not Found", { status: 404, headers: SECURITY_HEADERS });
    } catch (error) {
      if (error instanceof BadRequestError) {
        return jsonResponse({ ok: false, error: error.message }, 400);
      }
      const message = error instanceof Error ? error.message : "Unknown error";
      console.error(
        JSON.stringify({
          event: "unhandled_fetch_error",
          path: new URL(request.url).pathname,
          error: message,
        }),
      );
      return jsonResponse({ error: "Internal Server Error" }, 500);
    }
  },

  async scheduled(
    controller: ScheduledController,
    env: AppEnv,
    ctx: ExecutionContext,
  ): Promise<void> {
    ctx.waitUntil(
      (async () => {
        try {
          const now = new Date();
          const today = getBeijingDate(now);
          const month = today.slice(0, 7);
          const { hour: nowHour, minute: nowMinute } = getBeijingHourMinute(now);

          const [schedule, calendar, creds] = await Promise.all([
            getScheduleConfig(env),
            getMonthlyCalendar(env, month),
            loadCredentials(env),
          ]);

          const { targetTotalMinutes } = await computeDailyTargetMinutes({
            date: today,
            schedule,
            salt: env.ENCRYPTION_KEY?.trim() || env.ADMIN_PASSWORD?.trim() || "ninebot",
          });
          const targetTimeLabel = formatHourMinute(
            Math.floor(targetTotalMinutes / 60),
            targetTotalMinutes % 60,
          );

          const decision = evaluateScheduleTick({
            schedule,
            nowHour,
            nowMinute,
            todayRecord: calendar.days[today] ?? null,
            credentialsUpdatedAt: creds?.updatedAt,
            targetTotalMinutes,
          });

          if (!decision.shouldRun) {
            console.log(
              JSON.stringify({
                event: "cron_skipped",
                cron: controller.cron,
                reason: decision.reason,
                beijingTime: formatHourMinute(nowHour, nowMinute),
                scheduledWindowStart: formatHourMinute(schedule.hour, schedule.minute),
                jitterMinutes: schedule.jitterMinutes,
                todayTargetTime: targetTimeLabel,
                enabled: schedule.enabled,
              }),
            );
            return;
          }

          console.log(
            JSON.stringify({
              event: "cron_triggered",
              cron: controller.cron,
              beijingTime: formatHourMinute(nowHour, nowMinute),
              scheduledWindowStart: formatHourMinute(schedule.hour, schedule.minute),
              jitterMinutes: schedule.jitterMinutes,
              todayTargetTime: targetTimeLabel,
            }),
          );
          const { meta } = await executeSignJob(env, "cron", { notify: true });
          console.log(JSON.stringify({ event: "cron_completed", ...meta }));
        } catch (error) {
          console.error(
            JSON.stringify({
              event: "cron_failed",
              error: error instanceof Error ? error.message : String(error),
            }),
          );
        }
      })(),
    );
  },
} satisfies ExportedHandler<AppEnv>;
