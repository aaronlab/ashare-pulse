import { formatPct, formatYuan } from "../analytics.js";
import type { PulseReport } from "../types.js";

export const COMPLIANCE_DISCLAIMER =
  "免责声明：本文/本看板仅基于公开接口数据进行客观整理、统计与可视化展示，不构成任何证券投资建议、买卖指导或收益承诺。市场有风险，决策须谨慎。";

export function renderDeepDigestMarkdown(report: PulseReport): string {
  const { meta, sentiment, indices, themes, ladderTiers, smartMoney, resonance, hotTopics, qdii } =
    report;
  const demoTag = meta.isDemo ? "【示例数据 DEMO】" : "";
  const lines: string[] = [];

  lines.push(`# ${demoTag}${meta.brandName}｜${meta.tradeDate} 盘后复盘`);
  lines.push("");
  lines.push(
    `> **情绪温度**：**${sentiment.score} / 100（${sentiment.regime}）** — ${sentiment.headline}`,
  );
  if (meta.publicUrl) {
    lines.push(`> **交互式完整看板**：${meta.publicUrl}`);
  }
  lines.push("");

  // 1. Core indices
  lines.push("## 一、大盘核心指数");
  lines.push("");
  lines.push("| 指数 | 最新点位 | 涨跌幅 | 成交额 |");
  lines.push("| --- | ---: | ---: | ---: |");
  for (const idx of indices) {
    lines.push(
      `| ${idx.name} | ${idx.lastPrice.toFixed(2)} | ${formatPct(idx.changePct, true)} | ${formatYuan(idx.turnover)} |`,
    );
  }
  lines.push("");

  // 2. Sentiment metrics
  lines.push("## 二、短线情绪温度计");
  lines.push("");
  lines.push(
    `- **综合情绪分**：**${sentiment.score} 分**（区间：**${sentiment.regime}**）`,
  );
  lines.push(
    `- **涨跌停结构**：涨停 **${sentiment.limitUpCount}** 家 / 炸板 **${sentiment.limitBreakCount}** 家 / 跌停 **${sentiment.limitDownCount}** 家`,
  );
  lines.push(
    `- **封板质量**：封板率 **${sentiment.sealRatePct.toFixed(1)}%**（炸板率 ${sentiment.breakRatePct.toFixed(1)}%），涨停池合计封单 **${formatYuan(sentiment.totalSealMoney)}**`,
  );
  lines.push(
    `- **高度与晋级**：最高连板 **${sentiment.maxBoardHeight} 连板**，多板平均晋级率 **${sentiment.avgPromotionRatePct !== null ? `${sentiment.avgPromotionRatePct.toFixed(1)}%` : "--"}**`,
  );
  lines.push(
    `- **分项拆解**：封板率 ${sentiment.breakdown.sealRateScore}/30 · 广度 ${sentiment.breakdown.limitRatioScore}/30 · 高度 ${sentiment.breakdown.heightScore}/20 · 晋级 ${sentiment.breakdown.promotionScore}/20`,
  );
  lines.push("");

  // 3. Mainline themes
  lines.push("## 三、今日最强主线题材（涨停归因聚类）");
  lines.push("");
  if (themes.length === 0) {
    lines.push("暂无可聚类的涨停主线数据。");
  } else {
    lines.push("| 排名 | 主线题材 | 涨停家数 | 最高板 | 封单合计 | 代表龙头 |");
    lines.push("| :---: | --- | ---: | :---: | ---: | --- |");
    themes.slice(0, 8).forEach((t, i) => {
      const leaders = t.leaders
        .slice(0, 3)
        .map((l) => `${l.name}(${l.continueDayText})`)
        .join("、");
      lines.push(
        `| ${i + 1} | **${t.theme}** | ${t.limitUpCount} | ${t.maxBoard}板 | ${formatYuan(t.totalSealMoney)} | ${leaders} |`,
      );
    });
  }
  lines.push("");

  // 4. Ladder
  lines.push("## 四、连板梯队一览");
  lines.push("");
  const multiTiers = ladderTiers.filter((t) => t.boardNum >= 2);
  if (multiTiers.length === 0) {
    lines.push("今日无 2 连板及以上梯队。");
  } else {
    for (const tier of multiTiers) {
      const promo =
        tier.promotionRatePct !== null ? ` · 晋级率 ${tier.promotionRatePct.toFixed(1)}%` : "";
      const names = tier.stocks
        .slice(0, 6)
        .map((s) => `${s.name}（${s.reason.split("+")[0] || s.reason}）`)
        .join("、");
      lines.push(`- **${tier.label}（${tier.count}家${promo}）**：${names || "见全池"}`);
    }
  }
  lines.push("");

  // 5. Smart Money
  lines.push(`## 五、龙虎榜机构与游资动向（${smartMoney.tradeDate}）`);
  lines.push("");
  if (smartMoney.dualDriven.length > 0) {
    lines.push("### 机构 + 游资合力净买");
    for (const s of smartMoney.dualDriven.slice(0, 5)) {
      lines.push(
        `- **${s.name}（${s.thscode}）**：龙虎榜净买 ${formatYuan(s.net_value)}（机构 ${formatYuan(s.org_net_value)} / 游资 ${formatYuan(s.hot_money_net_value)}），涨跌幅 ${formatPct(s.change, false)}`,
      );
    }
    lines.push("");
  }
  if (smartMoney.topHotMoneySeats.length > 0) {
    lines.push("### 活跃游资席位");
    for (const seat of smartMoney.topHotMoneySeats.slice(0, 5)) {
      const picks = seat.rows
        .slice(0, 3)
        .map((r) => `${r.name}(${formatYuan(r.hot_money_item_net_value ?? r.net_value)})`)
        .join("、");
      lines.push(`- **${seat.name}**（净买合计 ${formatYuan(seat.buying)}）：${picks}`);
    }
    lines.push("");
  }

  // 6. Resonance
  if (resonance.length > 0) {
    lines.push("## 六、多维信号共振标的（涨停 × 龙虎榜 × 热榜）");
    lines.push("");
    for (const r of resonance.slice(0, 8)) {
      lines.push(
        `- **${r.name}（${r.ticker}）** [${r.signals.join(" · ")}]${r.reason ? ` — ${r.reason}` : ""}`,
      );
    }
    lines.push("");
  }

  // 7. Hot topics with propagation chain
  if (hotTopics.length > 0) {
    lines.push("## 七、热门专题与产业链传导");
    lines.push("");
    for (const topic of hotTopics.slice(0, 5)) {
      const chain = topic.propagation_chain ? `\n  - 传导链：\`${topic.propagation_chain}\`` : "";
      lines.push(`- **${topic.title}**${chain}`);
    }
    lines.push("");
  }

  // 8. QDII watch
  if (qdii.tightestQuota.length > 0) {
    lines.push("## 八、QDII 限购额度观察（套利雷达）");
    lines.push("");
    lines.push("| 分类 | 基金代码 | 基金名称 | 单日限额 | 近一年收益 |");
    lines.push("| --- | --- | --- | ---: | ---: |");
    for (const f of qdii.tightestQuota.slice(0, 8)) {
      lines.push(
        `| ${f.categoryLabel} | ${f.thscode} | ${f.fundName} | **${f.quotaLabel}** | ${f.yearReturnPct} |`,
      );
    }
    lines.push("");
  }

  lines.push("---");
  lines.push(`*数据日期：${meta.tradeDate} · 生成时间：${meta.generatedAt}*`);
  lines.push("");
  lines.push(`*${COMPLIANCE_DISCLAIMER}*`);

  return lines.join("\n");
}

