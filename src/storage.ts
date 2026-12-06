import { decryptSecret, encryptSecret, maskSecret } from "./crypto";
import { getBeijingDateTime } from "./time";
import type {
  AppEnv,
  DaySignRecord,
  GotifyConfig,
  LastRunMeta,
  MaskedCredentials,
  MaskedGotifyConfig,
  MonthlyCalendarData,
  NinebotCredentials,
  NotifyMode,
  ScheduleConfig,
  StoredKvCredentials,
  StoredKvGotify,
} from "./types";

const CREDENTIALS_KV_KEY = "credentials:v1";
const LAST_RUN_KV_KEY = "meta:last_run";
const SCHEDULE_KV_KEY = "settings:schedule";
const GOTIFY_KV_KEY = "settings:gotify";
const LOGIN_WINDOW_SECONDS = 900; // 15 minutes
const LOGIN_MAX_ATTEMPTS = 5;

const DEFAULT_SCHEDULE: ScheduleConfig = {
  enabled: true,
  hour: 8,
  minute: 0,
  jitterMinutes: 0,
};
const VALID_MINUTES = new Set([0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55]);
const MAX_JITTER_MINUTES = 180;
const HEARTBEAT_STEP_MINUTES = 5;
const END_OF_DAY_MINUTE = 23 * 60 + 55;

function getEncryptionKey(env: AppEnv): string {
  const key = env.ENCRYPTION_KEY?.trim() || env.ADMIN_PASSWORD?.trim();
  if (!key) {
    throw new Error("未配置 ENCRYPTION_KEY 或 ADMIN_PASSWORD，无法对凭证加密");
  }
  return key;
}

export function getEnvCredentials(env: AppEnv): NinebotCredentials | null {
  const appId = (env.NINEBOT_APP_ID || env.NINEBOT_DEVICE_ID)?.trim();
  const authorization = env.NINEBOT_AUTHORIZATION?.trim();
  if (!appId || !authorization) return null;
  return {
    appId,
    authorization,
    source: "env",
  };
}

