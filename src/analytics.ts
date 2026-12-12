import type {
  DragonTigerStockItem,
  LadderTier,
  PulseReport,
  QdiiWatchItem,
  RawMarketBundle,
  ResonanceStock,
  SentimentRegime,
  SentimentSummary,
  ThemeCluster,
} from "./types.js";

export interface BuildReportOptions {
  brandName?: string;
  publicUrl?: string;
}

const QDII_CATEGORY_LABELS: Record<string, string> = {
  nazhi100: "纳斯达克100",
  biaopu500: "标普500",
  remen: "热门 QDII",
};

const STOP_THEMES = new Set(["其他", "其他概念", "超跌反弹", "次新股", "无", "ST", "摘帽"]);

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

export function formatYuan(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "--";
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  if (abs >= 1e8) return `${sign}${(abs / 1e8).toFixed(2)}亿`;
  if (abs >= 1e4) return `${sign}${(abs / 1e4).toFixed(0)}万`;
  return `${sign}${abs.toFixed(0)}元`;
}

export function formatPct(value: number | null | undefined, alreadyPercent = true): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "--";
  const pct = alreadyPercent ? value : value * 100;
  const sign = pct > 0 ? "+" : "";
  return `${sign}${pct.toFixed(2)}%`;
}

function classifyRegime(score: number): { regime: SentimentRegime; headline: string } {
  if (score >= 82) {
    return { regime: "高潮", headline: "赚钱效应显著放大，连板高度与封板率共振，需留意次日分歧承接" };
  }
  if (score >= 68) {
    return { regime: "活跃", headline: "主线题材清晰，资金接力意愿较强，市场情绪处于积极区间" };
  }
  if (score >= 54) {
    return { regime: "修复", headline: "跌停压制减轻，局部主线率先走强，情绪呈现温和修复态势" };
  }
  if (score >= 40) {
    return { regime: "分歧", headline: "炸板或板块轮动加剧，资金偏向精选核心标的与结构性机会" };
  }
  if (score >= 25) {
    return { regime: "退潮", headline: "高位接力承压、封板率偏弱，短线情绪处于降温整理阶段" };
  }
  return { regime: "冰点", headline: "涨停家数稀少且亏钱效应明显，市场情绪进入阶段性冰点观察区" };
}

