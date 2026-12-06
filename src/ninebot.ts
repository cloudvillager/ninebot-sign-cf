import { getBeijingDate, getBeijingDateTime, getRecentMonths } from "./time";
import type { DaySignRecord, NinebotCredentials, TriggerSource } from "./types";

const ENDPOINTS = {
  sign: "https://cn-cbu-gateway.ninebot.com/portal/api/user-sign/v2/sign",
  status: "https://cn-cbu-gateway.ninebot.com/portal/api/user-sign/v2/status",
  calendar: "https://cn-cbu-gateway.ninebot.com/portal/api/user-sign/v2/calendar",
} as const;

const REQUEST_CONFIG = {
  timeoutMs: 10000,
  maxAttempts: 3,
  retryDelayMs: 1500,
} as const;

interface NinebotApiResponse<T = unknown> {
  code?: number;
  msg?: string;
  data?: T;
}

interface NinebotStatusData {
  currentSignStatus?: number;
  consecutiveDays?: number;
}

interface NinebotCalendarItem {
  sign?: number; // 1 = signed, 2 = not signed
  supplementStatus?: number;
  timestamp?: number;
}

interface NinebotCalendarData {
  serverTimestamp?: number;
  currentTimestamp?: number;
  calendarInfo?: NinebotCalendarItem[];
}

export interface OfficialCalendarSyncResult {
  ok: boolean;
  signedDates: string[];
  totalDaysReturned: number;
  monthsSynced?: number;
  failedMonths?: string[];
  error?: string;
}

function buildHeaders(authorization: string): Record<string, string> {
  // Intentionally omit Host and Accept-Encoding: Cloudflare Workers fetch() sets them automatically.
  return {
    Accept: "application/json, text/plain, */*",
    Authorization: authorization,
    "Accept-Language": "zh-CN,zh-Hans;q=0.9",
    "Content-Type": "application/json",
    Origin: "https://h5-bj.ninebot.com",
    Referer: "https://h5-bj.ninebot.com/",
    from_platform_1: "1",
    language: "zh",
    "User-Agent":
      "Mozilla/5.0 (iPhone; CPU iPhone OS 15_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Segway v6 C 609033420",
  };
}