async function readKvCredentialsRaw(env: AppEnv): Promise<StoredKvCredentials | null> {
  const raw = await env.NINEBOT_SIGN_KV.get(CREDENTIALS_KV_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredKvCredentials>;
    if (parsed.appIdEnc && parsed.authorizationEnc && parsed.updatedAt) {
      return parsed as StoredKvCredentials;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Loads active credentials: prefers encrypted KV record if set, falls back to Cloudflare Secrets.
 */
export async function loadCredentials(env: AppEnv): Promise<NinebotCredentials | null> {
  const kvRaw = await readKvCredentialsRaw(env);
  if (kvRaw) {
    const secretKey = env.ENCRYPTION_KEY?.trim() || env.ADMIN_PASSWORD?.trim();
    if (secretKey) {
      try {
        const [appId, authorization] = await Promise.all([
          decryptSecret(kvRaw.appIdEnc, secretKey),
          decryptSecret(kvRaw.authorizationEnc, secretKey),
        ]);
        return {
          appId,
          authorization,
          source: "kv",
          updatedAt: kvRaw.updatedAt,
        };
      } catch (error) {
        console.error(
          JSON.stringify({
            event: "kv_credentials_decrypt_failed",
            error: error instanceof Error ? error.message : String(error),
          }),
        );
      }
    }
  }

  return getEnvCredentials(env);
}

export async function getMaskedCredentials(env: AppEnv): Promise<MaskedCredentials> {
  const active = await loadCredentials(env);
  const hasEnvFallback = Boolean(getEnvCredentials(env));

  if (!active) {
    return {
      configured: false,
      maskedAppId: "",
      maskedAuthorization: "",
      source: null,
      hasEnvFallback,
    };
  }

  return {
    configured: true,
    maskedAppId: maskSecret(active.appId),
    maskedAuthorization: maskSecret(active.authorization),
    source: active.source,
    hasEnvFallback,
    updatedAt: active.updatedAt,
  };
}

export async function saveCredentials(
  env: AppEnv,
  input: { appId?: string; authorization?: string },
): Promise<NinebotCredentials> {
  const secretKey = getEncryptionKey(env);
  const current = await loadCredentials(env);

  const appId = input.appId?.trim() || current?.appId || "";
  const authorization = input.authorization?.trim() || current?.authorization || "";

  if (!appId || !authorization) {
    throw new Error("X-App-Id 和 Authorization 均为必填项");
  }
  if (appId.length > 256 || authorization.length > 4096) {
    throw new Error("凭证内容长度超出合理范围");
  }

  const [appIdEnc, authorizationEnc] = await Promise.all([
    encryptSecret(appId, secretKey),
    encryptSecret(authorization, secretKey),
  ]);

  const updatedAt = getBeijingDateTime();
  const payload: StoredKvCredentials = {
    appIdEnc,
    authorizationEnc,
    updatedAt,
  };

  await env.NINEBOT_SIGN_KV.put(CREDENTIALS_KV_KEY, JSON.stringify(payload));

  return {
    appId,
    authorization,
    source: "kv",
    updatedAt,
  };
}

export async function clearKvCredentials(env: AppEnv): Promise<{ cleared: boolean; hasEnvFallback: boolean }> {
  const existing = await readKvCredentialsRaw(env);
  if (existing) {
    await env.NINEBOT_SIGN_KV.delete(CREDENTIALS_KV_KEY);
  }
  return {
    cleared: Boolean(existing),
    hasEnvFallback: Boolean(getEnvCredentials(env)),
  };
}

function calendarKey(month: string): string {
  return `calendar:${month}`;
}

export async function getMonthlyCalendar(env: AppEnv, month: string): Promise<MonthlyCalendarData> {
  const raw = await env.NINEBOT_SIGN_KV.get(calendarKey(month));
  if (!raw) {
    return { month, days: {} };
  }
  try {
    const parsed = JSON.parse(raw) as MonthlyCalendarData;
    return {
      month,
      days: parsed.days && typeof parsed.days === "object" ? parsed.days : {},
    };
  } catch {
    return { month, days: {} };
  }
}

export async function saveDayRecord(env: AppEnv, record: DaySignRecord): Promise<void> {
  const month = record.date.slice(0, 7);
  const data = await getMonthlyCalendar(env, month);
  const existing = data.days[record.date];

  // Preserve the day's first signed time & trigger if a later re-check sees "already"
  if (
    existing &&
    (existing.status === "success" || existing.status === "already") &&
    record.status === "already"
  ) {
    const triggerLabel =
      record.trigger === "cron"
        ? "定时"
        : record.trigger === "manual"
          ? "手动"
          : record.trigger === "token-update"
            ? "更新凭证"
            : "历史同步";
    data.days[record.date] = {
      ...existing,
      consecutiveDays: record.consecutiveDays ?? existing.consecutiveDays,
      logs: [
        ...existing.logs,
        `--- ${record.signedAt} (${triggerLabel}) 复查：今日已完成签到 ---`,
      ],
    };
  } else {
    data.days[record.date] = record;
  }

  await env.NINEBOT_SIGN_KV.put(calendarKey(month), JSON.stringify(data));
}

/**
 * Merges signed dates returned by Ninebot's official v2/calendar into monthly KV records.
 * Existing local records with status "success" or "already" are never overwritten.
 */
export async function mergeOfficialSignedDates(
  env: AppEnv,
  signedDates: string[],
): Promise<{ added: number; totalSynced: number }> {
  if (signedDates.length === 0) {
    return { added: 0, totalSynced: 0 };
  }

  const byMonth = new Map<string, string[]>();
  for (const date of signedDates) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const month = date.slice(0, 7);
    const list = byMonth.get(month) ?? [];
    list.push(date);
    byMonth.set(month, list);
  }

  const nowDateTime = getBeijingDateTime();
  let added = 0;

  for (const [month, dates] of byMonth.entries()) {
    const data = await getMonthlyCalendar(env, month);
    let dirty = false;

    for (const date of dates) {
      const existing = data.days[date];
      if (existing && (existing.status === "success" || existing.status === "already" || existing.status === "synced")) {
        continue;
      }

      data.days[date] = {
        date,
        status: "synced",
        consecutiveDays: null,
        signedAt: nowDateTime,
        trigger: "sync",
        durationMs: 0,
        summary: "历史同步（九号出行已签）",
        logs: ["该记录同步自九号出行，当天已完成签到。"],
      };
      added += 1;
      dirty = true;
    }

    if (dirty) {
      await env.NINEBOT_SIGN_KV.put(calendarKey(month), JSON.stringify(data));
    }
  }

  return { added, totalSynced: signedDates.length };
}

/**
 * Counts total distinct signed days across all stored monthly calendar records in KV.
 */
export async function getTotalSignedDays(env: AppEnv): Promise<number> {
  const keys: string[] = [];
  let cursor: string | undefined;

  do {
    const listed = await env.NINEBOT_SIGN_KV.list({ prefix: "calendar:", cursor });
    for (const k of listed.keys) {
      keys.push(k.name);
    }
    cursor = listed.list_complete ? undefined : listed.cursor;
  } while (cursor);

  if (keys.length === 0) return 0;

  const rawList = await Promise.all(keys.map((key) => env.NINEBOT_SIGN_KV.get(key)));
  const signedDates = new Set<string>();

  for (const raw of rawList) {
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw) as MonthlyCalendarData;
      if (!parsed.days || typeof parsed.days !== "object") continue;
      for (const [date, rec] of Object.entries(parsed.days)) {
        if (
          rec &&
          (rec.status === "success" || rec.status === "already" || rec.status === "synced")
        ) {
          signedDates.add(date);
        }
      }
    } catch {
      // ignore malformed entry
    }
  }

  return signedDates.size;
}