function computeSentiment(raw: RawMarketBundle): SentimentSummary {
  const stats = raw.limitUpStats;
  const limitUpCount = stats?.limit_up_stock_count ?? raw.limitUpTotal ?? raw.limitUpPool.length;
  const limitBreakCount = stats?.open_stock_count ?? raw.limitBreakTotal ?? raw.limitBreakPool.length;
  const touchedLimitUpCount =
    stats?.touched_limit_up_stock_count ?? Math.max(limitUpCount + limitBreakCount, 0);
  const limitDownCount = raw.limitDownTotal || raw.limitDownPool.length;

  const sealRate =
    stats?.seal_rate !== null && stats?.seal_rate !== undefined
      ? stats.seal_rate
      : touchedLimitUpCount > 0
        ? limitUpCount / touchedLimitUpCount
        : 0;
  const sealRatePct = round1(clamp(sealRate, 0, 1) * 100);
  const breakRatePct = touchedLimitUpCount > 0 ? round1(clamp(1 - sealRate, 0, 1) * 100) : 0;

  // Max board height from exact_boards or limitUpPool
  const maxExactBoard = (stats?.exact_boards ?? []).reduce((m, b) => Math.max(m, b.board_num), 0);
  const maxPoolBoard = raw.limitUpPool.reduce((m, s) => Math.max(m, s.continue_day_cnt || 1), 0);
  const maxBoardHeight = Math.max(maxExactBoard, maxPoolBoard, limitUpCount > 0 ? 1 : 0);

  // Average promotion rate across 2..5+ tiers (only non-null)
  const promoRates = (stats?.page_boards ?? [])
    .map((b) => b.promotion_rate)
    .filter((r): r is number => typeof r === "number" && Number.isFinite(r));
  const avgPromotion =
    promoRates.length > 0 ? promoRates.reduce((a, b) => a + b, 0) / promoRates.length : null;
  const avgPromotionRatePct = avgPromotion !== null ? round1(avgPromotion * 100) : null;

  // Transparent 0-100 scoring model
  // 1) Seal rate (0..30): 40% -> 0, 85% -> 30
  const sealRateScore = round1(clamp(((sealRatePct - 40) / 45) * 30, 0, 30));

  // 2) Limit-up vs limit-down breadth (0..30)
  const countComponent = clamp((limitUpCount / 100) * 18, 0, 18);
  const ratioComponent =
    limitUpCount + limitDownCount > 0
      ? clamp((limitUpCount / (limitUpCount + limitDownCount * 2)) * 12, 0, 12)
      : 6;
  const limitRatioScore = round1(clamp(countComponent + ratioComponent, 0, 30));

  // 3) 连板高度 (0..20): 1板 -> 2, 7板+ -> 20
  const heightScore = round1(clamp((maxBoardHeight / 7) * 20, 0, 20));

  // 4) 晋级率 (0..20): 0% -> 0, 50%+ -> 20 (neutral 10 when unavailable)
  const promotionScore =
    avgPromotionRatePct !== null
      ? round1(clamp((avgPromotionRatePct / 50) * 20, 0, 20))
      : 10;

  const score = Math.round(clamp(sealRateScore + limitRatioScore + heightScore + promotionScore, 0, 100));
  const { regime, headline } = classifyRegime(score);
  const totalSealMoney = raw.limitUpPool.reduce((sum, s) => sum + (Number(s.seal_money) || 0), 0);

  return {
    score,
    regime,
    headline,
    sealRatePct,
    breakRatePct,
    limitUpCount,
    limitDownCount,
    limitBreakCount,
    touchedLimitUpCount,
    maxBoardHeight,
    avgPromotionRatePct,
    totalSealMoney,
    breakdown: {
      sealRateScore,
      limitRatioScore,
      heightScore,
      promotionScore,
    },
  };
}

export function splitReasonTags(reason: string | null | undefined): string[] {
  if (!reason) return [];
  return reason
    .split(/[+＋、,，/｜|;；\s]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2 && s.length <= 16 && !STOP_THEMES.has(s));
}

function buildThemes(raw: RawMarketBundle): ThemeCluster[] {
  const dragonConceptMentions = new Map<string, number>();
  for (const item of raw.dragonTigerAll?.stock_items ?? []) {
    const seen = new Set<string>();
    for (const c of item.concept_list ?? []) {
      if (c.name && !seen.has(c.name)) {
        seen.add(c.name);
        dragonConceptMentions.set(c.name, (dragonConceptMentions.get(c.name) ?? 0) + 1);
      }
    }
    for (const tag of splitReasonTags(item.limit_reason)) {
      if (!seen.has(tag)) {
        seen.add(tag);
        dragonConceptMentions.set(tag, (dragonConceptMentions.get(tag) ?? 0) + 1);
      }
    }
  }

  const map = new Map<string, ThemeCluster>();
  for (const stock of raw.limitUpPool) {
    const tags = splitReasonTags(stock.limit_up_reason);
    const uniqueTags = Array.from(new Set(tags));
    for (const theme of uniqueTags) {
      let cluster = map.get(theme);
      if (!cluster) {
        cluster = {
          theme,
          limitUpCount: 0,
          totalSealMoney: 0,
          maxBoard: 0,
          dragonTigerMentions: dragonConceptMentions.get(theme) ?? 0,
          leaders: [],
        };
        map.set(theme, cluster);
      }
      cluster.limitUpCount += 1;
      cluster.totalSealMoney += Number(stock.seal_money) || 0;
      cluster.maxBoard = Math.max(cluster.maxBoard, stock.continue_day_cnt || 1);
      cluster.leaders.push({
        thscode: stock.thscode,
        name: stock.name,
        continueDayText: stock.continue_day_text || `${stock.continue_day_cnt || 1}板`,
        continueDayCnt: stock.continue_day_cnt || 1,
        limitUpTime: stock.limit_up_time || "--:--",
        sealMoney: Number(stock.seal_money) || 0,
      });
    }
  }

  const clusters = Array.from(map.values()).map((c) => {
    c.leaders.sort((a, b) => b.continueDayCnt - a.continueDayCnt || b.sealMoney - a.sealMoney);
    c.leaders = c.leaders.slice(0, 5);
    return c;
  });

  clusters.sort(
    (a, b) =>
      b.limitUpCount - a.limitUpCount ||
      b.maxBoard - a.maxBoard ||
      b.totalSealMoney - a.totalSealMoney,
  );

  return clusters.slice(0, 12);
}