export function renderSocialPostMarkdown(report: PulseReport): string {
  const { meta, sentiment, indices, themes, ladderTiers, smartMoney, hotTopics } = report;
  const sh = indices.find((i) => i.thscode === "000001.SH");
  const cyb = indices.find((i) => i.thscode === "399006.SZ");
  const topThemes = themes.slice(0, 4);
  const topTier = ladderTiers.find((t) => t.boardNum >= 2);
  const demoPrefix = meta.isDemo ? "[示例数据] " : "";

  const lines: string[] = [];
  lines.push(
    `${demoPrefix}${meta.tradeDate} A股盘后3分钟速览｜情绪${sentiment.score}分(${sentiment.regime})，最高${sentiment.maxBoardHeight}连板`,
  );
  lines.push("");
  lines.push(`📊 【今日大盘与情绪】`);
  if (sh || cyb) {
    const parts: string[] = [];
    if (sh) parts.push(`上证 ${sh.lastPrice.toFixed(2)} (${formatPct(sh.changePct, true)})`);
    if (cyb) parts.push(`创业板 ${cyb.lastPrice.toFixed(2)} (${formatPct(cyb.changePct, true)})`);
    lines.push(`• 指数：${parts.join(" ｜ ")}`);
  }
  lines.push(
    `• 涨跌停：涨停 ${sentiment.limitUpCount} 家 / 炸板 ${sentiment.limitBreakCount} 家 / 跌停 ${sentiment.limitDownCount} 家`,
  );
  lines.push(
    `• 封板率：${sentiment.sealRatePct.toFixed(1)}%｜情绪评分 ${sentiment.score}/100（${sentiment.regime}）`,
  );
  lines.push(`• 一句话总结：${sentiment.headline}`);
  lines.push("");

  if (topThemes.length > 0) {
    lines.push(`🔥 【今日资金主线 TOP${topThemes.length}】`);
    topThemes.forEach((t, i) => {
      const lead = t.leaders[0] ? `${t.leaders[0].name}(${t.leaders[0].continueDayText})` : "";
      lines.push(
        `${i + 1}. ${t.theme}：${t.limitUpCount}家涨停，最高${t.maxBoard}板${lead ? `，前排 ${lead}` : ""}`,
      );
    });
    lines.push("");
  }

  if (topTier) {
    lines.push(`🪜 【连板高度】`);
    lines.push(
      `• 最高连板：${topTier.label}（${topTier.stocks.map((s) => s.name).join("、")}）`,
    );
    lines.push("");
  }

  if (smartMoney.dualDriven.length > 0) {
    lines.push(`💰 【机构 × 游资合力方向】`);
    for (const s of smartMoney.dualDriven.slice(0, 3)) {
      lines.push(
        `• ${s.name}：龙虎榜净买 ${formatYuan(s.net_value)}（机构 ${formatYuan(s.org_net_value)}）`,
      );
    }
    lines.push("");
  }

  const firstChain = hotTopics.find((t) => t.propagation_chain);
  if (firstChain) {
    lines.push(`🔗 【今日热点传导链】`);
    lines.push(`• ${firstChain.title}`);
    lines.push(`• 逻辑链：${firstChain.propagation_chain}`);
    lines.push("");
  }

  if (meta.publicUrl) {
    lines.push(`🌐 完整交互看板：${meta.publicUrl}`);
    lines.push("");
  }

  lines.push(`⚠️ ${COMPLIANCE_DISCLAIMER}`);
  lines.push("");
  lines.push(
    `#A股复盘 #今日复盘 #连板天梯 #龙虎榜 #概念主线 ${topThemes.slice(0, 2).map((t) => `#${t.theme}`).join(" ")}`,
  );

  return lines.join("\n");
}