export async function saveLastRunMeta(env: AppEnv, meta: LastRunMeta): Promise<void> {
  await env.NINEBOT_SIGN_KV.put(LAST_RUN_KV_KEY, JSON.stringify(meta));
}

export async function getLastRunMeta(env: AppEnv): Promise<LastRunMeta | null> {
  const raw = await env.NINEBOT_SIGN_KV.get(LAST_RUN_KV_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as LastRunMeta;
  } catch {
    return null;
  }
}

export async function getScheduleConfig(env: AppEnv): Promise<ScheduleConfig> {
  const raw = await env.NINEBOT_SIGN_KV.get(SCHEDULE_KV_KEY);
  if (!raw) return { ...DEFAULT_SCHEDULE };
  try {
    const parsed = JSON.parse(raw) as Partial<ScheduleConfig>;
    const hour =
      typeof parsed.hour === "number" && Number.isInteger(parsed.hour) && parsed.hour >= 0 && parsed.hour <= 23
        ? parsed.hour
        : DEFAULT_SCHEDULE.hour;
    const minute =
      typeof parsed.minute === "number" && VALID_MINUTES.has(parsed.minute)
        ? parsed.minute
        : DEFAULT_SCHEDULE.minute;
    const jitterMinutes =
      typeof parsed.jitterMinutes === "number" &&
      Number.isInteger(parsed.jitterMinutes) &&
      parsed.jitterMinutes >= 0 &&
      parsed.jitterMinutes <= MAX_JITTER_MINUTES
        ? parsed.jitterMinutes
        : DEFAULT_SCHEDULE.jitterMinutes;
    return {
      enabled: typeof parsed.enabled === "boolean" ? parsed.enabled : DEFAULT_SCHEDULE.enabled,
      hour,
      minute,
      jitterMinutes,
      updatedAt: parsed.updatedAt,
    };
  } catch {
    return { ...DEFAULT_SCHEDULE };
  }
}

