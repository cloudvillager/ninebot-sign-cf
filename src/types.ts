export type NotifyMode = "all" | "fail_only";
export type SignStatus = "success" | "already" | "synced" | "failed";
export type TriggerSource = "cron" | "manual" | "token-update" | "sync";
export type CredentialSource = "env" | "kv";

/**
 * Secrets configured via `wrangler secret put` or Cloudflare Dashboard.
 * Combined with generated `Env` from `wrangler types`.
 */
export interface RuntimeSecrets {
  ADMIN_PASSWORD?: string;
  ENCRYPTION_KEY?: string;
  /** 新版九号抓包请求头中的 X-App-Id */
  NINEBOT_APP_ID?: string;
  /** 兼容旧版环境变量名（等同于 NINEBOT_APP_ID） */
  NINEBOT_DEVICE_ID?: string;
  NINEBOT_AUTHORIZATION?: string;
  GOTIFY_URL?: string;
  GOTIFY_TOKEN?: string;
}

export type AppEnv = Env & RuntimeSecrets;

export interface NinebotCredentials {
  appId: string;
  authorization: string;
  source: CredentialSource;
  updatedAt?: string;
}

export interface MaskedCredentials {
  configured: boolean;
  maskedAppId: string;
  maskedAuthorization: string;
  source: CredentialSource | null;
  hasEnvFallback: boolean;
  updatedAt?: string;
}

export interface StoredKvCredentials {
  appIdEnc: string;
  authorizationEnc: string;
  updatedAt: string;
}

export interface DaySignRecord {
  date: string; // YYYY-MM-DD (Asia/Shanghai)
  status: SignStatus;
  consecutiveDays: number | null;
  signedAt: string; // YYYY-MM-DD HH:mm:ss (Asia/Shanghai)
  trigger: TriggerSource;
  durationMs: number;
  summary: string;
  logs: string[];
}

export interface MonthlyCalendarData {
  month: string; // YYYY-MM
  days: Record<string, DaySignRecord>; // keyed by YYYY-MM-DD
}

export interface LastRunMeta {
  ranAt: string;
  trigger: TriggerSource;
  status: SignStatus;
  consecutiveDays: number | null;
  summary: string;
  notified: boolean;
  notifyDetail?: string;
}

export interface ScheduleConfig {
  enabled: boolean;
  /** 北京时间小时 0-23 */
  hour: number;
  /** 北京时间分钟 0, 5, 10, ..., 55 */
  minute: number;
  /** 随机向后浮动分钟数（0 ~ 180，0 表示准点不浮动） */
  jitterMinutes: number;
  updatedAt?: string;
}

export interface GotifyConfig {
  enabled: boolean;
  url: string | null;
  token: string | null;
  notifyMode: NotifyMode;
  prioritySuccess: number;
  priorityFail: number;
  source: CredentialSource | null;
  updatedAt?: string;
}

export interface MaskedGotifyConfig {
  configured: boolean;
  enabled: boolean;
  maskedUrl: string;
  maskedToken: string;
  notifyMode: NotifyMode;
  prioritySuccess: number;
  priorityFail: number;
  source: CredentialSource | null;
  hasEnvFallback: boolean;
  updatedAt?: string;
}

export interface StoredKvGotify {
  enabled: boolean;
  urlEnc: string;
  tokenEnc: string;
  notifyMode: NotifyMode;
  prioritySuccess: number;
  priorityFail: number;
  updatedAt: string;
}
