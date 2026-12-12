export interface ApiEnvelope<T> {
  code: number;
  message: string;
  request_id?: string;
  data: T | null;
}

export interface TradingDayItem {
  date_ms: number;
  date: string; // yyyyMMdd
}

export interface TradingDaysData {
  timestamp: number;
  item: TradingDayItem[];
}

export interface IndexSnapshotItem {
  thscode: string;
  ticker: string;
  name?: string;
  last_price: number;
  price_change: number;
  price_change_ratio_pct: number;
  open_price: number;
  high_price: number;
  low_price: number;
  prev_price: number;
  volume: number;
  turnover: number;
}

export interface IndexSnapshotData {
  timestamp: number;
  total: number;
  item: IndexSnapshotItem[];
}

export interface PageBoardStat {
  board_level: "one" | "two" | "three" | "four" | "five_plus" | string;
  stock_count: number;
  promotion_rate: number | null;
}

export interface ExactBoardStat {
  board_num: number;
  stock_count: number;
}

export interface LimitUpStatisticsData {
  timestamp: number;
  trade_date: string;
  seal_rate: number | null;
  open_stock_count: number;
  limit_up_stock_count: number;
  touched_limit_up_stock_count: number;
  page_boards: PageBoardStat[];
  exact_boards: ExactBoardStat[];
}

export interface PaginationInfo {
  total: number;
  pages: number;
  size: number;
  page: number;
}

export interface LimitUpPoolItem {
  thscode: string;
  ticker: string;
  name: string;
  is_st: boolean;
  is_new: boolean;
  last_price: number;
  price_change_ratio_pct: number;
  limit_up_time: string;
  limit_up_reason: string | null;
  continue_day_text: string;
  continue_day_cnt: number;
  seal_money: number;
  max_seal_money: number;
}

export interface LimitUpPoolData {
  timestamp: number;
  pagination: PaginationInfo;
  item: LimitUpPoolItem[];
}

export interface LimitDownPoolItem {
  thscode: string;
  ticker: string;
  name: string;
  last_price: number;
  price_change_ratio_pct: number;
  first_limit_time: string;
  last_limit_time: string;
  turnover_ratio_pct: number;
}

export interface LimitDownPoolData {
  timestamp: number;
  pagination: PaginationInfo;
  item: LimitDownPoolItem[];
}

export interface LimitBreakPoolItem {
  thscode: string;
  ticker: string;
  name: string;
  last_price: number;
  price_change_ratio_pct: number;
  open_times: number;
  turnover_ratio_pct: number;
  turnover: number;
}

export interface LimitBreakPoolData {
  timestamp: number;
  pagination: PaginationInfo;
  item: LimitBreakPoolItem[];
}

export interface LadderStockItem {
  thscode: string;
  ticker: string;
  name: string;
  board_num: number;
  seal_nextday: boolean | null;
  sign_level: number;
}

export interface LadderDayItem {
  date: string; // yyyyMMdd
  boards: {
    two_board: LadderStockItem[];
    three_board: LadderStockItem[];
    four_board: LadderStockItem[];
    five_board: LadderStockItem[];
    six_board: LadderStockItem[];
    seven_over: LadderStockItem[];
  };
}

export interface LimitUpLadderData {
  timestamp: number;
  window: {
    length: number;
    date_list: string[];
  };
  item: LadderDayItem[];
}

export interface ConceptTag {
  name: string;
}

export interface DragonTigerStockItem {
  thscode: string;
  ticker: string;
  name: string;
  concept_list?: ConceptTag[];
  change: number;
  net_value: number;
  net_rate: number;
  hot_rank?: number | null;
  buy_value: number;
  sell_value: number;
  limit_reason?: string | null;
  range_days: number;
  org_net_value?: number | null;
  org_net_rate?: number | null;
  org_buy_num?: number | null;
  org_sell_num?: number | null;
  amount?: number | null;
  hot_money_net_value?: number | null;
  hot_money_net_rate?: number | null;
  hot_money_item_net_value?: number | null;
  hot_money_item_net_rate?: number | null;
}

export interface HotMoneySeatItem {
  name: string;
  buying: number;
  rows: DragonTigerStockItem[];
}

export interface DragonTigerData {
  timestamp: number;
  board_type: "all" | "org" | "hot_money" | string;
  trade_date: string;
  count: number;
  stock_count: number;
  stock_items: DragonTigerStockItem[];
  hot_money_items: HotMoneySeatItem[];
}

export interface HotListItem {
  thscode: string;
  ticker: string;
  name: string;
  rank: number;
  heat: string;
  rank_change: number | null;
  rank_trend: "up" | "down" | "flat" | "unknown" | string;
}

export interface HotListData {
  timestamp: number;
  item: HotListItem[];
}

export interface TopicHotItem {
  id: string;
  title: string;
  cover: string | null;
  url: string;
  type: string | null;
  propagation_chain: string | null;
  important_flag: number | null;
  pinned_flag: number | null;
  pin_label: string | null;
  source_created_at: string | null;
  source_updated_at: string | null;
}

