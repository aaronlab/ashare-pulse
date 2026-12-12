import { formatPct, formatYuan } from "../analytics.js";
import type { PulseReport } from "../types.js";
import { COMPLIANCE_DISCLAIMER } from "./markdown.js";

function esc(value: unknown): string {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function scoreAccent(score: number): string {
  if (score >= 68) return "#f43f5e";
  if (score >= 45) return "#f59e0b";
  return "#10b981";
}

export function renderSocialCardsHtml(report: PulseReport): string {
  const { meta, sentiment, indices, themes, ladderTiers, smartMoney, resonance, hotTopics } = report;
  const accent = scoreAccent(sentiment.score);
  const topThemes = themes.slice(0, 5);
  const maxThemeCount = Math.max(...topThemes.map((t) => t.limitUpCount), 1);
  const topTiers = ladderTiers.filter((t) => t.boardNum >= 2).slice(0, 4);

  const indexPills = indices
    .slice(0, 4)
    .map((idx) => {
      const cls = idx.changePct >= 0 ? "up" : "down";
      return `<div class="idx-pill">
        <span class="idx-name">${esc(idx.name)}</span>
        <strong class="idx-val ${cls}">${esc(formatPct(idx.changePct, true))}</strong>
        <span class="idx-sub">${idx.lastPrice.toFixed(1)}</span>
      </div>`;
    })
    .join("");

  const themeBars = topThemes
    .map((t, i) => {
      const pct = Math.max(12, Math.round((t.limitUpCount / maxThemeCount) * 100));
      const lead = t.leaders
        .slice(0, 2)
        .map((l) => `${l.name}(${l.continueDayText})`)
        .join(" · ");
      return `<div class="bar-item">
        <div class="bar-head">
          <span><strong>#${i + 1} ${esc(t.theme)}</strong></span>
          <span class="bar-meta">${t.limitUpCount}家涨停 · 最高${t.maxBoard}板</span>
        </div>
        <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
        <div class="bar-sub">前排：${esc(lead || "多股首板")}</div>
      </div>`;
    })
    .join("");

  const ladderHtml = topTiers
    .map((tier) => {
      const names = tier.stocks
        .slice(0, 4)
        .map((s) => `<span class="chip">${esc(s.name)}</span>`)
        .join("");
      return `<div class="tier-row">
        <span class="tier-badge">${esc(tier.label)}</span>
        <div class="tier-chips">${names || `<span class="chip muted">${tier.count}家</span>`}</div>
      </div>`;
    })
    .join("");

  const smartRows = (smartMoney.dualDriven.length > 0 ? smartMoney.dualDriven : smartMoney.topNetBuy)
    .slice(0, 5)
    .map((s) => {
      const cls = s.change >= 0 ? "up" : "down";
      return `<div class="sm-row">
        <div>
          <div class="sm-name">${esc(s.name)} <span class="sm-code">${esc(s.ticker)}</span></div>
          <div class="sm-sub">机构 ${esc(formatYuan(s.org_net_value))} · 游资 ${esc(formatYuan(s.hot_money_net_value))}</div>
        </div>
        <div class="sm-right">
          <div class="sm-net">${esc(formatYuan(s.net_value))}</div>
          <div class="sm-chg ${cls}">${esc(formatPct(s.change, false))}</div>
        </div>
      </div>`;
    })
    .join("");

  const resChips = resonance
    .slice(0, 4)
    .map(
      (r) =>
        `<div class="res-item"><strong>${esc(r.name)}</strong><span>${esc(r.signals.slice(0, 3).join(" · "))}</span></div>`,
    )
    .join("");

  const chainTopic = hotTopics.find((t) => t.propagation_chain);

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%230f172a'/%3E%3Cpath d='M10 38h10l6-16 10 26 7-14h11' fill='none' stroke='%23f43f5e' stroke-width='5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E" />
  <title>${esc(meta.brandName)} · 社媒图文卡片 (${esc(meta.tradeDate)})</title>
  <style>
    :root {
      --bg: #070b14;
      --card-bg: linear-gradient(160deg, #121a2f 0%, #0b1120 60%, #090d1a 100%);
      --border: rgba(148, 163, 184, 0.18);
      --text: #f8fafc;
      --muted: #94a3b8;
      --up: #f43f5e;
      --down: #10b981;
      --accent: ${accent};
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
      background: var(--bg);
      color: var(--text);
      padding: 24px;
    }
    .toolbar {
      max-width: 1240px;
      margin: 0 auto 24px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 14px 18px;
      background: rgba(15, 23, 42, 0.9);
      border: 1px solid var(--border);
      border-radius: 14px;
    }
    .toolbar a, .toolbar button {
      background: #1e293b;
      color: #f8fafc;
      border: 1px solid var(--border);
      padding: 8px 14px;
      border-radius: 8px;
      text-decoration: none;
      font-size: 13px;
      cursor: pointer;
    }
    .toolbar button:hover, .toolbar a:hover { background: #334155; }
    .cards-grid {
      max-width: 1240px;
      margin: 0 auto;
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 28px;
    }
    .card {
      width: 380px;
      min-height: 507px;
      background: var(--card-bg);
      border: 1px solid rgba(148, 163, 184, 0.24);
      border-radius: 22px;
      padding: 24px 22px 18px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
      position: relative;
      overflow: hidden;
    }
    .card::before {
      content: "";
      position: absolute;
      inset: -40% -20% auto auto;
      width: 240px;
      height: 240px;
      background: radial-gradient(circle, rgba(244, 63, 94, 0.22), transparent 70%);
      pointer-events: none;
    }
    .card-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 12px;
      color: var(--muted);
      margin-bottom: 14px;
    }
    .badge {
      padding: 3px 9px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 600;
      background: rgba(244, 63, 94, 0.16);
      color: #fda4af;
      border: 1px solid rgba(244, 63, 94, 0.3);
    }
    .badge.demo {
      background: rgba(245, 158, 11, 0.16);
      color: #fcd34d;
      border-color: rgba(245, 158, 11, 0.35);
    }
    h2 {
      margin: 0 0 12px;
      font-size: 21px;
      line-height: 1.3;
      letter-spacing: -0.01em;
    }
    .score-hero {
      display: flex;
      align-items: baseline;
      gap: 12px;
      margin: 6px 0 8px;
    }
    .score-num {
      font-size: 62px;
      font-weight: 800;
      line-height: 1;
      color: var(--accent);
      font-variant-numeric: tabular-nums;
    }
    .score-regime {
      font-size: 20px;
      font-weight: 700;
      padding: 4px 12px;
      border-radius: 10px;
      background: rgba(255, 255, 255, 0.08);
    }
    .headline {
      font-size: 13px;
      color: #cbd5e1;
      line-height: 1.5;
      margin: 0 0 16px;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      margin-bottom: 14px;
    }
    .kpi {
      background: rgba(15, 23, 42, 0.72);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 10px 8px;
      text-align: center;
    }
    .kpi span { display: block; font-size: 11px; color: var(--muted); }
    .kpi strong { display: block; font-size: 18px; margin-top: 3px; font-variant-numeric: tabular-nums; }
    .up { color: var(--up); }
    .down { color: var(--down); }
    .idx-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 8px;
    }
    .idx-pill {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 8px 10px;
      border-radius: 10px;
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid var(--border);
      font-size: 12px;
    }
    .idx-sub { color: var(--muted); font-size: 11px; }
    .bar-item { margin-bottom: 10px; }
    .bar-head { display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 4px; }
    .bar-meta { color: var(--muted); font-size: 11px; }
    .bar-track { height: 7px; border-radius: 999px; background: rgba(148, 163, 184, 0.16); overflow: hidden; }
    .bar-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, #f43f5e, #fb923c); }
    .bar-sub { font-size: 11px; color: var(--muted); margin-top: 3px; }
    .ladder-box {
      margin-top: 10px;
      padding-top: 10px;
      border-top: 1px dashed var(--border);
    }
    .tier-row { display: flex; align-items: center; gap: 8px; margin-bottom: 7px; }
    .tier-badge {
      min-width: 52px;
      text-align: center;
      font-size: 11px;
      font-weight: 700;
      padding: 3px 6px;
      border-radius: 6px;
      background: rgba(244, 63, 94, 0.18);
      color: #fda4af;
    }
    .tier-chips { display: flex; flex-wrap: wrap; gap: 5px; }
    .chip {
      font-size: 11px;
      padding: 2px 7px;
      border-radius: 6px;
      background: rgba(255, 255, 255, 0.06);
      color: #e2e8f0;
    }
    .sm-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 8px 10px;
      border-radius: 10px;
      background: rgba(15, 23, 42, 0.72);
      border: 1px solid var(--border);
      margin-bottom: 8px;
    }
    .sm-name { font-size: 13px; font-weight: 700; }
    .sm-code { font-size: 11px; color: var(--muted); font-weight: 400; }
    .sm-sub { font-size: 11px; color: var(--muted); margin-top: 2px; }
    .sm-right { text-align: right; }
    .sm-net { font-size: 13px; font-weight: 700; color: #fda4af; }
    .sm-chg { font-size: 11px; font-weight: 600; }
    .res-box { margin-top: 10px; }
    .res-item {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      font-size: 11px;
      padding: 5px 0;
      border-bottom: 1px solid rgba(148, 163, 184, 0.1);
      color: #cbd5e1;
    }
    .chain-pill {
      margin-top: 10px;
      padding: 8px 10px;
      border-radius: 10px;
      background: rgba(56, 189, 248, 0.1);
      border: 1px solid rgba(56, 189, 248, 0.25);
      font-size: 11px;
      color: #bae6fd;
      line-height: 1.45;
    }
    .card-foot {
      margin-top: 14px;
      padding-top: 10px;
      border-top: 1px solid rgba(148, 163, 184, 0.14);
      font-size: 10px;
      color: #64748b;
      display: flex;
      justify-content: space-between;
      gap: 8px;
    }
    @media print {
      .toolbar { display: none; }
      body { background: #fff; padding: 0; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div>
      <strong>${esc(meta.brandName)} · 3:4 竖版图文卡片工作室</strong>
      <span style="color:#94a3b8;font-size:12px;margin-left:8px;">适配小红书 / 公众号 / 雪球 / 朋友圈，可直接截图或打印导出</span>
    </div>
    <div style="display:flex;gap:8px;">
      <a href="./index.html">← 返回交互看板</a>
      <button onclick="window.print()">打印 / 存为 PDF</button>
    </div>
  </div>

  <div class="cards-grid">
    <!-- Card 1: Sentiment -->
    <section class="card" id="card-sentiment">
      <div>
        <div class="card-top">
          <span>${esc(meta.tradeDate)} · 01 / 03</span>
          <span class="badge ${meta.isDemo ? "demo" : ""}">${meta.isDemo ? "DEMO 示例" : "盘后情绪"}</span>
        </div>
        <h2>今日 A 股情绪温度计</h2>
        <div class="score-hero">
          <span class="score-num">${sentiment.score}</span>
          <span class="score-regime">${esc(sentiment.regime)}</span>
        </div>
        <p class="headline">${esc(sentiment.headline)}</p>
        <div class="kpi-grid">
          <div class="kpi"><span>涨停家数</span><strong class="up">${sentiment.limitUpCount}</strong></div>
          <div class="kpi"><span>炸板家数</span><strong>${sentiment.limitBreakCount}</strong></div>
          <div class="kpi"><span>跌停家数</span><strong class="down">${sentiment.limitDownCount}</strong></div>
          <div class="kpi"><span>封板率</span><strong class="up">${sentiment.sealRatePct.toFixed(1)}%</strong></div>
          <div class="kpi"><span>最高连板</span><strong>${sentiment.maxBoardHeight}板</strong></div>
          <div class="kpi"><span>平均晋级</span><strong>${sentiment.avgPromotionRatePct !== null ? `${sentiment.avgPromotionRatePct.toFixed(1)}%` : "--"}</strong></div>
        </div>
        <div class="idx-grid">${indexPills}</div>
      </div>
      <div class="card-foot">
        <span>${esc(meta.brandName)}</span>
        <span>客观数据整理 · 非投资建议</span>
      </div>
    </section>

    <!-- Card 2: Mainline Themes & Ladder -->
    <section class="card" id="card-themes">
      <div>
        <div class="card-top">
          <span>${esc(meta.tradeDate)} · 02 / 03</span>
          <span class="badge ${meta.isDemo ? "demo" : ""}">${meta.isDemo ? "DEMO 示例" : "主线与梯队"}</span>
        </div>
        <h2>最强资金主线 &amp; 连板天梯</h2>
        ${themeBars || '<p class="headline">今日暂无显著聚类主线。</p>'}
        <div class="ladder-box">
          ${ladderHtml || '<p class="headline">今日暂无 2 连板以上梯队。</p>'}
        </div>
      </div>
      <div class="card-foot">
        <span>${esc(meta.brandName)}</span>
        <span>客观数据整理 · 非投资建议</span>
      </div>
    </section>

    <!-- Card 3: Smart Money & Resonance -->
    <section class="card" id="card-smart-money">
      <div>
        <div class="card-top">
          <span>${esc(meta.tradeDate)} · 03 / 03</span>
          <span class="badge ${meta.isDemo ? "demo" : ""}">${meta.isDemo ? "DEMO 示例" : "龙虎榜与共振"}</span>
        </div>
        <h2>机构 × 游资合力 &amp; 热点传导</h2>
        ${smartRows || '<p class="headline">暂无当日龙虎榜净买榜单。</p>'}
        ${
          resChips
            ? `<div class="res-box"><div style="font-size:11px;color:#94a3b8;margin-bottom:4px;">多维信号共振</div>${resChips}</div>`
            : ""
        }
        ${
          chainTopic
            ? `<div class="chain-pill"><strong>传导链：</strong>${esc(chainTopic.propagation_chain)}</div>`
            : ""
        }
      </div>
      <div class="card-foot">
        <span>${esc(meta.brandName)}</span>
        <span>${esc(COMPLIANCE_DISCLAIMER.slice(0, 22))}…</span>
      </div>
    </section>
  </div>
</body>
</html>`;
}