export async function saveScheduleConfig(
  env: AppEnv,
  input: { enabled: boolean; hour: number; minute: number; jitterMinutes?: number },
): Promise<ScheduleConfig> {
  if (typeof input.enabled !== "boolean") {
    throw new Error("enabled 必须为布尔值");
  }
  if (!Number.isInteger(input.hour) || input.hour < 0 || input.hour > 23) {
    throw new Error("小时必须为 0 ~ 23 的整数");
  }
  if (!VALID_MINUTES.has(input.minute)) {
    throw new Error("分钟必须为 5 的倍数（0 ~ 55）");
  }
  const jitterMinutes = input.jitterMinutes ?? 0;
  if (!Number.isInteger(jitterMinutes) || jitterMinutes < 0 || jitterMinutes > MAX_JITTER_MINUTES) {
    throw new Error(`随机浮动时间必须为 0 ~ ${MAX_JITTER_MINUTES} 的整数分钟`);
  }

  const next: ScheduleConfig = {
    enabled: input.enabled,
    hour: input.hour,
    minute: input.minute,
    jitterMinutes,
    updatedAt: getBeijingDateTime(),
  };
  await env.NINEBOT_SIGN_KV.put(SCHEDULE_KV_KEY, JSON.stringify(next));
  return next;
}

/**
 * Deterministically picks a daily target minute (on 5-minute heartbeat boundaries)
 * strictly within [startTime, min(23:55, startTime + jitterMinutes)].
 * Different dates and different salts yield uniformly distributed random slots without extra KV writes.
 */
export async function computeDailyTargetMinutes(params: {
  date: string;
  schedule: ScheduleConfig;
  salt: string;
}): Promise<{ targetTotalMinutes: number; windowEndTotalMinutes: number }> {
  const { date, schedule, salt } = params;
  const baseTotal = schedule.hour * 60 + schedule.minute;
  const effectiveJitter = Math.max(0, Math.min(MAX_JITTER_MINUTES, schedule.jitterMinutes || 0));
  const windowEndTotalMinutes = Math.min(END_OF_DAY_MINUTE, baseTotal + effectiveJitter);

  if (effectiveJitter < HEARTBEAT_STEP_MINUTES || windowEndTotalMinutes <= baseTotal) {
    return { targetTotalMinutes: baseTotal, windowEndTotalMinutes };
  }

  const maxSlots = Math.floor((windowEndTotalMinutes - baseTotal) / HEARTBEAT_STEP_MINUTES);
  const seed = `${date}:${schedule.hour}:${schedule.minute}:${effectiveJitter}:${schedule.updatedAt ?? ""}:${salt}`;
  const digest = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(seed)),
  );
  const randUint32 =
    ((digest[0] << 24) | (digest[1] << 16) | (digest[2] << 8) | digest[3]) >>> 0;
  const chosenSlot = randUint32 % (maxSlots + 1);

  return {
    targetTotalMinutes: baseTotal + chosenSlot * HEARTBEAT_STEP_MINUTES,
    windowEndTotalMinutes,
  };
}

/**
 * Decides whether a 5-minute heartbeat cron tick should execute sign-in right now.
 * Prevents duplicate runs after today is already signed and avoids repeated failure spam.
 */