export interface TopicHotListData {
  items: TopicHotItem[];
  next_cursor: string | null;
  has_more: boolean;
}

export interface QdiiQuotaSummaryItem {
  name: string;
  unlimited: string;
  total_limit: string;
  total: string;
  buy: string;
}

export interface QdiiFundQuotaItem {
  thscode: string;
  fund_name: string;
  quota: string | null;
  year: string | null;
  classify: string[] | null;
}

export interface QdiiQuotaTabGroup {
  name: string;
  sub_tab: Array<{
    name: string;
    fund_list: QdiiFundQuotaItem[];
  }>;
}

export interface RawMarketBundle {
  tradeDate: string; // yyyy-MM-dd
  generatedAt: string; // ISO string
  isDemo: boolean;
  warnings: string[];
  indices: IndexSnapshotItem[];
  limitUpStats: LimitUpStatisticsData | null;
  limitUpPool: LimitUpPoolItem[];
  limitUpTotal: number;
  limitDownPool: LimitDownPoolItem[];
  limitDownTotal: number;
  limitBreakPool: LimitBreakPoolItem[];
  limitBreakTotal: number;
  ladder: LimitUpLadderData | null;
  dragonTigerAll: DragonTigerData | null;
  dragonTigerOrg: DragonTigerData | null;
  dragonTigerHotMoney: DragonTigerData | null;
  hotStocks: HotListItem[];
  skyrocketStocks: HotListItem[];
  hotTopics: TopicHotItem[];
  qdiiSummary: QdiiQuotaSummaryItem[];
  qdiiFunds: QdiiQuotaTabGroup[];
}

export type SentimentRegime = "冰点" | "退潮" | "分歧" | "修复" | "活跃" | "高潮";

export interface SentimentBreakdown {
  sealRateScore: number; // 0-30
  limitRatioScore: number; // 0-30
  heightScore: number; // 0-20
  promotionScore: number; // 0-20
}

export interface SentimentSummary {
  score: number; // 0-100
  regime: SentimentRegime;
  headline: string;
  sealRatePct: number;
  breakRatePct: number;
  limitUpCount: number;
  limitDownCount: number;
  limitBreakCount: number;
  touchedLimitUpCount: number;
  maxBoardHeight: number;
  avgPromotionRatePct: number | null;
  totalSealMoney: number;
  breakdown: SentimentBreakdown;
}

export interface ThemeCluster {
  theme: string;
  limitUpCount: number;
  totalSealMoney: number;
  maxBoard: number;
  dragonTigerMentions: number;
  leaders: Array<{
    thscode: string;
    name: string;
    continueDayText: string;
    continueDayCnt: number;
    limitUpTime: string;
    sealMoney: number;
  }>;
}

export interface LadderTier {
  boardNum: number;
  label: string;
  count: number;
  promotionRatePct: number | null;
  stocks: Array<{
    thscode: string;
    name: string;
    limitUpTime: string;
    reason: string;
    sealMoney: number;
  }>;
}

export interface ResonanceStock {
  thscode: string;
  ticker: string;
  name: string;
  signals: string[];
  signalCount: number;
  changePct: number | null;
  hotRank: number | null;
  skyrocketChange: number | null;
  continueDayText: string | null;
  orgNetValue: number | null;
  dragonTigerNetValue: number | null;
  reason: string | null;
}

export interface QdiiWatchItem {
  category: string;
  categoryLabel: string;
  thscode: string;
  fundName: string;
  quotaLabel: string;
  quotaNumeric: number | null;
  isUnlimited: boolean;
  yearReturnPct: string;
  shareClasses: string[];
}

export interface PulseReport {
  meta: {
    brandName: string;
    tradeDate: string;
    generatedAt: string;
    isDemo: boolean;
    publicUrl?: string;
    warnings: string[];
  };
  indices: Array<{
    thscode: string;
    name: string;
    lastPrice: number;
    change: number;
    changePct: number;
    turnover: number;
  }>;
  sentiment: SentimentSummary;
  themes: ThemeCluster[];
  ladderTiers: LadderTier[];
  recentLadderHeightTrend: Array<{
    date: string;
    maxBoard: number;
    multiBoardCount: number;
  }>;
  limitUpPool: LimitUpPoolItem[];
  limitDownPool: LimitDownPoolItem[];
  limitBreakPool: LimitBreakPoolItem[];
  smartMoney: {
    tradeDate: string;
    totalStockCount: number;
    topOrgBuy: DragonTigerStockItem[];
    topNetBuy: DragonTigerStockItem[];
    topHotMoneySeats: HotMoneySeatItem[];
    dualDriven: DragonTigerStockItem[];
  };
  resonance: ResonanceStock[];
  hotStocks: HotListItem[];
  skyrocketStocks: HotListItem[];
  hotTopics: TopicHotItem[];
  qdii: {
    summary: Array<{
      key: string;
      label: string;
      total: number;
      buyable: number;
      unlimited: number;
      totalLimit: string;
    }>;
    tightestQuota: QdiiWatchItem[];
  };
}
