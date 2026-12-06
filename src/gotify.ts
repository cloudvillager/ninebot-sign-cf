import { loadGotifyConfig } from "./storage";
import { getBeijingDateTime } from "./time";
import type { AppEnv, DaySignRecord } from "./types";

export interface GotifySendResult {
  sent: boolean;
  skipped?: boolean;
  detail: string;
}

const TRIGGER_LABELS: Record<string, string> = {
  cron: "定时",
  manual: "手动",
  "token-update": "更新凭证",
  sync: "历史同步",
};

export async function isGotifyConfigured(env: AppEnv): Promise<boolean> {
  const cfg = await loadGotifyConfig(env);
  return Boolean(cfg.url && cfg.token);
}

async function postGotifyMessage(
  url: string,
  token: string,
  title: string,
  message: string,
  priority: number,
): Promise<GotifySendResult> {
  try {
    const response = await fetch(`${url}/message`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Gotify-Key": token,
      },
      body: JSON.stringify({
        title,
        message,
        priority,
        extras: {
          "client::display": {
            contentType: "text/markdown",
          },
        },
      }),
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
    });

    if (response.status >= 300 && response.status < 400) {
      return {
        sent: false,
        detail: `Gotify 地址触发了重定向 (HTTP ${response.status})，为防止泄露 Token 已中止，请填写最终地址（例如确认使用 https://）`,
      };
    }

    if (!response.ok) {
      const errBody = await response.text();
      return {
        sent: false,
        detail: `Gotify 返回 HTTP ${response.status}: ${errBody.slice(0, 150)}`,
      };
    }

    return { sent: true, detail: "Gotify 测试推送已发送" };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return { sent: false, detail: `Gotify 推送异常: ${msg}` };
  }
}

export async function sendSignResultToGotify(
  env: AppEnv,
  record: DaySignRecord,
  options?: { force?: boolean },
): Promise<GotifySendResult> {
  const cfg = await loadGotifyConfig(env);
  if (!cfg.enabled) {
    return { sent: false, skipped: true, detail: "Gotify 推送已关闭" };
  }
  if (!cfg.url || !cfg.token) {
    return { sent: false, skipped: true, detail: "未配置 Gotify 地址或 Token，已跳过推送" };
  }

  const failed = record.status === "failed";
  if (!options?.force && cfg.notifyMode === "fail_only" && !failed) {
    return { sent: false, skipped: true, detail: "当前为仅失败推送模式，今日已签到，跳过推送" };
  }

  const daysSuffix =
    record.consecutiveDays !== null ? ` · 连续 ${record.consecutiveDays} 天` : "";
  const title = failed
    ? "九号出行签到异常"
    : record.status === "success"
      ? `九号出行签到成功${daysSuffix}`
      : `九号出行今日已签到${daysSuffix}`;

  const icon = failed ? "❌" : "✅";
  const lines = [
    `${icon} **${record.summary}**`,
    "",
    `- 连续签到：${record.consecutiveDays !== null ? `**${record.consecutiveDays} 天**` : "未知"}`,
    `- 触发方式：${TRIGGER_LABELS[record.trigger] ?? record.trigger}`,
    `- 执行时间：${record.signedAt} (北京时间)`,
  ];

  const priority = failed ? cfg.priorityFail : cfg.prioritySuccess;
  return postGotifyMessage(cfg.url, cfg.token, title, lines.join("\n"), priority);
}

export async function sendGotifyTestMessage(env: AppEnv): Promise<GotifySendResult> {
  const cfg = await loadGotifyConfig(env);
  if (!cfg.url || !cfg.token) {
    return { sent: false, detail: "请先填写并保存 Gotify 地址和 App Token" };
  }

  const modeLabel = cfg.notifyMode === "fail_only" ? "仅失败告警" : "每次推送";
  return postGotifyMessage(
    cfg.url,
    cfg.token,
    "九号出行签到 · Gotify 通道测试",
    `🎉 Gotify 推送配置正常！\n\n- 推送模式：${modeLabel}\n- 成功优先级：\`${cfg.prioritySuccess}\` / 失败优先级：\`${cfg.priorityFail}\`\n- 测试时间：${getBeijingDateTime()} (北京时间)`,
    cfg.prioritySuccess,
  );
}
