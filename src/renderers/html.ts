import { formatPct, formatYuan } from "../analytics.js";
import type { PulseReport } from "../types.js";
import {
  COMPLIANCE_DISCLAIMER,
  renderDeepDigestMarkdown,
  renderSocialPostMarkdown,
} from "./markdown.js";

function esc(value: unknown): string {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function sentimentColor(score: number): string {
  if (score >= 68) return "#f43f5e";
  if (score >= 45) return "#f59e0b";
  return "#10b981";
}

function renderGaugeSvg(score: number, regime: string): string {
  const radius = 58;
  const circumference = Math.PI * radius; // semi-circle
  const dashOffset = circumference * (1 - Math.max(0, Math.min(100, score)) / 100);
  const color = sentimentColor(score);
  return `<svg viewBox="0 0 160 96" class="gauge-svg" role="img" aria-label="情绪温度 ${score} 分 ${esc(regime)}">
    <path d="M 22 80 A 58 58 0 0 1 138 80" fill="none" stroke="rgba(148,163,184,0.2)" stroke-width="12" stroke-linecap="round"/>
    <path d="M 22 80 A 58 58 0 0 1 138 80" fill="none" stroke="${color}" stroke-width="12" stroke-linecap="round"
      stroke-dasharray="${circumference.toFixed(1)}" stroke-dashoffset="${dashOffset.toFixed(1)}"/>
    <text x="80" y="64" text-anchor="middle" fill="currentColor" font-size="30" font-weight="800">${score}</text>
    <text x="80" y="84" text-anchor="middle" fill="${color}" font-size="13" font-weight="700">${esc(regime)}</text>
  </svg>`;
}

function renderHeightTrendSvg(trend: PulseReport["recentLadderHeightTrend"]): string {
  if (trend.length === 0) {
    return `<div class="empty">暂无近 15 日连板高度走势</div>`;
  }
  const maxVal = Math.max(...trend.map((t) => t.maxBoard), 5);
  const w = 420;
  const h = 110;
  const padX = 24;
  const padY = 18;
  const step = trend.length > 1 ? (w - padX * 2) / (trend.length - 1) : 0;

  const points = trend.map((t, i) => {
    const x = padX + i * step;
    const y = h - padY - (t.maxBoard / maxVal) * (h - padY * 2);
    return { x, y, ...t };
  });

  const polyline = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const dots = points
    .map(
      (p) => `<g>
        <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4" fill="#f43f5e" />
        <text x="${p.x.toFixed(1)}" y="${(p.y - 8).toFixed(1)}" text-anchor="middle" fill="#cbd5e1" font-size="10">${p.maxBoard}板</text>
        <text x="${p.x.toFixed(1)}" y="${h - 2}" text-anchor="middle" fill="#64748b" font-size="9">${esc(p.date)}</text>
      </g>`,
    )
    .join("");

  return `<svg viewBox="0 0 ${w} ${h}" class="trend-svg" role="img" aria-label="近期连板高度趋势">
    <polyline fill="none" stroke="#f43f5e" stroke-width="2.5" stroke-linejoin="round" points="${polyline}" />
    ${dots}
  </svg>`;
}

export function renderDashboardHtml(
  report: PulseReport,
  extra?: { digestMd?: string; xhsMd?: string; enableLiveRefresh?: boolean },
): string {
  const digestMd = extra?.digestMd ?? renderDeepDigestMarkdown(report);
  const xhsMd = extra?.xhsMd ?? renderSocialPostMarkdown(report);
  const {
    meta,
    indices,
    sentiment,
    themes,
    ladderTiers,
    recentLadderHeightTrend,
    limitUpPool,
    limitDownPool,
    limitBreakPool,
    smartMoney,
    resonance,
    hotStocks,
    skyrocketStocks,
    hotTopics,
    qdii,
  } = report;

  const maxThemeCount = Math.max(...themes.map((t) => t.limitUpCount), 1);

  const indexStrip = indices
    .map((idx) => {
      const cls = idx.changePct >= 0 ? "up" : "down";
      return `<div class="idx-card">
        <div class="idx-top">
          <span class="idx-name">${esc(idx.name)}</span>
          <span class="idx-code">${esc(idx.thscode)}</span>
        </div>
        <div class="idx-mid">
          <strong class="${cls}">${idx.lastPrice.toFixed(2)}</strong>
          <span class="pill ${cls}">${esc(formatPct(idx.changePct, true))}</span>
        </div>
        <div class="idx-foot">成交额 ${esc(formatYuan(idx.turnover))}</div>
      </div>`;
    })
    .join("");

  const themesHtml = themes
    .map((t, idx) => {
      const width = Math.max(10, Math.round((t.limitUpCount / maxThemeCount) * 100));
      const leaders = t.leaders
        .map(
          (l) =>
            `<span class="tag">${esc(l.name)} <b>${esc(l.continueDayText)}</b> <small>${esc(l.limitUpTime)}</small></span>`,
        )
        .join("");
      return `<div class="theme-card">
        <div class="theme-head">
          <div>
            <span class="rank-num">#${idx + 1}</span>
            <strong>${esc(t.theme)}</strong>
            ${t.dragonTigerMentions > 0 ? `<span class="mini-pill">龙虎榜提及 ${t.dragonTigerMentions}</span>` : ""}
          </div>
          <div class="theme-metrics">
            <span class="up"><b>${t.limitUpCount}</b> 涨停</span>
            <span>最高 <b>${t.maxBoard}板</b></span>
            <span>封单 <b>${esc(formatYuan(t.totalSealMoney))}</b></span>
          </div>
        </div>
        <div class="bar-track"><div class="bar-fill" style="width:${width}%"></div></div>
        <div class="tag-row">${leaders}</div>
      </div>`;
    })
    .join("");

  const ladderHtml = ladderTiers
    .map((tier) => {
      const promo =
        tier.promotionRatePct !== null
          ? `<span class="mini-pill">晋级率 ${tier.promotionRatePct.toFixed(1)}%</span>`
          : "";
      const stocks = tier.stocks
        .map(
          (s) =>
            `<span class="stock-pill" title="${esc(s.reason)}"><b>${esc(s.name)}</b> <small>${esc(s.limitUpTime)} · ${esc(s.reason.split("+")[0] || s.reason)}</small></span>`,
        )
        .join("");
      return `<div class="ladder-row">
        <div class="ladder-left">
          <span class="board-badge ${tier.boardNum >= 4 ? "high" : ""}">${esc(tier.label)}</span>
          <span class="muted">${tier.count} 家</span>
          ${promo}
        </div>
        <div class="ladder-stocks">${stocks || '<span class="muted">见全池列表</span>'}</div>
      </div>`;
    })
    .join("");

  const resonanceRows = resonance
    .map((r) => {
      const cls = (r.changePct ?? 0) >= 0 ? "up" : "down";
      const sigTags = r.signals.map((s) => `<span class="sig-tag">${esc(s)}</span>`).join("");
      return `<tr>
        <td><strong>${esc(r.name)}</strong><div class="muted small">${esc(r.thscode)}</div></td>
        <td><span class="count-badge">${r.signalCount}维</span></td>
        <td>${sigTags}</td>
        <td class="${cls} num">${r.changePct !== null ? esc(formatPct(r.changePct, true)) : "--"}</td>
        <td class="num">${esc(formatYuan(r.dragonTigerNetValue))}</td>
        <td class="small muted">${esc(r.reason || "--")}</td>
      </tr>`;
    })
    .join("");

  const topicsHtml = hotTopics
    .map((t) => {
      const pin = t.pinned_flag ? `<span class="mini-pill hot">${esc(t.pin_label || "置顶")}</span>` : "";
      const imp = t.important_flag ? `<span class="mini-pill">重要</span>` : "";
      const chain = t.propagation_chain
        ? `<div class="chain-box"><span>传导链路</span><code>${esc(t.propagation_chain)}</code></div>`
        : "";
      const safeUrl = /^https?:\/\//.test(t.url) ? t.url : "#";
      return `<article class="topic-card">
        <div class="topic-meta">${pin}${imp}<span class="muted small">${esc(t.source_updated_at || t.source_created_at || "")}</span></div>
        <h4><a href="${esc(safeUrl)}" target="_blank" rel="noopener noreferrer">${esc(t.title)}</a></h4>
        ${chain}
      </article>`;
    })
    .join("");

  const hotHtml = hotStocks
    .slice(0, 12)
    .map(
      (h) => `<li>
        <span class="rank-pill">${h.rank}</span>
        <strong>${esc(h.name)}</strong>
        <span class="muted small">${esc(h.ticker)}</span>
        <span class="trend ${h.rank_trend === "up" ? "up" : h.rank_trend === "down" ? "down" : "muted"}">
          ${h.rank_change !== null ? `${h.rank_change > 0 ? "↑" : h.rank_change < 0 ? "↓" : "–"}${Math.abs(h.rank_change)}` : "--"}
        </span>
      </li>`,
    )
    .join("");

  const skyrocketHtml = skyrocketStocks
    .slice(0, 12)
    .map(
      (h) => `<li>
        <span class="rank-pill hot">${h.rank}</span>
        <strong>${esc(h.name)}</strong>
        <span class="muted small">${esc(h.ticker)}</span>
        <span class="trend up">${h.rank_change !== null ? `+${h.rank_change}` : "飙升"}</span>
      </li>`,
    )
    .join("");

  const orgRows = smartMoney.topOrgBuy
    .map((s) => {
      const cls = s.change >= 0 ? "up" : "down";
      return `<tr>
        <td><strong>${esc(s.name)}</strong><div class="muted small">${esc(s.thscode)}</div></td>
        <td class="${cls} num">${esc(formatPct(s.change, false))}</td>
        <td class="up num"><strong>${esc(formatYuan(s.org_net_value))}</strong></td>
        <td class="num">${s.org_buy_num ?? "--"}买 / ${s.org_sell_num ?? "--"}卖</td>
        <td class="num">${esc(formatYuan(s.hot_money_net_value))}</td>
        <td class="num">${esc(formatYuan(s.net_value))}</td>
      </tr>`;
    })
    .join("");

  const seatCards = smartMoney.topHotMoneySeats
    .map((seat) => {
      const picks = seat.rows
        .slice(0, 4)
        .map(
          (r) => `<div class="seat-pick">
            <span><strong>${esc(r.name)}</strong> <small class="muted">${esc(r.ticker)}</small></span>
            <span class="up">${esc(formatYuan(r.hot_money_item_net_value ?? r.net_value))}</span>
          </div>`,
        )
        .join("");
      return `<div class="seat-card">
        <div class="seat-head">
          <strong>${esc(seat.name)}</strong>
          <span class="up">净买 ${esc(formatYuan(seat.buying))}</span>
        </div>
        ${picks}
      </div>`;
    })
    .join("");

  const limitUpRows = limitUpPool
    .map(
      (s) => `<tr data-search="${esc(`${s.name} ${s.ticker} ${s.thscode} ${s.limit_up_reason ?? ""} ${s.continue_day_text}`.toLowerCase())}">
        <td><strong>${esc(s.name)}</strong><div class="muted small">${esc(s.thscode)}</div></td>
        <td><span class="board-badge ${s.continue_day_cnt >= 4 ? "high" : ""}">${esc(s.continue_day_text || `${s.continue_day_cnt}板`)}</span></td>
        <td class="num">${s.last_price.toFixed(2)}</td>
        <td class="up num">${esc(formatPct(s.price_change_ratio_pct, true))}</td>
        <td class="num">${esc(s.limit_up_time)}</td>
        <td class="num">${esc(formatYuan(s.seal_money))}</td>
        <td class="small">${esc(s.limit_up_reason || "--")}</td>
      </tr>`,
    )
    .join("");

  const limitBreakRows = limitBreakPool
    .map(
      (s) => `<tr data-search="${esc(`${s.name} ${s.ticker} ${s.thscode}`.toLowerCase())}">
        <td><strong>${esc(s.name)}</strong><div class="muted small">${esc(s.thscode)}</div></td>
        <td class="num">${s.last_price.toFixed(2)}</td>
        <td class="${s.price_change_ratio_pct >= 0 ? "up" : "down"} num">${esc(formatPct(s.price_change_ratio_pct, true))}</td>
        <td class="num">${s.open_times} 次</td>
        <td class="num">${s.turnover_ratio_pct.toFixed(2)}%</td>
        <td class="num">${esc(formatYuan(s.turnover))}</td>
      </tr>`,
    )
    .join("");

  const limitDownRows = limitDownPool
    .map(
      (s) => `<tr data-search="${esc(`${s.name} ${s.ticker} ${s.thscode}`.toLowerCase())}">
        <td><strong>${esc(s.name)}</strong><div class="muted small">${esc(s.thscode)}</div></td>
        <td class="num">${s.last_price.toFixed(2)}</td>
        <td class="down num">${esc(formatPct(s.price_change_ratio_pct, true))}</td>
        <td class="num">${esc(s.first_limit_time)}</td>
        <td class="num">${esc(s.last_limit_time)}</td>
        <td class="num">${s.turnover_ratio_pct.toFixed(2)}%</td>
      </tr>`,
    )
    .join("");

  const qdiiSummaryCards = qdii.summary
    .map(
      (s) => `<div class="kpi-card">
        <div class="muted small">${esc(s.label)}</div>
        <div class="kpi-big">${s.buyable} <small class="muted">/ ${s.total} 可购</small></div>
        <div class="muted small">无限额 ${s.unlimited} 只 · 限额合计 ${esc(s.totalLimit)}</div>
      </div>`,
    )
    .join("");

  const qdiiRows = qdii.tightestQuota
    .map(
      (f) => `<tr>
        <td><span class="mini-pill">${esc(f.categoryLabel)}</span></td>
        <td><strong>${esc(f.fundName)}</strong><div class="muted small">${esc(f.thscode)}</div></td>
        <td class="num"><strong class="${f.isUnlimited ? "down" : "up"}">${esc(f.quotaLabel)}</strong></td>
        <td class="num">${esc(f.yearReturnPct)}</td>
        <td class="small muted">${esc(f.shareClasses.join(" / ") || "--")}</td>
      </tr>`,
    )
    .join("");

  const warningsBanner =
    meta.warnings.length > 0
      ? `<div class="warn-banner">部分数据源降级提示：${esc(meta.warnings.join("；"))}</div>`
      : "";

  const liveRefreshBar = extra?.enableLiveRefresh
    ? `<div class="byok-bar">
        <input id="byokKey" type="password" placeholder="可选：输入你的 HITHINK_FINANCE_API_KEY 实时拉取（仅内存使用，不落盘）" />
        <input id="byokDate" type="date" value="${esc(meta.tradeDate)}" />
        <button id="btnRefresh" type="button">实时刷新盘后数据</button>
        <span id="refreshStatus" class="small muted"></span>
      </div>`
    : "";

  return `<!doctype html>
<html lang="zh-CN" data-theme="dark">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%230f172a'/%3E%3Cpath d='M10 38h10l6-16 10 26 7-14h11' fill='none' stroke='%23f43f5e' stroke-width='5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E" />
  <title>${esc(meta.brandName)} · ${esc(meta.tradeDate)} A股盘后复盘看板</title>
  <style>
    :root {
      --bg: #070b14;
      --surface: #0f172a;
      --surface-2: #162038;
      --border: rgba(148, 163, 184, 0.16);
      --text: #f1f5f9;
      --muted: #94a3b8;
      --up: #f43f5e;
      --down: #10b981;
      --accent: #38bdf8;
    }
    [data-theme="light"] {
      --bg: #f8fafc;
      --surface: #ffffff;
      --surface-2: #f1f5f9;
      --border: rgba(15, 23, 42, 0.12);
      --text: #0f172a;
      --muted: #475569;
      --up: #e11d48;
      --down: #059669;
      --accent: #0284c7;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
    }
    .container { max-width: 1280px; margin: 0 auto; padding: 20px 18px 48px; }
    header.top {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      margin-bottom: 18px;
    }
    .brand { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .brand h1 { margin: 0; font-size: 22px; letter-spacing: -0.02em; }
    .badge {
      font-size: 11px;
      font-weight: 700;
      padding: 3px 9px;
      border-radius: 999px;
      background: rgba(56, 189, 248, 0.14);
      color: var(--accent);
      border: 1px solid rgba(56, 189, 248, 0.3);
    }
    .badge.demo {
      background: rgba(245, 158, 11, 0.16);
      color: #f59e0b;
      border-color: rgba(245, 158, 11, 0.35);
    }
    .actions { display: flex; gap: 8px; flex-wrap: wrap; }
    button, .btn-link {
      background: var(--surface-2);
      color: var(--text);
      border: 1px solid var(--border);
      padding: 7px 13px;
      border-radius: 9px;
      font-size: 13px;
      cursor: pointer;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    button:hover, .btn-link:hover { border-color: var(--accent); }
    .byok-bar {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
      margin-bottom: 16px;
      padding: 12px 14px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
    }
    .byok-bar input[type="password"] {
      flex: 1;
      min-width: 260px;
      padding: 8px 10px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--bg);
      color: var(--text);
    }
    .byok-bar input[type="date"] {
      padding: 7px 10px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--bg);
      color: var(--text);
    }
    .warn-banner {
      background: rgba(245, 158, 11, 0.12);
      border: 1px solid rgba(245, 158, 11, 0.3);
      color: #fbbf24;
      padding: 10px 14px;
      border-radius: 10px;
      font-size: 13px;
      margin-bottom: 14px;
    }
    .idx-strip {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 10px;
      margin-bottom: 16px;
    }
    .idx-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 12px 14px;
    }
    .idx-top { display: flex; justify-content: space-between; font-size: 12px; color: var(--muted); }
    .idx-mid { display: flex; justify-content: space-between; align-items: baseline; margin: 6px 0 4px; }
    .idx-mid strong { font-size: 20px; font-variant-numeric: tabular-nums; }
    .idx-foot { font-size: 11px; color: var(--muted); }
    .pill { font-size: 12px; font-weight: 700; padding: 2px 7px; border-radius: 6px; }
    .pill.up { background: rgba(244, 63, 94, 0.15); color: var(--up); }
    .pill.down { background: rgba(16, 185, 129, 0.15); color: var(--down); }
    .up { color: var(--up); }
    .down { color: var(--down); }
    .muted { color: var(--muted); }
    .small { font-size: 12px; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }

    .hero {
      display: grid;
      grid-template-columns: 280px 1fr;
      gap: 16px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 18px 20px;
      margin-bottom: 18px;
    }
    @media (max-width: 820px) { .hero { grid-template-columns: 1fr; } }
    .gauge-panel {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      border-right: 1px solid var(--border);
      padding-right: 16px;
    }
    @media (max-width: 820px) { .gauge-panel { border-right: 0; border-bottom: 1px solid var(--border); padding-right: 0; padding-bottom: 14px; } }
    .gauge-svg { width: 170px; height: 102px; }
    .headline { margin: 8px 0 0; font-size: 13px; color: var(--muted); text-align: center; }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(135px, 1fr));
      gap: 10px;
      margin-bottom: 14px;
    }
    .kpi-card {
      background: var(--surface-2);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 11px 13px;
    }
    .kpi-big { font-size: 22px; font-weight: 800; margin-top: 3px; font-variant-numeric: tabular-nums; }
    .breakdown {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
    }
    @media (max-width: 640px) { .breakdown { grid-template-columns: repeat(2, 1fr); } }
    .bd-item { font-size: 12px; }
    .bar-track { height: 7px; border-radius: 999px; background: rgba(148, 163, 184, 0.16); overflow: hidden; margin-top: 5px; }
    .bar-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, #f43f5e, #fb923c); }

    .tabs {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      margin-bottom: 14px;
      border-bottom: 1px solid var(--border);
      padding-bottom: 10px;
    }
    .tab-btn.active {
      background: rgba(56, 189, 248, 0.16);
      border-color: var(--accent);
      color: var(--accent);
      font-weight: 700;
    }
    .panel { display: none; }
    .panel.active { display: block; }
    .grid-2 { display: grid; grid-template-columns: 1.25fr 1fr; gap: 16px; }
    @media (max-width: 960px) { .grid-2 { grid-template-columns: 1fr; } }
    .box {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 16px 18px;
      margin-bottom: 16px;
    }
    .box h3 { margin: 0 0 12px; font-size: 16px; display: flex; justify-content: space-between; align-items: center; }

    .theme-card {
      padding: 11px 0;
      border-bottom: 1px solid var(--border);
    }
    .theme-card:last-child { border-bottom: 0; }
    .theme-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
    .rank-num { color: var(--accent); font-weight: 800; margin-right: 6px; }
    .theme-metrics { display: flex; gap: 12px; font-size: 12px; color: var(--muted); }
    .tag-row { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
    .tag, .stock-pill {
      font-size: 12px;
      padding: 3px 8px;
      border-radius: 7px;
      background: var(--surface-2);
      border: 1px solid var(--border);
    }
    .mini-pill {
      font-size: 11px;
      padding: 2px 7px;
      border-radius: 999px;
      background: rgba(56, 189, 248, 0.14);
      color: var(--accent);
      margin-left: 6px;
    }
    .mini-pill.hot { background: rgba(244, 63, 94, 0.16); color: var(--up); }
    .board-badge {
      display: inline-block;
      font-size: 11px;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 6px;
      background: rgba(244, 63, 94, 0.14);
      color: var(--up);
    }
    .board-badge.high { background: var(--up); color: #fff; }
    .ladder-row {
      padding: 9px 0;
      border-bottom: 1px solid var(--border);
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .ladder-row:last-child { border-bottom: 0; }
    .ladder-left { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .ladder-stocks { display: flex; flex-wrap: wrap; gap: 6px; }
    .trend-svg { width: 100%; height: auto; }

    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { padding: 9px 10px; border-bottom: 1px solid var(--border); text-align: left; vertical-align: middle; }
    th { font-size: 12px; color: var(--muted); font-weight: 600; }
    .table-wrap { overflow-x: auto; }
    .sig-tag {
      display: inline-block;
      font-size: 11px;
      padding: 2px 6px;
      border-radius: 5px;
      background: rgba(56, 189, 248, 0.12);
      color: var(--accent);
      margin: 2px 4px 2px 0;
    }
    .count-badge {
      font-size: 12px;
      font-weight: 700;
      padding: 2px 7px;
      border-radius: 6px;
      background: rgba(244, 63, 94, 0.16);
      color: var(--up);
    }

    .topic-card {
      padding: 12px;
      border-radius: 10px;
      background: var(--surface-2);
      border: 1px solid var(--border);
      margin-bottom: 10px;
    }
    .topic-card h4 { margin: 6px 0; font-size: 14px; }
    .topic-card a { color: var(--text); text-decoration: none; }
    .topic-card a:hover { color: var(--accent); }
    .chain-box {
      margin-top: 8px;
      padding: 7px 10px;
      border-radius: 8px;
      background: rgba(56, 189, 248, 0.1);
      font-size: 12px;
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .chain-box span { color: var(--accent); font-weight: 700; }

    .rank-list { list-style: none; padding: 0; margin: 0; }
    .rank-list li {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 7px 0;
      border-bottom: 1px solid var(--border);
      font-size: 13px;
    }
    .rank-list li:last-child { border-bottom: 0; }
    .rank-list .trend { margin-left: auto; font-weight: 700; font-size: 12px; }
    .rank-pill {
      width: 22px;
      height: 22px;
      border-radius: 6px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 11px;
      font-weight: 700;
      background: var(--surface-2);
    }
    .rank-pill.hot { background: rgba(244, 63, 94, 0.18); color: var(--up); }

    .seat-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 10px; }
    .seat-card {
      background: var(--surface-2);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 12px;
    }
    .seat-head { display: flex; justify-content: space-between; margin-bottom: 8px; font-size: 14px; }
    .seat-pick { display: flex; justify-content: space-between; font-size: 12px; padding: 4px 0; border-top: 1px dashed var(--border); }

    .search-bar {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
      margin-bottom: 12px;
      align-items: center;
    }
    .search-bar input {
      flex: 1;
      min-width: 220px;
      padding: 8px 12px;
      border-radius: 9px;
      border: 1px solid var(--border);
      background: var(--surface-2);
      color: var(--text);
    }
    textarea.copy-area {
      width: 100%;
      min-height: 240px;
      background: var(--bg);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 12px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      resize: vertical;
    }
    footer {
      margin-top: 28px;
      padding-top: 14px;
      border-top: 1px solid var(--border);
      font-size: 12px;
      color: var(--muted);
      display: flex;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 10px;
    }
  </style>
</head>
<body>
  <div class="container">
    <header class="top">
      <div class="brand">
        <h1>${esc(meta.brandName)}</h1>
        <span class="badge">${esc(meta.tradeDate)}</span>
        <span class="badge ${meta.isDemo ? "demo" : ""}">${meta.isDemo ? "DEMO 演示数据" : "LIVE 同花顺扶摇数据"}</span>
      </div>
      <div class="actions">
        <a class="btn-link" href="./cards.html">📱 3:4 社媒图文卡片</a>
        <button id="btnCopyXhs" type="button">📋 复制小红书文案</button>
        <button id="btnCopyDigest" type="button">📝 复制公众号长文</button>
        <button id="btnTheme" type="button">🌗 切换明暗</button>
      </div>
    </header>

    ${liveRefreshBar}
    ${warningsBanner}

    <section class="idx-strip">${indexStrip}</section>

    <section class="hero">
      <div class="gauge-panel">
        ${renderGaugeSvg(sentiment.score, sentiment.regime)}
        <p class="headline">${esc(sentiment.headline)}</p>
      </div>
      <div>
        <div class="kpi-grid">
          <div class="kpi-card"><div class="muted small">涨停家数</div><div class="kpi-big up">${sentiment.limitUpCount}</div></div>
          <div class="kpi-card"><div class="muted small">炸板家数</div><div class="kpi-big">${sentiment.limitBreakCount}</div></div>
          <div class="kpi-card"><div class="muted small">跌停家数</div><div class="kpi-big down">${sentiment.limitDownCount}</div></div>
          <div class="kpi-card"><div class="muted small">封板率</div><div class="kpi-big up">${sentiment.sealRatePct.toFixed(1)}%</div></div>
          <div class="kpi-card"><div class="muted small">最高连板</div><div class="kpi-big">${sentiment.maxBoardHeight} 板</div></div>
          <div class="kpi-card"><div class="muted small">涨停池封单合计</div><div class="kpi-big">${esc(formatYuan(sentiment.totalSealMoney))}</div></div>
        </div>
        <div class="breakdown">
          <div class="bd-item">
            <div style="display:flex;justify-content:space-between;"><span>封板质量</span><b>${sentiment.breakdown.sealRateScore}/30</b></div>
            <div class="bar-track"><div class="bar-fill" style="width:${Math.round((sentiment.breakdown.sealRateScore / 30) * 100)}%"></div></div>
          </div>
          <div class="bd-item">
            <div style="display:flex;justify-content:space-between;"><span>涨跌停广度</span><b>${sentiment.breakdown.limitRatioScore}/30</b></div>
            <div class="bar-track"><div class="bar-fill" style="width:${Math.round((sentiment.breakdown.limitRatioScore / 30) * 100)}%"></div></div>
          </div>
          <div class="bd-item">
            <div style="display:flex;justify-content:space-between;"><span>连板高度</span><b>${sentiment.breakdown.heightScore}/20</b></div>
            <div class="bar-track"><div class="bar-fill" style="width:${Math.round((sentiment.breakdown.heightScore / 20) * 100)}%"></div></div>
          </div>
          <div class="bd-item">
            <div style="display:flex;justify-content:space-between;"><span>梯队晋级</span><b>${sentiment.breakdown.promotionScore}/20</b></div>
            <div class="bar-track"><div class="bar-fill" style="width:${Math.round((sentiment.breakdown.promotionScore / 20) * 100)}%"></div></div>
          </div>
        </div>
      </div>
    </section>

    <nav class="tabs" role="tablist">
      <button class="tab-btn active" data-tab="mainline" type="button">🔥 主线题材 &amp; 连板天梯</button>
      <button class="tab-btn" data-tab="resonance" type="button">🎯 多维共振 &amp; 热点传导</button>
      <button class="tab-btn" data-tab="smartmoney" type="button">💰 龙虎榜机构 &amp; 游资</button>
      <button class="tab-btn" data-tab="pools" type="button">📋 涨跌停全池检索</button>
      <button class="tab-btn" data-tab="qdii" type="button">🌍 QDII 限购雷达 &amp; 发文台</button>
    </nav>

    <!-- Tab 1: Mainline & Ladder -->
    <section class="panel active" id="tab-mainline">
      <div class="grid-2">
        <div class="box">
          <h3>最强主线题材（涨停归因自动聚类） <span class="muted small">共 ${themes.length} 条主线</span></h3>
          ${themesHtml || '<p class="muted">暂无涨停归因主线。</p>'}
        </div>
        <div>
          <div class="box">
            <h3>连板高度趋势（近 ${recentLadderHeightTrend.length} 个交易日）</h3>
            ${renderHeightTrendSvg(recentLadderHeightTrend)}
          </div>
          <div class="box">
            <h3>当日连板梯队与晋级率</h3>
            ${ladderHtml || '<p class="muted">暂无连板梯队数据。</p>'}
          </div>
        </div>
      </div>
    </section>

    <!-- Tab 2: Resonance & Hot Topics -->
    <section class="panel" id="tab-resonance">
      <div class="box">
        <h3>多维信号共振雷达（涨停 × 龙虎榜 × 热榜 × 飙升榜）</h3>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>标的</th><th>共振强度</th><th>触发信号</th><th class="num">涨跌幅</th><th class="num">龙虎榜净买</th><th>归因 / 逻辑</th></tr>
            </thead>
            <tbody>${resonanceRows || '<tr><td colspan="6" class="muted">暂无多维共振标的</td></tr>'}</tbody>
          </table>
        </div>
      </div>
      <div class="grid-2">
        <div class="box">
          <h3>热门深度专题与产业链传导</h3>
          ${topicsHtml || '<p class="muted">暂无热门深度专题。</p>'}
        </div>
        <div class="grid-2" style="grid-template-columns:1fr 1fr;">
          <div class="box">
            <h3>同花顺热股榜</h3>
            <ul class="rank-list">${hotHtml || '<li class="muted">暂无数据</li>'}</ul>
          </div>
          <div class="box">
            <h3>热度飙升榜</h3>
            <ul class="rank-list">${skyrocketHtml || '<li class="muted">暂无数据</li>'}</ul>
          </div>
        </div>
      </div>
    </section>

    <!-- Tab 3: Smart Money -->
    <section class="panel" id="tab-smartmoney">
      <div class="box">
        <h3>机构净买入 TOP 榜（龙虎榜日期：${esc(smartMoney.tradeDate)} · 上榜 ${smartMoney.totalStockCount} 股）</h3>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>标的</th><th class="num">涨跌幅</th><th class="num">机构净买</th><th class="num">机构席位</th><th class="num">游资净买</th><th class="num">龙虎榜净买</th></tr>
            </thead>
            <tbody>${orgRows || '<tr><td colspan="6" class="muted">暂无机构净买记录</td></tr>'}</tbody>
          </table>
        </div>
      </div>
      <div class="box">
        <h3>活跃游资席位聚焦</h3>
        <div class="seat-grid">${seatCards || '<p class="muted">暂无游资席位聚合数据。</p>'}</div>
      </div>
    </section>

    <!-- Tab 4: Pools Search -->
    <section class="panel" id="tab-pools">
      <div class="box">
        <div class="search-bar">
          <input id="poolSearch" type="search" placeholder="输入股票名称、代码或涨停原因关键词（如：存储芯片、机器人、300）实时过滤…" />
          <button class="pool-switch active" data-pool="up" type="button">涨停池 (${limitUpPool.length})</button>
          <button class="pool-switch" data-pool="break" type="button">炸板池 (${limitBreakPool.length})</button>
          <button class="pool-switch" data-pool="down" type="button">跌停池 (${limitDownPool.length})</button>
        </div>

        <div class="table-wrap pool-table" id="pool-up">
          <table>
            <thead><tr><th>标的</th><th>连板</th><th class="num">现价</th><th class="num">涨跌幅</th><th class="num">封板时间</th><th class="num">封单额</th><th>涨停原因</th></tr></thead>
            <tbody>${limitUpRows || '<tr><td colspan="7" class="muted">空</td></tr>'}</tbody>
          </table>
        </div>

        <div class="table-wrap pool-table" id="pool-break" style="display:none;">
          <table>
            <thead><tr><th>标的</th><th class="num">现价</th><th class="num">涨跌幅</th><th class="num">开板次数</th><th class="num">换手率</th><th class="num">成交额</th></tr></thead>
            <tbody>${limitBreakRows || '<tr><td colspan="6" class="muted">空</td></tr>'}</tbody>
          </table>
        </div>

        <div class="table-wrap pool-table" id="pool-down" style="display:none;">
          <table>
            <thead><tr><th>标的</th><th class="num">现价</th><th class="num">涨跌幅</th><th class="num">首次跌停</th><th class="num">最后跌停</th><th class="num">换手率</th></tr></thead>
            <tbody>${limitDownRows || '<tr><td colspan="6" class="muted">空</td></tr>'}</tbody>
          </table>
        </div>
      </div>
    </section>

    <!-- Tab 5: QDII & Publishing Studio -->
    <section class="panel" id="tab-qdii">
      <div class="box">
        <h3>QDII 限购额度雷达（按最紧限额排序，辅助低风险套利观察）</h3>
        <div class="kpi-grid">${qdiiSummaryCards || '<div class="muted small">暂无 QDII 汇总</div>'}</div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>分类</th><th>基金名称 / 代码</th><th class="num">单日限购额度</th><th class="num">近一年收益</th><th>共享份额</th></tr></thead>
            <tbody>${qdiiRows || '<tr><td colspan="5" class="muted">暂无可购 QDII 列表</td></tr>'}</tbody>
          </table>
        </div>
      </div>

      <div class="grid-2">
        <div class="box">
          <h3>小红书 / 即刻短图文文案 <button id="btnCopyXhs2" type="button">一键复制</button></h3>
          <textarea id="xhsText" class="copy-area" readonly>${esc(xhsMd)}</textarea>
        </div>
        <div class="box">
          <h3>公众号 / 雪球 / 知识星球长文 <button id="btnCopyDigest2" type="button">一键复制</button></h3>
          <textarea id="digestText" class="copy-area" readonly>${esc(digestMd)}</textarea>
        </div>
      </div>
    </section>

    <footer>
      <div>${esc(COMPLIANCE_DISCLAIMER)}</div>
      <div>Powered by <strong>AShare Pulse</strong> · Data via Hithink Financial API · ${esc(meta.generatedAt)}</div>
    </footer>
  </div>

  <script>
    (function () {
      const tabBtns = document.querySelectorAll('.tab-btn');
      const panels = document.querySelectorAll('.panel');
      tabBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          const target = btn.dataset.tab;
          tabBtns.forEach((b) => b.classList.toggle('active', b === btn));
          panels.forEach((p) => p.classList.toggle('active', p.id === 'tab-' + target));
        });
      });

      const poolBtns = document.querySelectorAll('.pool-switch');
      const poolTables = document.querySelectorAll('.pool-table');
      poolBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = 'pool-' + btn.dataset.pool;
          poolBtns.forEach((b) => b.classList.toggle('active', b === btn));
          poolTables.forEach((t) => { t.style.display = t.id === id ? 'block' : 'none'; });
        });
      });

      const searchInput = document.getElementById('poolSearch');
      if (searchInput) {
        searchInput.addEventListener('input', () => {
          const q = searchInput.value.trim().toLowerCase();
          document.querySelectorAll('.pool-table tbody tr[data-search]').forEach((row) => {
            const hay = row.getAttribute('data-search') || '';
            row.style.display = !q || hay.includes(q) ? '' : 'none';
          });
        });
      }

      async function copyFrom(id, triggerBtn) {
        const el = document.getElementById(id);
        if (!el) return;
        try {
          await navigator.clipboard.writeText(el.value);
          const orig = triggerBtn.textContent;
          triggerBtn.textContent = '✓ 已复制';
          setTimeout(() => { triggerBtn.textContent = orig; }, 1600);
        } catch {
          el.select();
          document.execCommand('copy');
        }
      }

      document.getElementById('btnCopyXhs')?.addEventListener('click', (e) => copyFrom('xhsText', e.currentTarget));
      document.getElementById('btnCopyXhs2')?.addEventListener('click', (e) => copyFrom('xhsText', e.currentTarget));
      document.getElementById('btnCopyDigest')?.addEventListener('click', (e) => copyFrom('digestText', e.currentTarget));
      document.getElementById('btnCopyDigest2')?.addEventListener('click', (e) => copyFrom('digestText', e.currentTarget));

      document.getElementById('btnTheme')?.addEventListener('click', () => {
        const html = document.documentElement;
        html.dataset.theme = html.dataset.theme === 'dark' ? 'light' : 'dark';
      });

      const btnRefresh = document.getElementById('btnRefresh');
      if (btnRefresh) {
        btnRefresh.addEventListener('click', async () => {
          const status = document.getElementById('refreshStatus');
          const apiKey = document.getElementById('byokKey')?.value?.trim() || '';
          const date = document.getElementById('byokDate')?.value?.trim() || '';
          btnRefresh.disabled = true;
          if (status) status.textContent = '正在拉取最新盘后数据…';
          try {
            const headers = { 'Content-Type': 'application/json' };
            if (apiKey) headers['X-api-key'] = apiKey;
            const res = await fetch('/api/refresh', {
              method: 'POST',
              headers,
              body: JSON.stringify({ date: date || undefined }),
            });
            const data = await res.json();
            if (!res.ok || !data.ok) {
              throw new Error(data.error || ('HTTP ' + res.status));
            }
            if (status) status.textContent = '刷新成功，正在重新加载…';
            window.location.reload();
          } catch (err) {
            if (status) status.textContent = '刷新失败：' + (err && err.message ? err.message : String(err));
          } finally {
            btnRefresh.disabled = false;
          }
        });
      }
    })();
  </script>
</body>
</html>`;
}
