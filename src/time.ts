const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/**
 * Returns a Date shifted into UTC+8 so getUTC* getters yield Asia/Shanghai wall-clock fields.
 */
function toBeijingShifted(date: Date = new Date()): Date {
  return new Date(date.getTime() + BEIJING_OFFSET_MS);
}

export function getBeijingDate(date: Date = new Date()): string {
  const d = toBeijingShifted(date);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

export function getBeijingMonth(date: Date = new Date()): string {
  const d = toBeijingShifted(date);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}`;
}

export function getBeijingDateTime(date: Date = new Date()): string {
  const d = toBeijingShifted(date);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())} ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}:${pad2(d.getUTCSeconds())}`;
}

export function getBeijingHourMinute(date: Date = new Date()): { hour: number; minute: number } {
  const d = toBeijingShifted(date);
  return {
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
  };
}

export function formatHourMinute(hour: number, minute: number): string {
  return `${pad2(hour)}:${pad2(minute)}`;
}

export function isValidMonthString(month: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(month);
}

export function getDaysInMonth(month: string): number {
  const [yearStr, monthStr] = month.split("-");
  const year = Number(yearStr);
  const m = Number(monthStr);
  return new Date(Date.UTC(year, m, 0)).getUTCDate();
}

export function shiftMonth(month: string, delta: number): string {
  const [yearStr, monthStr] = month.split("-");
  const d = new Date(Date.UTC(Number(yearStr), Number(monthStr) - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}`;
}

export function getRecentMonths(endMonth: string, count: number): string[] {
  const safeCount = Math.max(1, Math.min(13, Math.floor(count)));
  const months: string[] = [];
  for (let i = 0; i < safeCount; i++) {
    months.push(shiftMonth(endMonth, -i));
  }
  return months;
}