function buildLadderTiers(raw: RawMarketBundle): LadderTier[] {
  const promoByLevel = new Map<string, number | null>();
  for (const pb of raw.limitUpStats?.page_boards ?? []) {
    promoByLevel.set(pb.board_level, pb.promotion_rate);
  }

  const exactCountByBoard = new Map<number, number>();
  for (const eb of raw.limitUpStats?.exact_boards ?? []) {
    exactCountByBoard.set(eb.board_num, eb.stock_count);
  }

  const grouped = new Map<number, LadderTier["stocks"]>();
  for (const s of raw.limitUpPool) {
    const board = Math.max(1, s.continue_day_cnt || 1);
    const list = grouped.get(board) ?? [];
    list.push({
      thscode: s.thscode,
      name: s.name,
      limitUpTime: s.limit_up_time || "--:--",
      reason: s.limit_up_reason || "未标注",
      sealMoney: Number(s.seal_money) || 0,
    });
    grouped.set(board, list);
  }

  const allBoards = new Set<number>([...grouped.keys(), ...exactCountByBoard.keys()]);
  const tiers: LadderTier[] = [];
  for (const boardNum of Array.from(allBoards).sort((a, b) => b - a)) {
    const stocks = (grouped.get(boardNum) ?? []).sort((a, b) => b.sealMoney - a.sealMoney);
    const pageLevel =
      boardNum === 1
        ? "one"
        : boardNum === 2
          ? "two"
          : boardNum === 3
            ? "three"
            : boardNum === 4
              ? "four"
              : "five_plus";
    const promo = promoByLevel.get(pageLevel);
    const count =
      boardNum === 1
        ? raw.limitUpStats?.page_boards.find((b) => b.board_level === "one")?.stock_count ?? stocks.length
        : exactCountByBoard.get(boardNum) ?? stocks.length;

    tiers.push({
      boardNum,
      label: boardNum === 1 ? "首板" : `${boardNum}连板`,
      count,
      promotionRatePct: promo !== null && promo !== undefined ? round1(promo * 100) : null,
      stocks: stocks.slice(0, boardNum === 1 ? 10 : 12),
    });
  }

  return tiers;
}

function buildLadderTrend(raw: RawMarketBundle): PulseReport["recentLadderHeightTrend"] {
  const days = raw.ladder?.item ?? [];
  return days
    .slice(0, 15)
    .map((d) => {
      const b = d.boards;
      const all = [
        ...(b.two_board ?? []),
        ...(b.three_board ?? []),
        ...(b.four_board ?? []),
        ...(b.five_board ?? []),
        ...(b.six_board ?? []),
        ...(b.seven_over ?? []),
      ];
      const maxBoard = all.reduce((m, x) => Math.max(m, x.board_num || 0), 0);
      const formatted =
        d.date.length === 8 ? `${d.date.slice(4, 6)}-${d.date.slice(6, 8)}` : d.date;
      return {
        date: formatted,
        maxBoard,
        multiBoardCount: all.length,
      };
    })
    .reverse();
}