async function fetchJsonWithRetry<T>(
  method: "GET" | "POST",
  url: string,
  authorization: string,
  body: Record<string, unknown> | null,
  logs: string[],
  maxAttempts: number = REQUEST_CONFIG.maxAttempts,
): Promise<NinebotApiResponse<T>> {
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await fetch(url, {
        method,
        headers: buildHeaders(authorization),
        body: body ? JSON.stringify(body) : undefined,
        redirect: "manual",
        signal: AbortSignal.timeout(REQUEST_CONFIG.timeoutMs),
      });

      if (response.status >= 300 && response.status < 400) {
        throw new Error(`HTTP ${response.status}: 拒绝异常重定向以保护 Authorization`);
      }

      const contentType = response.headers.get("content-type") ?? "";
      let parsed: NinebotApiResponse<T>;
      if (contentType.includes("application/json")) {
        parsed = (await response.json()) as NinebotApiResponse<T>;
      } else {
        const text = await response.text();
        throw new Error(`HTTP ${response.status}: 非 JSON 响应 (${text.slice(0, 120)})`);
      }

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${parsed.msg || response.statusText}`);
      }

      return parsed;
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      logs.push(`请求重试 (${attempt}/${maxAttempts}) ${method} 失败: ${lastError.message}`);
      if (attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, REQUEST_CONFIG.retryDelayMs));
      }
    }
  }

  throw lastError ?? new Error("未知网络错误");
}

async function fetchSignStatus(
  authorization: string,
  logs: string[],
): Promise<{ ok: true; data: NinebotStatusData } | { ok: false; error: string }> {
  try {
    const res = await fetchJsonWithRetry<NinebotStatusData>(
      "GET",
      `${ENDPOINTS.status}?t=${Date.now()}`,
      authorization,
      null,
      logs,
    );
    if (res.code === 0 && res.data) {
      return { ok: true, data: res.data };
    }
    return { ok: false, error: res.msg || `验证失败 (code=${String(res.code)})` };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, error: `登录验证异常: ${message}` };
  }
}

const TRIGGER_LABELS: Record<TriggerSource, string> = {
  cron: "定时",
  manual: "手动",
  "token-update": "更新凭证",
  sync: "历史同步",
};

export async function runSign(
  creds: NinebotCredentials,
  trigger: TriggerSource,
): Promise<DaySignRecord> {
  const startedAt = Date.now();
  const date = getBeijingDate();
  const logs: string[] = [];

  logs.push(`开始签到（${TRIGGER_LABELS[trigger]}）`);

  let record: DaySignRecord;

  try {
    const statusRes = await fetchSignStatus(creds.authorization, logs);
    if (!statusRes.ok) {
      logs.push(`登录校验失败：${statusRes.error}`);
      record = {
        date,
        status: "failed",
        consecutiveDays: null,
        signedAt: getBeijingDateTime(),
        trigger,
        durationMs: Date.now() - startedAt,
        summary: `验证失败: ${statusRes.error}`,
        logs,
      };
    } else {
      const initialDays = statusRes.data.consecutiveDays ?? 0;
      const alreadySigned = statusRes.data.currentSignStatus === 1;

      if (alreadySigned) {
        logs.push(`今日已完成签到，已经连续签到 ${initialDays} 天`);
        record = {
          date,
          status: "already",
          consecutiveDays: initialDays,
          signedAt: getBeijingDateTime(),
          trigger,
          durationMs: Date.now() - startedAt,
          summary: `今日已完成签到（连续 ${initialDays} 天）`,
          logs,
        };
      } else {
        logs.push(`今日尚未签到，正在执行签到...`);
        const signRes = await fetchJsonWithRetry(
          "POST",
          ENDPOINTS.sign,
          creds.authorization,
          { deviceId: creds.appId },
          logs,
        );

        if (signRes.code !== 0) {
          const errMsg = signRes.msg || `签到失败 (code=${String(signRes.code)})`;
          logs.push(`签到未成功：${errMsg}`);
          record = {
            date,
            status: "failed",
            consecutiveDays: initialDays,
            signedAt: getBeijingDateTime(),
            trigger,
            durationMs: Date.now() - startedAt,
            summary: `签到失败: ${errMsg}`,
            logs,
          };
        } else {
          const latestStatus = await fetchSignStatus(creds.authorization, logs);
          const finalDays = latestStatus.ok
            ? (latestStatus.data.consecutiveDays ?? initialDays + 1)
            : initialDays + 1;
          logs.push(`签到成功，已经连续签到 ${finalDays} 天`);
          record = {
            date,
            status: "success",
            consecutiveDays: finalDays,
            signedAt: getBeijingDateTime(),
            trigger,
            durationMs: Date.now() - startedAt,
            summary: `签到成功（连续 ${finalDays} 天）`,
            logs,
          };
        }
      }
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logs.push(`执行异常: ${message}`);
    record = {
      date,
      status: "failed",
      consecutiveDays: null,
      signedAt: getBeijingDateTime(),
      trigger,
      durationMs: Date.now() - startedAt,
      summary: `执行异常: ${message}`,
      logs,
    };
  }

  console.log(
    JSON.stringify({
      event: "ninebot_sign_finished",
      status: record.status,
      consecutiveDays: record.consecutiveDays,
      durationMs: record.durationMs,
      trigger,
    }),
  );

  return record;
}

/**
 * Fetches Ninebot official sign-in calendar (v2/calendar) for a specific month (signDate=YYYY-MM)
 * or the current month when signDate is omitted, and extracts all Beijing dates with sign === 1.
 */
export async function fetchOfficialCalendar(
  creds: NinebotCredentials,
  signDate?: string,
  options?: { maxAttempts?: number },
): Promise<OfficialCalendarSyncResult> {
  const logs: string[] = [];
  const query = signDate
    ? `signDate=${encodeURIComponent(signDate)}&t=${Date.now()}`
    : `t=${Date.now()}`;

  try {
    const res = await fetchJsonWithRetry<NinebotCalendarData>(
      "GET",
      `${ENDPOINTS.calendar}?${query}`,
      creds.authorization,
      null,
      logs,
      options?.maxAttempts ?? REQUEST_CONFIG.maxAttempts,
    );

    if (res.code !== 0 || !res.data || !Array.isArray(res.data.calendarInfo)) {
      return {
        ok: false,
        signedDates: [],
        totalDaysReturned: 0,
        error: res.msg || `获取官方日历失败 (code=${String(res.code)})`,
      };
    }

    const signedDates: string[] = [];
    for (const item of res.data.calendarInfo) {
      if (item.sign === 1 && typeof item.timestamp === "number" && Number.isFinite(item.timestamp)) {
        signedDates.push(getBeijingDate(new Date(item.timestamp)));
      }
    }

    return {
      ok: true,
      signedDates: Array.from(new Set(signedDates)).sort(),
      totalDaysReturned: res.data.calendarInfo.length,
      monthsSynced: 1,
    };
  } catch (error) {
    return {
      ok: false,
      signedDates: [],
      totalDaysReturned: 0,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Concurrently backfills up to 13 calendar months (full 12-month span including same month last year)
 * ending at `endMonth` in batches of 4 to stay fast and well within Cloudflare Workers subrequest limits.
 */
export async function fetchOfficialCalendarHistory(
  creds: NinebotCredentials,
  endMonth: string,
  monthsCount = 13,
): Promise<OfficialCalendarSyncResult> {
  const months = getRecentMonths(endMonth, monthsCount);
  const signedSet = new Set<string>();
  const failedMonths: string[] = [];
  let totalDaysReturned = 0;
  let succeededCount = 0;
  let firstError: string | undefined;

  const batchSize = 4;
  for (let i = 0; i < months.length; i += batchSize) {
    const batch = months.slice(i, i + batchSize);
    const batchResults = await Promise.all(
      batch.map(async (month) => ({
        month,
        result: await fetchOfficialCalendar(creds, month, { maxAttempts: 2 }),
      })),
    );

    for (const { month, result } of batchResults) {
      if (result.ok) {
        succeededCount += 1;
        totalDaysReturned += result.totalDaysReturned;
        for (const d of result.signedDates) {
          signedSet.add(d);
        }
      } else {
        failedMonths.push(month);
        if (!firstError) firstError = result.error;
      }
    }
  }

  if (succeededCount === 0) {
    return {
      ok: false,
      signedDates: [],
      totalDaysReturned: 0,
      monthsSynced: 0,
      failedMonths,
      error: firstError || "同步官方历史日历失败",
    };
  }

  return {
    ok: true,
    signedDates: Array.from(signedSet).sort(),
    totalDaysReturned,
    monthsSynced: succeededCount,
    failedMonths,
  };
}