export function evaluateScheduleTick(params: {
  schedule: ScheduleConfig;
  nowHour: number;
  nowMinute: number;
  todayRecord: DaySignRecord | null;
  credentialsUpdatedAt?: string;
  /** Optional pre-computed daily target minute (from computeDailyTargetMinutes) */
  targetTotalMinutes?: number;
}): { shouldRun: boolean; reason: string } {
  const { schedule, nowHour, nowMinute, todayRecord, credentialsUpdatedAt, targetTotalMinutes } =
    params;

  if (!schedule.enabled) {
    return { shouldRun: false, reason: "schedule_disabled" };
  }

  const nowTotal = nowHour * 60 + nowMinute;
  const targetTotal =
    typeof targetTotalMinutes === "number"
      ? targetTotalMinutes
      : schedule.hour * 60 + schedule.minute;
  if (nowTotal < targetTotal) {
    return { shouldRun: false, reason: "before_scheduled_time" };
  }

  if (todayRecord) {
    if (
      todayRecord.status === "success" ||
      todayRecord.status === "already" ||
      todayRecord.status === "synced"
    ) {
      return { shouldRun: false, reason: "already_signed_today" };
    }

    if (todayRecord.status === "failed") {
      // Allow a retry today only if credentials or schedule were updated after the failure
      const credsUpdatedAfter = Boolean(
        credentialsUpdatedAt && credentialsUpdatedAt > todayRecord.signedAt,
      );
      const scheduleUpdatedAfter = Boolean(
        schedule.updatedAt && schedule.updatedAt > todayRecord.signedAt,
      );
      if (!credsUpdatedAfter && !scheduleUpdatedAfter) {
        return { shouldRun: false, reason: "failed_already_notified_today" };
      }
    }
  }

  return { shouldRun: true, reason: "due" };
}

function getEnvGotifyConfig(env: AppEnv): GotifyConfig {
  const url = env.GOTIFY_URL?.trim().replace(/\/+$/, "") || null;
  const token = env.GOTIFY_TOKEN?.trim() || null;
  const rawMode = (env.GOTIFY_NOTIFY_MODE || "all").trim().toLowerCase();
  const notifyMode: NotifyMode = rawMode === "fail_only" ? "fail_only" : "all";
  const prioritySuccess = Number.parseInt(env.GOTIFY_PRIORITY_SUCCESS || "4", 10);
  const priorityFail = Number.parseInt(env.GOTIFY_PRIORITY_FAIL || "8", 10);

  return {
    enabled: Boolean(url && token),
    url,
    token,
    notifyMode,
    prioritySuccess: Number.isFinite(prioritySuccess) ? prioritySuccess : 4,
    priorityFail: Number.isFinite(priorityFail) ? priorityFail : 8,
    source: url && token ? "env" : null,
  };
}

async function readKvGotifyRaw(env: AppEnv): Promise<StoredKvGotify | null> {
  const raw = await env.NINEBOT_SIGN_KV.get(GOTIFY_KV_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredKvGotify>;
    if (typeof parsed.enabled === "boolean" && parsed.updatedAt) {
      return parsed as StoredKvGotify;
    }
    return null;
  } catch {
    return null;
  }
}

function maskUrl(url: string): string {
  try {
    const u = new URL(url);
    const host = u.host;
    if (host.length <= 8) return `${u.protocol}//${host}`;
    return `${u.protocol}//${host.slice(0, 4)}***${host.slice(-6)}`;
  } catch {
    return maskSecret(url);
  }
}

export async function loadGotifyConfig(env: AppEnv): Promise<GotifyConfig> {
  const envCfg = getEnvGotifyConfig(env);
  const kvRaw = await readKvGotifyRaw(env);
  if (!kvRaw) return envCfg;

  const secretKey = env.ENCRYPTION_KEY?.trim() || env.ADMIN_PASSWORD?.trim();
  if (!secretKey) return envCfg;

  try {
    const [url, token] = await Promise.all([
      kvRaw.urlEnc ? decryptSecret(kvRaw.urlEnc, secretKey) : Promise.resolve(""),
      kvRaw.tokenEnc ? decryptSecret(kvRaw.tokenEnc, secretKey) : Promise.resolve(""),
    ]);
    return {
      enabled: kvRaw.enabled,
      url: url.trim().replace(/\/+$/, "") || envCfg.url,
      token: token.trim() || envCfg.token,
      notifyMode: kvRaw.notifyMode === "fail_only" ? "fail_only" : "all",
      prioritySuccess: Number.isFinite(kvRaw.prioritySuccess) ? kvRaw.prioritySuccess : 4,
      priorityFail: Number.isFinite(kvRaw.priorityFail) ? kvRaw.priorityFail : 8,
      source: "kv",
      updatedAt: kvRaw.updatedAt,
    };
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "kv_gotify_decrypt_failed",
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    return envCfg;
  }
}

