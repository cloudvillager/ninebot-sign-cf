function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderDashboardHtml(appTitle: string): string {
  const safeTitle = escapeHtmlAttr(appTitle);
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <link rel="icon" type="image/png" href="/icon.png" />
  <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
  <style>
    :root {
      --bg: #f5f7fb;
      --surface: #ffffff;
      --surface-muted: #f8fafc;
      --border: #e5e7eb;
      --text: #111827;
      --text-secondary: #6b7280;
      --brand: #1e293b;
      --brand-hover: #334155;
      --brand-soft: rgba(30, 41, 59, 0.08);
      --brand-border: rgba(30, 41, 59, 0.22);
      --accent-link: #475569;
      --ok: #10b981;
      --ok-soft: rgba(16, 185, 129, 0.12);
      --fail: #dc2626;
      --fail-soft: rgba(220, 38, 38, 0.1);
      --shadow: 0 8px 28px rgba(15, 23, 42, 0.06);
      --radius: 14px;
    }

    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #0b0f19;
        --surface: #131a29;
        --surface-muted: #1a2336;
        --border: #253047;
        --text: #f3f4f6;
        --text-secondary: #9ca3af;
        --brand: #4b73d6;
        --brand-hover: #5e84e2;
        --brand-soft: rgba(75, 115, 214, 0.16);
        --brand-border: rgba(75, 115, 214, 0.35);
        --accent-link: #94a3b8;
        --ok: #34d399;
        --ok-soft: rgba(52, 211, 153, 0.15);
        --fail: #f87171;
        --fail-soft: rgba(248, 113, 113, 0.15);
        --shadow: 0 12px 32px rgba(0, 0, 0, 0.35);
      }
    }

    * { box-sizing: border-box; margin: 0; padding: 0; }
    html {
      scrollbar-gutter: stable;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
      background: var(--bg);
      color: var(--text);
      min-height: 100vh;
      line-height: 1.5;
      overflow-x: hidden;
    }

    .container {
      max-width: 960px;
      margin: 0 auto;
      padding: 20px 16px 48px;
    }

    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      box-shadow: var(--shadow);
    }

    /* Login View */
    .login-wrap {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }
    .login-card {
      width: 100%;
      max-width: 400px;
      padding: 32px 28px;
    }
    .brand-logo {
      width: 48px;
      height: 48px;
      border-radius: 12px;
      display: block;
      margin-bottom: 14px;
      box-shadow: 0 4px 12px rgba(15, 23, 42, 0.14);
    }
    .login-card h1 { font-size: 22px; margin-bottom: 6px; }
    .login-card p { color: var(--text-secondary); font-size: 14px; margin-bottom: 22px; }

    /* Form Controls */
    .field { margin-bottom: 14px; }
    .field label {
      display: block;
      font-size: 13px;
      font-weight: 600;
      margin-bottom: 6px;
      color: var(--text-secondary);
    }
    input[type="password"], input[type="text"], input[type="number"], textarea {
      width: 100%;
      padding: 10px 12px;
      border: 1px solid var(--border);
      border-radius: 10px;
      background: var(--surface-muted);
      color: var(--text);
      font-size: 14px;
      outline: none;
      transition: border-color 0.15s;
      font-family: inherit;
    }
    input:focus, textarea:focus { border-color: var(--brand); }
    input:disabled { opacity: 0.55; cursor: not-allowed; }
    .time-select-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
    }

    /* Toggle Switch */
    .switch-card {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 12px 14px;
      border-radius: 12px;
      border: 1px solid var(--border);
      background: var(--surface-muted);
      margin-bottom: 16px;
      cursor: pointer;
      user-select: none;
    }
    .toggle-wrap {
      position: relative;
      display: inline-block;
      width: 42px;
      height: 24px;
      flex-shrink: 0;
    }
    .toggle-wrap input {
      position: absolute;
      opacity: 0;
      width: 0;
      height: 0;
    }
    .toggle-slider {
      position: absolute;
      inset: 0;
      border-radius: 999px;
      background: #cbd5e1;
      transition: background-color 0.2s ease;
    }
    @media (prefers-color-scheme: dark) {
      .toggle-slider { background: #334155; }
    }
    .toggle-slider::before {
      content: "";
      position: absolute;
      width: 18px;
      height: 18px;
      left: 3px;
      top: 3px;
      border-radius: 50%;
      background: #ffffff;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.22);
      transition: transform 0.2s ease;
    }
    .toggle-wrap input:checked + .toggle-slider {
      background: var(--brand);
    }
    .toggle-wrap input:checked + .toggle-slider::before {
      transform: translateX(18px);
    }

    /* Segmented Control */
    .segmented {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 4px;
      padding: 4px;
      border-radius: 11px;
      background: var(--surface-muted);
      border: 1px solid var(--border);
    }
    .seg-btn {
      padding: 8px 10px;
      border: none;
      border-radius: 8px;
      background: transparent;
      color: var(--text-secondary);
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.16s ease;
      font-family: inherit;
    }
    .seg-btn:hover { color: var(--text); }
    .seg-btn.active {
      background: var(--surface);
      color: var(--text);
      box-shadow: 0 2px 6px rgba(15, 23, 42, 0.08);
    }
    @media (prefers-color-scheme: dark) {
      .seg-btn.active {
        background: var(--brand);
        color: #fff;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.28);
      }
    }

    /* Custom Grid Time Picker */
    .picker-wrap {
      position: relative;
    }
    .picker-trigger {
      width: 100%;
      padding: 10px 12px;
      border: 1px solid var(--border);
      border-radius: 10px;
      background: var(--surface-muted);
      color: var(--text);
      font-size: 14px;
      font-weight: 600;
      display: flex;
      align-items: center;
      justify-content: space-between;
      cursor: pointer;
      transition: border-color 0.15s, background-color 0.15s;
      font-family: inherit;
    }
    .picker-trigger:hover:not(:disabled) { border-color: var(--brand-border); }
    .picker-trigger.open { border-color: var(--brand); }
    .picker-trigger:disabled { opacity: 0.55; cursor: not-allowed; }
    .picker-arrow {
      font-size: 11px;
      color: var(--text-secondary);
      transition: transform 0.16s ease;
    }
    .picker-trigger.open .picker-arrow { transform: rotate(180deg); }
    .picker-popover {
      position: absolute;
      top: calc(100% + 6px);
      left: 0;
      right: 0;
      min-width: 220px;
      padding: 8px;
      border-radius: 12px;
      border: 1px solid var(--border);
      background: var(--surface);
      box-shadow: 0 12px 30px rgba(15, 23, 42, 0.16);
      z-index: 80;
      display: none;
    }
    .picker-popover.align-right {
      left: auto;
      right: 0;
    }
    .picker-popover.open { display: block; }
    .picker-grid {
      display: grid;
      gap: 5px;
    }
    .picker-grid-hours { grid-template-columns: repeat(6, 1fr); }
    .picker-grid-minutes { grid-template-columns: repeat(4, 1fr); }
    .picker-opt {
      padding: 7px 0;
      border: 1px solid transparent;
      border-radius: 8px;
      background: transparent;
      color: var(--text);
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
      transition: all 0.12s;
      font-family: inherit;
      text-align: center;
    }
    .picker-opt:hover {
      background: var(--brand-soft);
      border-color: var(--brand-border);
    }
    .picker-opt.active {
      background: var(--brand);
      color: #fff;
      font-weight: 700;
    }
    .helper-text {
      font-size: 12px;
      color: var(--text-secondary);
      margin-top: 6px;
      margin-bottom: 16px;
    }
    .preset-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 8px;
    }
    .chip-btn {
      padding: 4px 10px;
      font-size: 12px;
      border-radius: 999px;
      border: 1px solid var(--border);
      background: var(--surface-muted);
      color: var(--text-secondary);
      cursor: pointer;
      transition: all 0.15s;
    }
    .chip-btn:hover:not(:disabled) {
      border-color: var(--brand-border);
      color: var(--text);
    }
    .chip-btn.active {
      background: var(--brand);
      border-color: var(--brand);
      color: #fff;
    }
    .chip-btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .schedule-preview {
      padding: 10px 12px;
      border-radius: 10px;
      background: var(--brand-soft);
      border: 1px solid var(--brand-border);
      font-size: 13px;
      color: var(--text);
      margin-bottom: 16px;
      line-height: 1.6;
    }
    textarea { min-height: 82px; resize: vertical; }

    .checkbox-row {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 13px;
      color: var(--text-secondary);
      margin-bottom: 16px;
      cursor: pointer;
      user-select: none;
    }
    .checkbox-row input { width: 16px; height: 16px; accent-color: var(--brand); }

    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 9px 14px;
      border-radius: 10px;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--text);
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s;
      white-space: nowrap;
    }
    .btn:hover:not(:disabled) { border-color: var(--text-secondary); transform: translateY(-1px); }
    .btn:disabled { opacity: 0.55; cursor: not-allowed; }
    .btn-primary {
      background: var(--brand);
      border-color: var(--brand);
      color: #fff;
    }
    .btn-primary:hover:not(:disabled) { background: var(--brand-hover); border-color: var(--brand-hover); }
    .btn-danger {
      color: var(--fail);
      border-color: rgba(239, 68, 68, 0.35);
    }
    .btn-sm { padding: 6px 10px; font-size: 12px; border-radius: 8px; }
    .btn-block { width: 100%; }

    .alert {
      padding: 10px 12px;
      border-radius: 10px;
      font-size: 13px;
      margin-bottom: 14px;
      background: var(--fail-soft);
      color: var(--fail);
      border: 1px solid rgba(239, 68, 68, 0.25);
    }

    .setup-banner {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 14px 18px;
      margin-bottom: 18px;
      background: var(--brand-soft);
      border: 1px solid var(--brand-border);
      border-radius: var(--radius);
      font-size: 14px;
    }

    /* Header */
    .topbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 18px;
    }
    .title-group {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .title-group .brand-logo { margin: 0; width: 40px; height: 40px; border-radius: 10px; }
    .title-group h1 { font-size: 20px; line-height: 1.2; }
    .title-sub { font-size: 12px; color: var(--text-secondary); }
    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }

    /* Stats */
    .stats-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 12px;
      margin-bottom: 18px;
    }
    .stat-card { padding: 16px 18px; }
    .stat-card-clickable {
      cursor: pointer;
      transition: transform 0.15s, border-color 0.15s, box-shadow 0.15s;
    }
    .stat-card-clickable:hover {
      transform: translateY(-2px);
      border-color: var(--brand-border);
    }
    .stat-card-clickable:hover .stat-action-hint {
      color: var(--text);
    }
    .stat-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 6px;
    }
    .stat-head .stat-label { margin-bottom: 0; }
    .stat-action-hint {
      font-size: 12px;
      color: var(--accent-link);
      font-weight: 500;
      transition: color 0.15s;
    }
    .stat-label { font-size: 12px; color: var(--text-secondary); margin-bottom: 6px; }
    .stat-value { font-size: 24px; font-weight: 800; letter-spacing: -0.02em; }
    .stat-sub {
      font-size: 12px;
      color: var(--text-secondary);
      margin-top: 4px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    /* Calendar Card */
    .calendar-card { padding: 20px; }
    .cal-header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 16px;
    }
    .cal-nav {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .cal-month-title { font-size: 18px; font-weight: 700; min-width: 112px; text-align: center; }
    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      font-size: 12px;
      color: var(--text-secondary);
    }
    .legend-item { display: inline-flex; align-items: center; gap: 5px; }
    .dot { width: 9px; height: 9px; border-radius: 50%; display: inline-block; }
    .dot-ok { background: var(--ok); }
    .dot-fail { background: var(--fail); }

    .weekdays {
      display: grid;
      grid-template-columns: repeat(7, minmax(0, 1fr));
      gap: 8px;
      margin-bottom: 8px;
      text-align: center;
      font-size: 12px;
      font-weight: 600;
      color: var(--text-secondary);
    }
    .days-grid {
      display: grid;
      grid-template-columns: repeat(7, minmax(0, 1fr));
      gap: 8px;
    }
    .day-cell {
      min-width: 0;
      min-height: 78px;
      padding: 8px;
      border-radius: 12px;
      border: 1px solid var(--border);
      background: var(--surface-muted);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      overflow: hidden;
      transition: transform 0.14s ease, border-color 0.14s ease, box-shadow 0.14s ease;
    }
    .day-cell.empty {
      background: transparent;
      border-color: transparent;
    }
    .day-cell.clickable { cursor: pointer; }
    .day-cell.status-success { background: var(--ok-soft); border-color: rgba(16, 185, 129, 0.32); }
    .day-cell.status-failed { background: var(--fail-soft); border-color: rgba(220, 38, 38, 0.35); }
    .day-cell.status-success.clickable:hover {
      transform: translateY(-2px);
      border-color: var(--ok);
      box-shadow: 0 6px 14px rgba(16, 185, 129, 0.14);
    }
    .day-cell.status-failed.clickable:hover {
      transform: translateY(-2px);
      border-color: var(--fail);
      box-shadow: 0 6px 14px rgba(220, 38, 38, 0.14);
    }

    .day-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 4px;
      font-size: 13px;
      font-weight: 700;
    }
    .day-badge {
      font-size: 11px;
      font-weight: 600;
      padding: 2px 6px;
      border-radius: 999px;
      flex-shrink: 0;
      white-space: nowrap;
    }
    .badge-ok { background: var(--ok); color: #fff; }
    .badge-fail { background: var(--fail); color: #fff; }
    .day-meta {
      font-size: 11px;
      color: var(--text-secondary);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .day-mobile-mark {
      display: none;
      width: 18px;
      height: 18px;
      border-radius: 50%;
      font-size: 11px;
      font-weight: 700;
      line-height: 18px;
      text-align: center;
      color: #fff;
      flex-shrink: 0;
    }
    .mark-ok { background: var(--ok); }
    .mark-fail { background: var(--fail); }
    .mark-empty { background: transparent; }

    /* Modal */
    .modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(0, 0, 0, 0.55);
      display: none;
      align-items: center;
      justify-content: center;
      padding: 16px;
      z-index: 50;
    }
    .modal-backdrop.open { display: flex; }
    .modal {
      width: 100%;
      max-width: 520px;
      max-height: 88vh;
      overflow-y: auto;
      padding: 22px;
    }
    .modal-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 14px;
      padding-bottom: 10px;
      border-bottom: 1px solid var(--border);
    }
    .modal-head h2 { font-size: 17px; }
    .log-box {
      background: var(--surface-muted);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 12px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 12px;
      white-space: pre-wrap;
      word-break: break-word;
      max-height: 280px;
      overflow-y: auto;
    }
    .kv-meta-row {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 8px;
      margin-bottom: 12px;
      font-size: 13px;
    }
    .kv-meta-item {
      background: var(--surface-muted);
      padding: 8px 10px;
      border-radius: 8px;
      border: 1px solid var(--border);
    }
    .kv-meta-item span { display: block; font-size: 11px; color: var(--text-secondary); }

    .cred-box {
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 12px 14px;
      margin-bottom: 16px;
      background: var(--surface-muted);
      font-size: 12px;
    }
    .cred-box-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 6px;
    }
    .cred-tag {
      font-size: 11px;
      padding: 2px 8px;
      border-radius: 999px;
      background: var(--brand-soft);
      color: var(--brand);
      font-weight: 600;
    }
    .cred-code {
      color: var(--text-secondary);
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      word-break: break-all;
      line-height: 1.6;
    }

    /* Toast */
    .toast {
      position: fixed;
      bottom: 24px;
      left: 50%;
      transform: translateX(-50%) translateY(20px);
      background: #111827;
      color: #fff;
      padding: 10px 18px;
      border-radius: 999px;
      font-size: 13px;
      font-weight: 500;
      opacity: 0;
      pointer-events: none;
      transition: all 0.2s;
      z-index: 100;
      max-width: 90vw;
      text-align: center;
    }
    .toast.show { opacity: 1; transform: translateX(-50%) translateY(0); }

    .hidden { display: none !important; }

    @media (max-width: 720px) {
      .stats-grid { grid-template-columns: repeat(2, 1fr); }
      .stats-grid > :first-child { grid-column: 1 / -1; }
      .cal-month-title { font-size: 16px; min-width: 92px; }
    }

    @media (max-width: 640px) {
      .container { padding: 14px 10px 36px; }
      .calendar-card { padding: 14px 10px; }
      .weekdays, .days-grid { gap: 4px; }
      .day-cell {
        min-height: 52px;
        padding: 6px 2px;
        border-radius: 10px;
        align-items: center;
        justify-content: center;
        gap: 4px;
      }
      .day-top {
        justify-content: center;
        font-size: 13px;
        line-height: 1.1;
      }
      .day-badge, .day-meta { display: none; }
      .day-mobile-mark { display: inline-block; }
      .picker-popover { min-width: 180px; }
      .picker-grid-hours { grid-template-columns: repeat(4, 1fr); }
    }
  </style>