function dedupeDragonTiger(items: DragonTigerStockItem[]): DragonTigerStockItem[] {
  const map = new Map<string, DragonTigerStockItem>();
  for (const item of items) {
    const existing = map.get(item.thscode);
    if (!existing || item.range_days < existing.range_days || Math.abs(item.net_value) > Math.abs(existing.net_value)) {
      map.set(item.thscode, item);
    }
  }
  return Array.from(map.values());
}

function buildSmartMoney(raw: RawMarketBundle): PulseReport["smartMoney"] {
  const allStocks = dedupeDragonTiger(raw.dragonTigerAll?.stock_items ?? []);
  const orgSource = dedupeDragonTiger(
    (raw.dragonTigerOrg?.stock_items?.length ? raw.dragonTigerOrg.stock_items : allStocks),
  );

  const topOrgBuy = [...orgSource]
    .filter((s) => (s.org_net_value ?? 0) > 0)
    .sort((a, b) => (b.org_net_value ?? 0) - (a.org_net_value ?? 0))
    .slice(0, 10);

  const topNetBuy = [...allStocks]
    .sort((a, b) => (b.net_value ?? 0) - (a.net_value ?? 0))
    .slice(0, 10);

  const dualDriven = [...allStocks]
    .filter((s) => (s.org_net_value ?? 0) > 0 && (s.hot_money_net_value ?? 0) > 0)
    .sort(
      (a, b) =>
        (b.org_net_value ?? 0) + (b.hot_money_net_value ?? 0) -
        ((a.org_net_value ?? 0) + (a.hot_money_net_value ?? 0)),
    )
    .slice(0, 8);

  const topHotMoneySeats = [...(raw.dragonTigerHotMoney?.hot_money_items ?? [])]
    .sort((a, b) => (b.buying ?? 0) - (a.buying ?? 0))
    .slice(0, 8);

  return {
    tradeDate: raw.dragonTigerAll?.trade_date || raw.dragonTigerOrg?.trade_date || raw.tradeDate,
    totalStockCount: raw.dragonTigerAll?.stock_count ?? allStocks.length,
    topOrgBuy,
    topNetBuy,
    topHotMoneySeats,
    dualDriven,
  };
}

function buildResonance(raw: RawMarketBundle): ResonanceStock[] {
  const map = new Map<string, ResonanceStock>();

  const ensure = (thscode: string, ticker: string, name: string): ResonanceStock => {
    let entry = map.get(thscode);
    if (!entry) {
      entry = {
        thscode,
        ticker,
        name,
        signals: [],
        signalCount: 0,
        changePct: null,
        hotRank: null,
        skyrocketChange: null,
        continueDayText: null,
        orgNetValue: null,
        dragonTigerNetValue: null,
        reason: null,
      };
      map.set(thscode, entry);
    }
    return entry;
  };

  for (const s of raw.limitUpPool) {
    const r = ensure(s.thscode, s.ticker, s.name);
    r.signals.push(s.continue_day_cnt >= 2 ? `连板(${s.continue_day_text})` : "涨停");
    r.changePct = s.price_change_ratio_pct;
    r.continueDayText = s.continue_day_text;
    r.reason = s.limit_up_reason;
  }

  for (const s of dedupeDragonTiger(raw.dragonTigerAll?.stock_items ?? [])) {
    const r = ensure(s.thscode, s.ticker, s.name);
    if ((s.org_net_value ?? 0) > 0) {
      r.signals.push("机构净买");
    } else {
      r.signals.push("龙虎榜");
    }
    if ((s.hot_money_net_value ?? 0) > 0) {
      r.signals.push("游资净买");
    }
    r.orgNetValue = s.org_net_value ?? null;
    r.dragonTigerNetValue = s.net_value ?? null;
    if (r.changePct === null && Number.isFinite(s.change)) {
      r.changePct = round1(s.change * 100);
    }
    if (!r.reason && s.limit_reason) {
      r.reason = s.limit_reason;
    }
  }

  for (const s of raw.hotStocks.slice(0, 20)) {
    const r = ensure(s.thscode, s.ticker, s.name);
    r.signals.push(`热股#${s.rank}`);
    r.hotRank = s.rank;
  }

  for (const s of raw.skyrocketStocks.slice(0, 20)) {
    const r = ensure(s.thscode, s.ticker, s.name);
    r.signals.push("人气飙升");
    r.skyrocketChange = s.rank_change;
  }

  return Array.from(map.values())
    .map((r) => ({ ...r, signalCount: r.signals.length }))
    .filter((r) => r.signalCount >= 2)
    .sort(
      (a, b) =>
        b.signalCount - a.signalCount ||
        (b.dragonTigerNetValue ?? 0) - (a.dragonTigerNetValue ?? 0) ||
        (a.hotRank ?? 999) - (b.hotRank ?? 999),
    )
    .slice(0, 12);
}