export async function getMaskedGotifyConfig(env: AppEnv): Promise<MaskedGotifyConfig> {
  const active = await loadGotifyConfig(env);
  const envCfg = getEnvGotifyConfig(env);
  const configured = Boolean(active.url && active.token);

  return {
    configured,
    enabled: active.enabled,
    maskedUrl: active.url ? maskUrl(active.url) : "",
    maskedToken: active.token ? maskSecret(active.token) : "",
    notifyMode: active.notifyMode,
    prioritySuccess: active.prioritySuccess,
    priorityFail: active.priorityFail,
    source: active.source,
    hasEnvFallback: Boolean(envCfg.url && envCfg.token),
    updatedAt: active.updatedAt,
  };
}

export async function saveGotifyConfig(
  env: AppEnv,
  input: {
    enabled: boolean;
    url?: string;
    token?: string;
    notifyMode?: string;
    prioritySuccess?: number;
    priorityFail?: number;
  },
): Promise<GotifyConfig> {
  const secretKey = getEncryptionKey(env);
  const current = await loadGotifyConfig(env);

  const url = (input.url?.trim() || current.url || "").replace(/\/+$/, "");
  const token = input.token?.trim() || current.token || "";

  if (input.enabled && (!url || !token)) {
    throw new Error("启用推送时，Gotify 地址和 App Token 均为必填项");
  }
  if (url) {
    if (url.length > 512) {
      throw new Error("Gotify 地址长度超出限制");
    }
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(url);
    } catch {
      throw new Error("Gotify 地址格式无效");
    }
    if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
      throw new Error("Gotify 地址仅支持 http:// 或 https://");
    }
    if (parsedUrl.username || parsedUrl.password) {
      throw new Error("Gotify 地址不允许包含用户名或密码");
    }
    const host = parsedUrl.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    const blockedHosts = new Set([
      "localhost",
      "127.0.0.1",
      "0.0.0.0",
      "::1",
      "169.254.169.254",
      "metadata.google.internal",
    ]);
    const isPrivateIpv4 =
      /^10\./.test(host) ||
      /^127\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host);
    const isPrivateIpv6 =
      host === "::" ||
      host.startsWith("fc") ||
      host.startsWith("fd") ||
      host.startsWith("fe80:");
    if (
      blockedHosts.has(host) ||
      host.endsWith(".localhost") ||
      host.endsWith(".local") ||
      isPrivateIpv4 ||
      isPrivateIpv6
    ) {
      throw new Error("不允许将 Gotify 地址指向本地或内网地址");
    }
  }
  if (token.length > 512) {
    throw new Error("Gotify App Token 长度超出限制");
  }

  const notifyMode: NotifyMode =
    input.notifyMode === "fail_only" ? "fail_only" : "all";
  const prioritySuccess =
    typeof input.prioritySuccess === "number" &&
    Number.isInteger(input.prioritySuccess) &&
    input.prioritySuccess >= 0 &&
    input.prioritySuccess <= 10
      ? input.prioritySuccess
      : current.prioritySuccess;
  const priorityFail =
    typeof input.priorityFail === "number" &&
    Number.isInteger(input.priorityFail) &&
    input.priorityFail >= 0 &&
    input.priorityFail <= 10
      ? input.priorityFail
      : current.priorityFail;

  const [urlEnc, tokenEnc] = await Promise.all([
    url ? encryptSecret(url, secretKey) : Promise.resolve(""),
    token ? encryptSecret(token, secretKey) : Promise.resolve(""),
  ]);

  const updatedAt = getBeijingDateTime();
  const payload: StoredKvGotify = {
    enabled: Boolean(input.enabled),
    urlEnc,
    tokenEnc,
    notifyMode,
    prioritySuccess,
    priorityFail,
    updatedAt,
  };

  await env.NINEBOT_SIGN_KV.put(GOTIFY_KV_KEY, JSON.stringify(payload));

  return {
    enabled: payload.enabled,
    url: url || null,
    token: token || null,
    notifyMode,
    prioritySuccess,
    priorityFail,
    source: "kv",
    updatedAt,
  };
}