</head>
<body>
  <!-- Login View -->
  <div id="loginView" class="login-wrap hidden">
    <div class="card login-card">
      <img src="/icon.png" alt="${safeTitle}" class="brand-logo" />
      <h1 id="loginTitle">${safeTitle}</h1>
      <p>请输入管理密码以查看签到日历与更新凭证</p>
      <div id="loginError" class="alert hidden"></div>
      <form id="loginForm">
        <div class="field">
          <label for="passwordInput">管理密码 (ADMIN_PASSWORD)</label>
          <input id="passwordInput" type="password" autocomplete="current-password" placeholder="请输入管理密码" required />
        </div>
        <button id="loginBtn" type="submit" class="btn btn-primary btn-block">登录面板</button>
      </form>
    </div>
  </div>

  <!-- Dashboard View -->
  <div id="dashboardView" class="container hidden">
    <header class="topbar">
      <div class="title-group">
        <img src="/icon.png" alt="${safeTitle}" class="brand-logo" />
        <div>
          <h1 id="appTitle">${safeTitle}</h1>
          <div class="title-sub" id="serverTimeText">北京时间加载中...</div>
        </div>
      </div>
      <div class="actions">
        <button id="signNowBtn" class="btn btn-primary">⚡ 立即签到</button>
        <button id="credBtn" class="btn">🔑 更新凭证</button>
        <button id="logoutBtn" class="btn">退出</button>
      </div>
    </header>

    <div id="setupBanner" class="setup-banner hidden">
      <span>尚未配置九号出行凭证（X-App-Id 与 Authorization），配置后即可自动每日签到。</span>
      <button id="bannerSetupBtn" class="btn btn-primary btn-sm">立即配置</button>
    </div>

    <section class="stats-grid">
      <div class="card stat-card">
        <div class="stat-label">连续签到</div>
        <div class="stat-value" id="statConsecutive">-</div>
        <div class="stat-sub" id="statStreakDetail">累计已签 0 天</div>
      </div>
      <div id="scheduleStatCard" class="card stat-card stat-card-clickable" role="button" tabindex="0" title="点击设置每日自动签到时间">
        <div class="stat-head">
          <div class="stat-label">自动签到</div>
          <span class="stat-action-hint">设置 ›</span>
        </div>
        <div class="stat-value" id="statSchedule" style="font-size:20px;">-</div>
        <div class="stat-sub" id="statLastRun">暂无执行记录</div>
      </div>
      <div id="gotifyStatCard" class="card stat-card stat-card-clickable" role="button" tabindex="0" title="点击配置 Gotify 通知">
        <div class="stat-head">
          <div class="stat-label">Gotify 推送</div>
          <span class="stat-action-hint">设置 ›</span>
        </div>
        <div class="stat-value" id="statGotify" style="font-size:20px;">-</div>
        <div class="stat-sub" id="statGotifyDetail">-</div>
      </div>
    </section>

    <section class="card calendar-card">
      <div class="cal-header">
        <div class="cal-nav">
          <button id="prevMonthBtn" class="btn btn-sm">◀ 上月</button>
          <div id="monthTitle" class="cal-month-title">----年--月</div>
          <button id="nextMonthBtn" class="btn btn-sm">下月 ▶</button>
          <button id="todayMonthBtn" class="btn btn-sm">本月</button>
        </div>
        <div class="legend" style="align-items:center;">
          <span class="legend-item"><span class="dot dot-ok"></span>已签到</span>
          <span class="legend-item"><span class="dot dot-fail"></span>失败/过期</span>
          <button id="syncOfficialBtn" class="btn btn-sm" title="从九号出行同步历史签到记录">🔄 同步记录</button>
        </div>
      </div>

      <div class="weekdays">
        <div>一</div><div>二</div><div>三</div><div>四</div><div>五</div><div>六</div><div>日</div>
      </div>
      <div id="daysGrid" class="days-grid"></div>
    </section>
  </div>

  <!-- Day Log Modal -->
  <div id="logModal" class="modal-backdrop">
    <div class="card modal">
      <div class="modal-head">
        <h2 id="logModalTitle">签到详情</h2>
        <button class="btn btn-sm" data-close-modal="logModal">关闭</button>
      </div>
      <div id="logMeta" class="kv-meta-row"></div>
      <div class="field">
        <label id="logSectionLabel">执行记录</label>
        <pre id="logContent" class="log-box"></pre>
      </div>
    </div>
  </div>

  <!-- Schedule Modal -->
  <div id="scheduleModal" class="modal-backdrop">
    <div class="card modal">
      <div class="modal-head">
        <h2>每日自动签到设置</h2>
        <button class="btn btn-sm" data-close-modal="scheduleModal">关闭</button>
      </div>
      <form id="scheduleForm">
        <label class="switch-card">
          <div>
            <strong style="font-size:14px;">开启每日自动签到</strong>
            <div style="font-size:12px; color:var(--text-secondary);">关闭后将暂停每天自动执行，仍可手动签到</div>
          </div>
          <span class="toggle-wrap">
            <input id="scheduleEnabledInput" type="checkbox" checked />
            <span class="toggle-slider"></span>
          </span>
        </label>
        <div class="field">
          <label>签到开始时间（北京时间）</label>
          <input type="hidden" id="scheduleHourValue" value="8" />
          <input type="hidden" id="scheduleMinuteValue" value="0" />
          <div class="time-select-row">
            <div class="picker-wrap">
              <button type="button" id="hourPickerTrigger" class="picker-trigger" aria-haspopup="listbox" aria-expanded="false">
                <span id="hourPickerLabel">08 时</span>
                <span class="picker-arrow">▾</span>
              </button>
              <div id="hourPickerPopover" class="picker-popover" role="listbox">
                <div id="hourPickerGrid" class="picker-grid picker-grid-hours"></div>
              </div>
            </div>
            <div class="picker-wrap">
              <button type="button" id="minutePickerTrigger" class="picker-trigger" aria-haspopup="listbox" aria-expanded="false">
                <span id="minutePickerLabel">00 分</span>
                <span class="picker-arrow">▾</span>
              </button>
              <div id="minutePickerPopover" class="picker-popover align-right" role="listbox">
                <div id="minutePickerGrid" class="picker-grid picker-grid-minutes"></div>
              </div>
            </div>
          </div>
        </div>
        <div class="field">
          <label for="scheduleJitterInput">随机向后浮动（0 ~ 180 分钟，0 表示准点不浮动）</label>
          <input id="scheduleJitterInput" type="number" min="0" max="180" step="1" value="0" placeholder="例如：30 或 40" />
          <div class="preset-chips" id="jitterPresets">
            <button type="button" class="chip-btn" data-jitter="0">不浮动</button>
            <button type="button" class="chip-btn" data-jitter="15">15 分</button>
            <button type="button" class="chip-btn" data-jitter="30">30 分</button>
            <button type="button" class="chip-btn" data-jitter="40">40 分</button>
            <button type="button" class="chip-btn" data-jitter="60">60 分</button>
          </div>
        </div>
        <div id="schedulePreviewBox" class="schedule-preview"></div>
        <button id="saveScheduleBtn" type="submit" class="btn btn-primary">保存定时设置</button>
      </form>
    </div>
  </div>

  <!-- Gotify Settings Modal -->
  <div id="gotifyModal" class="modal-backdrop">
    <div class="card modal">
      <div class="modal-head">
        <h2>Gotify 推送设置</h2>
        <button class="btn btn-sm" data-close-modal="gotifyModal">关闭</button>
      </div>

      <div id="gotifyStatusBox" class="cred-box"></div>

      <form id="gotifyForm">
        <label class="switch-card">
          <div>
            <strong style="font-size:14px;">启用 Gotify 通知推送</strong>
            <div style="font-size:12px; color:var(--text-secondary);">关闭后签到完成不再发送推送消息</div>
          </div>
          <span class="toggle-wrap">
            <input id="gotifyEnabledInput" type="checkbox" checked />
            <span class="toggle-slider"></span>
          </span>
        </label>
        <div class="field">
          <label for="gotifyUrlInput">Gotify 服务器地址（仅修改模式时可留空沿用原值）</label>
          <input id="gotifyUrlInput" type="text" placeholder="例如：https://gotify.example.com" />
        </div>
        <div class="field">
          <label for="gotifyTokenInput">Gotify App Token（加密存 KV，留空沿用原值）</label>
          <input id="gotifyTokenInput" type="password" autocomplete="off" placeholder="请输入 Gotify 应用 Token" />
        </div>
        <div class="field">
          <label>推送策略</label>
          <input type="hidden" id="gotifyModeValue" value="all" />
          <div class="segmented" id="gotifyModeSegment" role="radiogroup" aria-label="推送策略">
            <button type="button" class="seg-btn active" data-mode="all">每次签到都推送</button>
            <button type="button" class="seg-btn" data-mode="fail_only">仅失败或过期告警</button>
          </div>
        </div>
        <div class="field">
          <label>通知优先级（0 ~ 10）</label>
          <div class="time-select-row">
            <div>
              <label for="gotifyPriorityOkInput" style="font-weight:500; font-size:12px;">成功优先级</label>
              <input id="gotifyPriorityOkInput" type="number" min="0" max="10" value="4" />
            </div>
            <div>
              <label for="gotifyPriorityFailInput" style="font-weight:500; font-size:12px;">失败告警优先级</label>
              <input id="gotifyPriorityFailInput" type="number" min="0" max="10" value="8" />
            </div>
          </div>
        </div>
        <div style="display:flex; flex-wrap:wrap; gap:8px; margin-top:16px;">
          <button id="saveGotifyBtn" type="submit" class="btn btn-primary">加密保存设置</button>
          <button id="sendGotifyTestBtn" type="button" class="btn">🔔 发送测试通知</button>
          <button id="resetGotifyEnvBtn" type="button" class="btn btn-danger hidden">恢复 Secrets 默认</button>
        </div>
      </form>
    </div>
  </div>

  <!-- Credentials Modal -->
  <div id="credModal" class="modal-backdrop">
    <div class="card modal">
      <div class="modal-head">
        <h2>更新九号出行凭证</h2>
        <button class="btn btn-sm" data-close-modal="credModal">关闭</button>
      </div>

      <div id="credStatusBox" class="cred-box"></div>

      <form id="credForm">
        <div class="field">
          <label for="appIdInput">X-App-Id（抓包请求头中的 X-App-Id；仅换 Token 时可留空沿用原值）</label>
          <input id="appIdInput" type="text" placeholder="请输入 X-App-Id" />
        </div>
        <div class="field">
          <label for="authInput">Authorization（抓包请求头中的 Authorization，原样复制粘贴即可）</label>
          <textarea id="authInput" placeholder="原样粘贴抓包里的 Authorization 值"></textarea>
        </div>
        <label class="checkbox-row">
          <input id="runSignCheckbox" type="checkbox" checked />
          <span>保存后立即执行一次签到验证</span>
        </label>
        <div style="display:flex; flex-wrap:wrap; gap:8px;">
          <button id="saveCredBtn" type="submit" class="btn btn-primary">加密保存凭证</button>
          <button id="resetToEnvBtn" type="button" class="btn btn-danger hidden">恢复 Secrets 默认</button>
        </div>
      </form>
    </div>
  </div>

  <div id="toast" class="toast"></div>

  <script>
    const state = {
      today: "",
      currentMonth: "",
      serverTime: "",
      consecutiveDays: null,
      totalSignedDays: 0,
      todayTargetTime: "",
      credentials: null,
      calendar: null,
      lastRun: null,
      schedule: { enabled: true, hour: 8, minute: 0, jitterMinutes: 0 },
      gotify: {
        configured: false,
        enabled: false,
        maskedUrl: "",
        maskedToken: "",
        notifyMode: "all",
        prioritySuccess: 4,
        priorityFail: 8,
        source: null,
        hasEnvFallback: false,
      },
    };

    // Populate custom grid picker options (00 ~ 23 hours, 00 ~ 55 5-min step)
    (function initTimePickerGrids() {
      const hourGrid = document.getElementById("hourPickerGrid");
      let hourHtml = "";
      for (let h = 0; h < 24; h++) {
        hourHtml +=
          '<button type="button" class="picker-opt" data-hour="' +
          h +
          '">' +
          String(h).padStart(2, "0") +
          "</button>";
      }
      hourGrid.innerHTML = hourHtml;

      const minGrid = document.getElementById("minutePickerGrid");
      let minHtml = "";
      for (let m = 0; m < 60; m += 5) {
        minHtml +=
          '<button type="button" class="picker-opt" data-minute="' +
          m +
          '">' +
          String(m).padStart(2, "0") +
          "</button>";
      }
      minGrid.innerHTML = minHtml;
    })();

    function closeAllPickers() {
      ["hour", "minute"].forEach((k) => {
        const trig = $(k + "PickerTrigger");
        const pop = $(k + "PickerPopover");
        if (trig) {
          trig.classList.remove("open");
          trig.setAttribute("aria-expanded", "false");
        }
        if (pop) pop.classList.remove("open");
      });
    }

    function togglePicker(kind) {
      const trig = $(kind + "PickerTrigger");
      const pop = $(kind + "PickerPopover");
      const isOpen = pop.classList.contains("open");
      closeAllPickers();
      if (!isOpen && !trig.disabled) {
        trig.classList.add("open");
        trig.setAttribute("aria-expanded", "true");
        pop.classList.add("open");
      }
    }

    function setHourValue(h) {
      $("scheduleHourValue").value = String(h);
      $("hourPickerLabel").textContent = String(h).padStart(2, "0") + " 时";
      document.querySelectorAll("#hourPickerGrid .picker-opt").forEach((el) => {
        el.classList.toggle("active", Number(el.getAttribute("data-hour")) === h);
      });
    }

    function setMinuteValue(m) {
      $("scheduleMinuteValue").value = String(m);
      $("minutePickerLabel").textContent = String(m).padStart(2, "0") + " 分";
      document.querySelectorAll("#minutePickerGrid .picker-opt").forEach((el) => {
        el.classList.toggle("active", Number(el.getAttribute("data-minute")) === m);
      });
    }

    function setGotifyModeValue(mode) {
      const normalized = mode === "fail_only" ? "fail_only" : "all";
      $("gotifyModeValue").value = normalized;
      document.querySelectorAll("#gotifyModeSegment .seg-btn").forEach((btn) => {
        btn.classList.toggle("active", btn.getAttribute("data-mode") === normalized);
      });
    }

    const $ = (id) => document.getElementById(id);

    function escapeHtml(str) {
      return String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
    }

    let toastTimer = null;
    function showToast(msg) {
      const el = $("toast");
      el.textContent = msg;
      el.classList.add("show");
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => el.classList.remove("show"), 3200);
    }

    async function api(path, options = {}) {
      const res = await fetch(path, {
        credentials: "same-origin",
        headers: {
          ...(options.body ? { "Content-Type": "application/json" } : {}),
          ...(options.headers || {}),
        },
        ...options,
      });
      const data = await res.json().catch(() => ({}));
      return { status: res.status, ok: res.ok, data };
    }

    function openModal(id) { $(id).classList.add("open"); }
    function closeModal(id) {
      closeAllPickers();
      $(id).classList.remove("open");
    }

    document.addEventListener("click", (e) => {
      if (!e.target.closest(".picker-wrap")) {
        closeAllPickers();
      }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeAllPickers();
    });

    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.getAttribute("data-close-modal")));
    });
    document.querySelectorAll(".modal-backdrop").forEach((el) => {
      el.addEventListener("click", (e) => {
        if (e.target === el) el.classList.remove("open");
      });
    });

    function showLogin(errorMsg) {
      $("dashboardView").classList.add("hidden");
      $("loginView").classList.remove("hidden");
      if (errorMsg) {
        $("loginError").textContent = errorMsg;
        $("loginError").classList.remove("hidden");
      } else {
        $("loginError").classList.add("hidden");
      }
    }

    function showDashboard() {
      $("loginView").classList.add("hidden");
      $("dashboardView").classList.remove("hidden");
    }

    function shiftMonth(monthStr, delta) {
      const [y, m] = monthStr.split("-").map(Number);
      const d = new Date(Date.UTC(y, m - 1 + delta, 1));
      return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0");
    }

    function formatTrigger(trigger) {
      const map = {
        cron: "定时",
        manual: "手动",
        "token-update": "更新凭证",
        sync: "历史同步",
      };
      return map[trigger] || trigger || "未知";
    }

    function renderStats() {
      const days = typeof state.consecutiveDays === "number" ? state.consecutiveDays : null;
      const total = typeof state.totalSignedDays === "number" ? state.totalSignedDays : 0;

      $("statConsecutive").textContent = days !== null ? days + " 天" : "-";
      if (days !== null && days > 0) {
        const rem = 7 - (days % 7);
        const blindBoxText =
          days % 7 === 0
            ? "已达成 7 天盲盒周期 🎉"
            : "距 7 天盲盒还差 " + rem + " 天";
        $("statStreakDetail").textContent = "累计已签 " + total + " 天 · " + blindBoxText;
      } else {
        $("statStreakDetail").textContent = "累计已签 " + total + " 天";
      }

      const sched = state.schedule || { enabled: true, hour: 8, minute: 0, jitterMinutes: 0 };
      $("statSchedule").textContent = sched.enabled
        ? formatScheduleDisplay(sched)
        : "已暂停";

      const lastRunEl = $("statLastRun");
      if (state.lastRun) {
        const shortTime = (state.lastRun.ranAt || "").slice(5, 16);
        const triggerText = formatTrigger(state.lastRun.trigger);
        if (state.lastRun.status === "failed") {
          lastRunEl.textContent = "最近异常：" + shortTime + " · " + triggerText;
          lastRunEl.style.color = "var(--fail)";
        } else {
          lastRunEl.textContent = "最近：" + shortTime + " · " + triggerText;
          lastRunEl.style.color = "";
        }
      } else {
        lastRunEl.textContent = "等待定时或手动触发";
        lastRunEl.style.color = "";
      }

      const g = state.gotify;
      if (!g || !g.configured) {
        $("statGotify").textContent = "未配置";
        $("statGotifyDetail").textContent = "点击卡片配置 Gotify 通知";
      } else if (!g.enabled) {
        $("statGotify").textContent = "已关闭";
        $("statGotifyDetail").textContent = "点击卡片重新开启推送";
      } else {
        $("statGotify").textContent = "已开启";
        $("statGotifyDetail").textContent =
          g.notifyMode === "fail_only" ? "模式：仅失败告警" : "模式：每次推送";
      }

      $("setupBanner").classList.toggle("hidden", Boolean(state.credentials?.configured));
    }

    function renderCalendar() {
      const [year, month] = state.currentMonth.split("-").map(Number);
      $("monthTitle").textContent = year + "年" + String(month).padStart(2, "0") + "月";

      // Monday = 0 ... Sunday = 6
      const firstDayWeek = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
      const totalDays = new Date(Date.UTC(year, month, 0)).getUTCDate();
      const daysMap = state.calendar?.days || {};

      const cells = [];
      for (let i = 0; i < firstDayWeek; i++) {
        cells.push('<div class="day-cell empty"></div>');
      }

      for (let day = 1; day <= totalDays; day++) {
        const dateStr =
          year + "-" + String(month).padStart(2, "0") + "-" + String(day).padStart(2, "0");
        const rec = daysMap[dateStr];
        const isToday = dateStr === state.today;

        let statusClass = "";
        let badgeHtml = "";
        let mobileMarkHtml = '<span class="day-mobile-mark mark-empty"></span>';
        let metaText = isToday ? "今天" : "";

        if (rec) {
          const isSigned =
            rec.status === "success" || rec.status === "already" || rec.status === "synced";
          statusClass = (isSigned ? "status-success" : "status-failed") + " clickable";
          badgeHtml = isSigned
            ? '<span class="day-badge badge-ok">已签</span>'
            : '<span class="day-badge badge-fail">失败</span>';
          mobileMarkHtml = isSigned
            ? '<span class="day-mobile-mark mark-ok" aria-label="已签">✓</span>'
            : '<span class="day-mobile-mark mark-fail" aria-label="失败">✕</span>';
          metaText =
            typeof rec.consecutiveDays === "number"
              ? "连签 " + rec.consecutiveDays + " 天"
              : rec.status === "synced"
                ? "历史同步"
                : rec.summary;
        }

        cells.push(
          '<div class="day-cell ' +
            statusClass +
            (isToday ? " today" : "") +
            '" data-date="' +
            dateStr +
            '">' +
            '<div class="day-top"><span>' +
            day +
            "</span>" +
            badgeHtml +
            "</div>" +
            mobileMarkHtml +
            '<div class="day-meta">' +
            escapeHtml(metaText) +
            "</div>" +
            "</div>",
        );
      }

      // Pad to fixed 6 rows (42 cells) so calendar card height never jumps across months
      while (cells.length < 42) {
        cells.push('<div class="day-cell empty"></div>');
      }

      $("daysGrid").innerHTML = cells.join("");

      $("daysGrid").querySelectorAll(".day-cell.clickable").forEach((el) => {
        el.addEventListener("click", () => {
          const dateStr = el.getAttribute("data-date");
          const rec = daysMap[dateStr];
          if (rec) openLogModal(rec);
        });
      });
    }

    function openLogModal(rec) {
      $("logModalTitle").textContent = rec.date + " 签到详情";

      if (rec.status === "synced") {
        $("logMeta").innerHTML =
          '<div class="kv-meta-item"><span>状态</span>✅ 已签到</div>' +
          '<div class="kv-meta-item"><span>来源</span>历史同步</div>' +
          '<div class="kv-meta-item" style="grid-column: 1 / -1;"><span>同步时间 (北京时间)</span>' +
          escapeHtml(rec.signedAt) +
          "</div>";
        $("logSectionLabel").textContent = "记录说明";
        $("logContent").textContent = "该记录同步自九号出行，当天已完成签到。";
        openModal("logModal");
        return;
      }

      const statusText =
        rec.status === "success"
          ? "✅ 签到成功"
          : rec.status === "already"
            ? "✅ 今日已完成签到"
            : "❌ 签到失败";
      const durationText =
        typeof rec.durationMs === "number" && rec.durationMs > 0
          ? (rec.durationMs / 1000).toFixed(2) + " 秒"
          : "-";

      $("logMeta").innerHTML =
        '<div class="kv-meta-item"><span>状态</span>' +
        escapeHtml(statusText) +
        "</div>" +
        '<div class="kv-meta-item"><span>连续签到</span>' +
        escapeHtml(rec.consecutiveDays !== null ? rec.consecutiveDays + " 天" : "-") +
        "</div>" +
        '<div class="kv-meta-item"><span>执行时间 (北京时间)</span>' +
        escapeHtml(rec.signedAt) +
        "</div>" +
        '<div class="kv-meta-item"><span>触发方式 / 耗时</span>' +
        escapeHtml(formatTrigger(rec.trigger) + " · " + durationText) +
        "</div>";
      $("logSectionLabel").textContent = "执行记录";
      $("logContent").textContent = (rec.logs || []).join("\\n") || rec.summary;
      openModal("logModal");
    }

    function renderCredentialsModal() {
      const c = state.credentials;
      const box = $("credStatusBox");
      if (!c || !c.configured) {
        box.innerHTML =
          '<div class="cred-box-head"><strong>当前凭证状态</strong><span class="cred-tag">未配置</span></div>' +
          '<div class="cred-code">请填写抓包获取的 X-App-Id 和 Authorization，保存时将使用 AES-GCM 加密存入 KV。</div>';
        $("resetToEnvBtn").classList.add("hidden");
      } else {
        const sourceLabel = c.source === "kv" ? "KV 加密存储" : "Secrets 环境变量";
        box.innerHTML =
          '<div class="cred-box-head"><strong>当前生效凭证（已隐藏保护）</strong><span class="cred-tag">' +
          escapeHtml(sourceLabel) +
          "</span></div>" +
          '<div class="cred-code">X-App-Id: ' +
          escapeHtml(c.maskedAppId) +
          "<br/>Authorization: " +
          escapeHtml(c.maskedAuthorization) +
          (c.updatedAt ? "<br/>更新于: " + escapeHtml(c.updatedAt) : "") +
          "</div>";
        $("resetToEnvBtn").classList.toggle("hidden", !(c.source === "kv" && c.hasEnvFallback));
      }
      $("appIdInput").value = "";
      $("authInput").value = "";
    }

    function formatTotalMinutes(total) {
      const clamped = Math.max(0, Math.min(23 * 60 + 55, total));
      return (
        String(Math.floor(clamped / 60)).padStart(2, "0") +
        ":" +
        String(clamped % 60).padStart(2, "0")
      );
    }

    function formatScheduleTime(s) {
      return String(s.hour).padStart(2, "0") + ":" + String(s.minute).padStart(2, "0");
    }

    function formatScheduleDisplay(s) {
      const startTotal = s.hour * 60 + s.minute;
      const jitter = Math.max(0, Number(s.jitterMinutes) || 0);
      if (jitter <= 0) {
        return "每天 " + formatTotalMinutes(startTotal);
      }
      const endTotal = Math.min(23 * 60 + 55, startTotal + jitter);
      return formatTotalMinutes(startTotal) + " ~ " + formatTotalMinutes(endTotal);
    }

    function renderSubTitle() {
      $("serverTimeText").textContent = "北京时间：" + state.serverTime;
    }

    function updateSchedulePreview() {
      const enabled = $("scheduleEnabledInput").checked;
      const hour = Number($("scheduleHourValue").value);
      const minute = Number($("scheduleMinuteValue").value);
      const rawJitter = Number($("scheduleJitterInput").value);
      const jitter = Number.isFinite(rawJitter) ? Math.max(0, Math.min(180, Math.floor(rawJitter))) : 0;

      $("hourPickerTrigger").disabled = !enabled;
      $("minutePickerTrigger").disabled = !enabled;
      $("scheduleJitterInput").disabled = !enabled;
      if (!enabled) closeAllPickers();
      document.querySelectorAll("#jitterPresets .chip-btn").forEach((btn) => {
        btn.disabled = !enabled;
        btn.classList.toggle("active", enabled && Number(btn.getAttribute("data-jitter")) === jitter);
      });

      const box = $("schedulePreviewBox");
      if (!enabled) {
        box.textContent = "自动签到已暂停，仍可在页面随时手动签到。";
        return;
      }

      const startTotal = hour * 60 + minute;
      const startText = formatTotalMinutes(startTotal);
      if (jitter > 0) {
        const endTotal = Math.min(23 * 60 + 55, startTotal + jitter);
        const endText = formatTotalMinutes(endTotal);
        let text = "执行窗口：每天 " + startText + " ~ " + endText + " 内随机签到（北京时间）";
        const saved = state.schedule;
        if (
          saved &&
          saved.enabled &&
          saved.hour === hour &&
          saved.minute === minute &&
          (saved.jitterMinutes || 0) === jitter &&
          state.todayTargetTime
        ) {
          text += " · 今日预计 " + state.todayTargetTime;
        }
        box.textContent = text;
      } else {
        box.textContent = "执行时间：每天 " + startText + " 准点签到（北京时间）";
      }
    }

    function renderScheduleModal() {
      const s = state.schedule || { enabled: true, hour: 8, minute: 0, jitterMinutes: 0 };
      closeAllPickers();
      $("scheduleEnabledInput").checked = Boolean(s.enabled);
      setHourValue(s.hour);
      setMinuteValue(s.minute);
      $("scheduleJitterInput").value = String(s.jitterMinutes || 0);
      updateSchedulePreview();
    }

    function renderGotifyModal() {
      const g = state.gotify;
      const box = $("gotifyStatusBox");
      if (!g || !g.configured) {
        box.innerHTML =
          '<div class="cred-box-head"><strong>当前推送状态</strong><span class="cred-tag">未配置</span></div>' +
          '<div class="cred-code">填写 Gotify 地址和 App Token 后将使用 AES-GCM 加密存入 KV，不会明文暴露。</div>';
        $("resetGotifyEnvBtn").classList.add("hidden");
      } else {
        const sourceLabel = g.source === "kv" ? "KV 加密存储" : "Secrets 环境变量";
        box.innerHTML =
          '<div class="cred-box-head"><strong>当前配置（已隐藏保护）</strong><span class="cred-tag">' +
          escapeHtml(sourceLabel) +
          "</span></div>" +
          '<div class="cred-code">地址: ' +
          escapeHtml(g.maskedUrl) +
          "<br/>Token: " +
          escapeHtml(g.maskedToken) +
          (g.updatedAt ? "<br/>更新于: " + escapeHtml(g.updatedAt) : "") +
          "</div>";
        $("resetGotifyEnvBtn").classList.toggle("hidden", !(g.source === "kv" && g.hasEnvFallback));
      }

      $("gotifyEnabledInput").checked = g ? (g.configured ? Boolean(g.enabled) : true) : true;
      $("gotifyUrlInput").value = "";
      $("gotifyTokenInput").value = "";
      setGotifyModeValue(g?.notifyMode);
      $("gotifyPriorityOkInput").value = String(g?.prioritySuccess ?? 4);
      $("gotifyPriorityFailInput").value = String(g?.priorityFail ?? 8);
    }

    async function loadBootstrap(month) {
      const params = new URLSearchParams();
      if (month) params.set("month", month);
      const res = await api("/api/bootstrap?" + params.toString());

      if (res.status === 401) {
        showLogin();
        return;
      }
      if (res.status === 503) {
        showLogin(res.data.error || "请先配置 ADMIN_PASSWORD");
        return;
      }
      if (!res.ok) {
        showToast(res.data.error || "加载失败");
        return;
      }

      const d = res.data;
      state.today = d.today;
      state.currentMonth = d.currentMonth;
      state.serverTime = d.serverTime;
      state.consecutiveDays = typeof d.consecutiveDays === "number" ? d.consecutiveDays : null;
      state.totalSignedDays = typeof d.totalSignedDays === "number" ? d.totalSignedDays : 0;
      state.todayTargetTime = d.todayTargetTime || "";
      state.credentials = d.credentials;
      state.calendar = d.calendar;
      state.lastRun = d.lastRun;
      state.schedule = d.schedule || { enabled: true, hour: 8, minute: 0, jitterMinutes: 0 };
      state.gotify = d.gotify || state.gotify;

      $("appTitle").textContent = d.appTitle || document.title;
      renderSubTitle();

      showDashboard();
      renderStats();
      renderCalendar();
    }

    async function loadMonthOnly(month) {
      state.currentMonth = month;
      const res = await api("/api/calendar?month=" + encodeURIComponent(month));
      if (res.ok) {
        state.calendar = res.data.calendar;
        renderStats();
        renderCalendar();
      } else if (res.status === 401) {
        showLogin();
      } else {
        showToast(res.data.error || "加载月历失败");
      }
    }

    // Event bindings
    $("loginForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = $("loginBtn");
      btn.disabled = true;
      $("loginError").classList.add("hidden");
      const res = await api("/api/login", {
        method: "POST",
        body: JSON.stringify({ password: $("passwordInput").value }),
      });
      btn.disabled = false;
      if (res.ok) {
        $("passwordInput").value = "";
        await loadBootstrap();
      } else {
        showLogin(res.data.error || "登录失败");
      }
    });

    $("logoutBtn").addEventListener("click", async () => {
      await api("/api/logout", { method: "POST" });
      showLogin();
    });

    $("prevMonthBtn").addEventListener("click", () => loadMonthOnly(shiftMonth(state.currentMonth, -1)));
    $("nextMonthBtn").addEventListener("click", () => loadMonthOnly(shiftMonth(state.currentMonth, 1)));
    $("todayMonthBtn").addEventListener("click", () => {
      if (state.today) loadMonthOnly(state.today.slice(0, 7));
    });

    $("signNowBtn").addEventListener("click", async () => {
      if (!state.credentials?.configured) {
        openCredDialog();
        showToast("请先配置九号出行凭证");
        return;
      }
      const btn = $("signNowBtn");
      btn.disabled = true;
      btn.textContent = "签到中...";
      const res = await api("/api/sign", {
        method: "POST",
        body: JSON.stringify({ notify: true }),
      });
      btn.disabled = false;
      btn.textContent = "⚡ 立即签到";
      if (res.data.record) {
        showToast(res.data.record.summary);
        await loadBootstrap(state.currentMonth);
      } else {
        showToast(res.data.error || "签到失败");
      }
    });

    function openGotifyDialog() {
      renderGotifyModal();
      openModal("gotifyModal");
    }

    $("gotifyStatCard").addEventListener("click", openGotifyDialog);
    $("gotifyStatCard").addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openGotifyDialog();
      }
    });

    $("gotifyModeSegment").addEventListener("click", (e) => {
      const btn = e.target.closest(".seg-btn");
      if (!btn) return;
      setGotifyModeValue(btn.getAttribute("data-mode"));
    });

    $("gotifyForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = $("saveGotifyBtn");
      btn.disabled = true;
      btn.textContent = "保存中...";
      const res = await api("/api/gotify", {
        method: "POST",
        body: JSON.stringify({
          enabled: $("gotifyEnabledInput").checked,
          url: $("gotifyUrlInput").value.trim() || undefined,
          token: $("gotifyTokenInput").value.trim() || undefined,
          notifyMode: $("gotifyModeValue").value,
          prioritySuccess: Number($("gotifyPriorityOkInput").value),
          priorityFail: Number($("gotifyPriorityFailInput").value),
        }),
      });
      btn.disabled = false;
      btn.textContent = "加密保存设置";
      if (res.ok) {
        state.gotify = res.data.gotify;
        renderStats();
        renderGotifyModal();
        showToast("Gotify 设置已加密保存");
      } else {
        showToast(res.data.error || "保存失败");
      }
    });

    $("sendGotifyTestBtn").addEventListener("click", async () => {
      const btn = $("sendGotifyTestBtn");
      btn.disabled = true;
      btn.textContent = "发送中...";
      const res = await api("/api/gotify/test", { method: "POST" });
      btn.disabled = false;
      btn.textContent = "🔔 发送测试通知";
      showToast(res.data.detail || (res.ok ? "测试推送已发送" : "测试推送失败"));
    });

    $("resetGotifyEnvBtn").addEventListener("click", async () => {
      if (!confirm("确定清除 KV 覆盖并恢复使用 Cloudflare Secrets 默认 Gotify 配置吗？")) return;
      const res = await api("/api/gotify", { method: "DELETE" });
      if (res.ok) {
        state.gotify = res.data.gotify;
        renderStats();
        renderGotifyModal();
        showToast("已恢复 Secrets 默认配置");
      } else {
        showToast(res.data.error || "操作失败");
      }
    });

    $("syncOfficialBtn").addEventListener("click", async () => {
      if (!state.credentials?.configured) {
        openCredDialog();
        showToast("请先配置九号出行凭证");
        return;
      }
      const btn = $("syncOfficialBtn");
      btn.disabled = true;
      btn.textContent = "同步中...";
      const res = await api("/api/sync", {
        method: "POST",
        body: JSON.stringify({ months: 13 }),
      });
      btn.disabled = false;
      btn.textContent = "🔄 同步记录";
      if (res.ok) {
        if (typeof res.data.totalSignedDays === "number") {
          state.totalSignedDays = res.data.totalSignedDays;
        }
        const msg =
          res.data.added > 0
            ? "同步完成，新增 " + res.data.added + " 天签到记录"
            : "签到记录已是最新";
        showToast(msg);
        await loadMonthOnly(state.currentMonth);
      } else {
        showToast("同步失败：" + (res.data.error || "请检查凭证是否有效"));
      }
    });

    function openCredDialog() {
      renderCredentialsModal();
      openModal("credModal");
    }

    $("credBtn").addEventListener("click", openCredDialog);
    $("bannerSetupBtn").addEventListener("click", openCredDialog);

    function openScheduleDialog() {
      renderScheduleModal();
      openModal("scheduleModal");
    }

    $("scheduleStatCard").addEventListener("click", openScheduleDialog);
    $("scheduleStatCard").addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openScheduleDialog();
      }
    });

    $("scheduleEnabledInput").addEventListener("change", updateSchedulePreview);
    $("scheduleJitterInput").addEventListener("input", updateSchedulePreview);

    $("hourPickerTrigger").addEventListener("click", () => togglePicker("hour"));
    $("minutePickerTrigger").addEventListener("click", () => togglePicker("minute"));

    $("hourPickerGrid").addEventListener("click", (e) => {
      const btn = e.target.closest(".picker-opt");
      if (!btn) return;
      setHourValue(Number(btn.getAttribute("data-hour")));
      closeAllPickers();
      updateSchedulePreview();
    });

    $("minutePickerGrid").addEventListener("click", (e) => {
      const btn = e.target.closest(".picker-opt");
      if (!btn) return;
      setMinuteValue(Number(btn.getAttribute("data-minute")));
      closeAllPickers();
      updateSchedulePreview();
    });

    document.querySelectorAll("#jitterPresets .chip-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        $("scheduleJitterInput").value = btn.getAttribute("data-jitter") || "0";
        updateSchedulePreview();
      });
    });

    $("scheduleForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = $("saveScheduleBtn");
      btn.disabled = true;
      btn.textContent = "保存中...";
      const payload = {
        enabled: $("scheduleEnabledInput").checked,
        hour: Number($("scheduleHourValue").value),
        minute: Number($("scheduleMinuteValue").value),
        jitterMinutes: Number($("scheduleJitterInput").value || 0),
      };
      const res = await api("/api/schedule", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      btn.disabled = false;
      btn.textContent = "保存定时设置";
      if (res.ok) {
        state.schedule = res.data.schedule;
        state.todayTargetTime = res.data.todayTargetTime || "";
        renderStats();
        closeModal("scheduleModal");
        showToast(
          state.schedule.enabled
            ? "定时设置已保存：" + formatScheduleDisplay(state.schedule)
            : "已暂停每日自动签到",
        );
      } else {
        showToast(res.data.error || "保存定时设置失败");
      }
    });

    $("credForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = $("saveCredBtn");
      btn.disabled = true;
      const runSign = $("runSignCheckbox").checked;
      btn.textContent = runSign ? "保存并验证中..." : "保存中...";

      const res = await api("/api/credentials", {
        method: "POST",
        body: JSON.stringify({
          appId: $("appIdInput").value.trim() || undefined,
          authorization: $("authInput").value.trim() || undefined,
          runSign,
        }),
      });
      btn.disabled = false;
      btn.textContent = "加密保存凭证";

      if (res.ok) {
        const msg = res.data.signRecord
          ? "已保存 · " + res.data.signRecord.summary
          : "凭证已加密保存";
        showToast(msg);
        closeModal("credModal");
        await loadBootstrap(state.currentMonth);
      } else {
        showToast(res.data.error || "保存失败");
      }
    });

    $("resetToEnvBtn").addEventListener("click", async () => {
      if (!confirm("确定清除 KV 覆盖并恢复使用 Cloudflare Secrets 默认凭证吗？")) return;
      const res = await api("/api/credentials", { method: "DELETE" });
      if (res.ok) {
        showToast("已恢复 Secrets 默认凭证");
        await loadBootstrap(state.currentMonth);
        renderCredentialsModal();
      } else {
        showToast(res.data.error || "操作失败");
      }
    });

    // Initial boot
    loadBootstrap();
  </script>
</body>
</html>`;
}