function buildQdii(raw: RawMarketBundle): PulseReport["qdii"] {
  const summary = raw.qdiiSummary.map((s) => ({
    key: s.name,
    label: QDII_CATEGORY_LABELS[s.name] ?? s.name,
    total: Number(s.total) || 0,
    buyable: Number(s.buy) || 0,
    unlimited: Number(s.unlimited) || 0,
    totalLimit: s.total_limit,
  }));

  const seen = new Set<string>();
  const funds: QdiiWatchItem[] = [];
  for (const group of raw.qdiiFunds) {
    const categoryLabel = QDII_CATEGORY_LABELS[group.name] ?? group.name;
    for (const sub of group.sub_tab ?? []) {
      for (const f of sub.fund_list ?? []) {
        if (seen.has(f.thscode)) continue;
        seen.add(f.thscode);
        const isUnlimited = f.quota === null || f.quota === "";
        const num = isUnlimited ? null : Number(f.quota);
        funds.push({
          category: group.name,
          categoryLabel,
          thscode: f.thscode,
          fundName: f.fund_name,
          quotaLabel: isUnlimited ? "无限额" : `${f.quota}元/日`,
          quotaNumeric: Number.isFinite(num) ? num : null,
          isUnlimited,
          yearReturnPct: f.year ? `${f.year}%` : "--",
          shareClasses: f.classify ?? [],
        });
      }
    }
  }

  // Tightest finite quota first (prime arbitrage watch), unlimited at the bottom
  funds.sort((a, b) => {
    if (a.isUnlimited !== b.isUnlimited) return a.isUnlimited ? 1 : -1;
    if (a.quotaNumeric !== null && b.quotaNumeric !== null) {
      return a.quotaNumeric - b.quotaNumeric;
    }
    return a.fundName.localeCompare(b.fundName, "zh-CN");
  });

  return {
    summary,
    tightestQuota: funds.slice(0, 20),
  };
}

export function buildPulseReport(raw: RawMarketBundle, options?: BuildReportOptions): PulseReport {
  return {
    meta: {
      brandName: options?.brandName || "A股盘后脉搏 · AShare Pulse",
      tradeDate: raw.tradeDate,
      generatedAt: raw.generatedAt,
      isDemo: raw.isDemo,
      publicUrl: options?.publicUrl,
      warnings: raw.warnings,
    },
    indices: raw.indices.map((i) => ({
      thscode: i.thscode,
      name: i.name || i.thscode,
      lastPrice: i.last_price,
      change: i.price_change,
      changePct: i.price_change_ratio_pct,
      turnover: i.turnover,
    })),
    sentiment: computeSentiment(raw),
    themes: buildThemes(raw),
    ladderTiers: buildLadderTiers(raw),
    recentLadderHeightTrend: buildLadderTrend(raw),
    limitUpPool: raw.limitUpPool,
    limitDownPool: raw.limitDownPool,
    limitBreakPool: raw.limitBreakPool,
    smartMoney: buildSmartMoney(raw),
    resonance: buildResonance(raw),
    hotStocks: raw.hotStocks,
    skyrocketStocks: raw.skyrocketStocks,
    hotTopics: raw.hotTopics,
    qdii: buildQdii(raw),
  };
}