export async function clearKvGotifyConfig(
  env: AppEnv,
): Promise<{ cleared: boolean; hasEnvFallback: boolean }> {
  const existing = await readKvGotifyRaw(env);
  if (existing) {
    await env.NINEBOT_SIGN_KV.delete(GOTIFY_KV_KEY);
  }
  const envCfg = getEnvGotifyConfig(env);
  return {
    cleared: Boolean(existing),
    hasEnvFallback: Boolean(envCfg.url && envCfg.token),
  };
}

interface LoginRateRecord {
  failures: number;
  lockedUntil?: number;
}

function rateLimitKey(ip: string): string {
  return `ratelimit:login:${ip}`;
}

export async function checkLoginRateLimit(
  env: AppEnv,
  ip: string,
): Promise<{ allowed: boolean; retryAfterSeconds: number; remainingAttempts: number }> {
  const raw = await env.NINEBOT_SIGN_KV.get(rateLimitKey(ip));
  if (!raw) {
    return { allowed: true, retryAfterSeconds: 0, remainingAttempts: LOGIN_MAX_ATTEMPTS };
  }
  try {
    const record = JSON.parse(raw) as LoginRateRecord;
    const nowSec = Math.floor(Date.now() / 1000);
    if (record.lockedUntil && record.lockedUntil > nowSec) {
      return {
        allowed: false,
        retryAfterSeconds: record.lockedUntil - nowSec,
        remainingAttempts: 0,
      };
    }
    return {
      allowed: true,
      retryAfterSeconds: 0,
      remainingAttempts: Math.max(0, LOGIN_MAX_ATTEMPTS - (record.failures || 0)),
    };
  } catch {
    return { allowed: true, retryAfterSeconds: 0, remainingAttempts: LOGIN_MAX_ATTEMPTS };
  }
}

export async function recordLoginFailure(
  env: AppEnv,
  ip: string,
): Promise<{ locked: boolean; remainingAttempts: number; retryAfterSeconds: number }> {
  const key = rateLimitKey(ip);
  const raw = await env.NINEBOT_SIGN_KV.get(key);
  let failures = 0;
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as LoginRateRecord;
      failures = parsed.failures || 0;
    } catch {
      failures = 0;
    }
  }
  failures += 1;
  const nowSec = Math.floor(Date.now() / 1000);
  const locked = failures >= LOGIN_MAX_ATTEMPTS;
  const record: LoginRateRecord = {
    failures,
    lockedUntil: locked ? nowSec + LOGIN_WINDOW_SECONDS : undefined,
  };
  await env.NINEBOT_SIGN_KV.put(key, JSON.stringify(record), { expirationTtl: LOGIN_WINDOW_SECONDS });
  return {
    locked,
    remainingAttempts: Math.max(0, LOGIN_MAX_ATTEMPTS - failures),
    retryAfterSeconds: locked ? LOGIN_WINDOW_SECONDS : 0,
  };
}

export async function clearLoginFailures(env: AppEnv, ip: string): Promise<void> {
  await env.NINEBOT_SIGN_KV.delete(rateLimitKey(ip));
}
