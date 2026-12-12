import type {
  ApiEnvelope,
  DragonTigerData,
  HotListData,
  IndexSnapshotData,
  LimitBreakPoolData,
  LimitDownPoolData,
  LimitUpLadderData,
  LimitUpPoolData,
  LimitUpStatisticsData,
  QdiiQuotaSummaryItem,
  QdiiQuotaTabGroup,
  RawMarketBundle,
  TopicHotListData,
  TradingDaysData,
} from "./types.js";

export const DEFAULT_BASE_URL = "https://fuyao.aicubes.cn";

export const CORE_INDICES: Array<{ thscode: string; name: string }> = [
  { thscode: "000001.SH", name: "上证指数" },
  { thscode: "399001.SZ", name: "深证成指" },
  { thscode: "399006.SZ", name: "创业板指" },
  { thscode: "000688.SH", name: "科创50" },
  { thscode: "000300.SH", name: "沪深300" },
  { thscode: "899050.BJ", name: "北证50" },
];

export const DEFAULT_QDII_TABS = ["nazhi100", "biaopu500", "remen"];

export class FuyaoApiError extends Error {
  readonly code?: number;
  readonly httpStatus?: number;
  readonly endpoint: string;

  constructor(message: string, opts: { endpoint: string; code?: number; httpStatus?: number }) {
    super(message);
    this.name = "FuyaoApiError";
    this.endpoint = opts.endpoint;
    this.code = opts.code;
    this.httpStatus = opts.httpStatus;
  }
}

export interface FuyaoClientOptions {
  apiKey: string;
  baseUrl?: string;
  timeoutMs?: number;
  maxRetries?: number;
  retryBaseDelayMs?: number;
  fetchImpl?: typeof fetch;
}

/**
 * Converts a YYYY-MM-DD date string to Asia/Shanghai 00:00:00 Unix milliseconds.
 */
export function shanghaiDateToMs(dateStr: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw new Error(`Invalid date format "${dateStr}", expected YYYY-MM-DD`);
  }
  return Date.parse(`${dateStr}T00:00:00+08:00`);
}

/**
 * Formats YYYYMMDD to YYYY-MM-DD.
 */
export function formatCompactDate(compact: string): string {
  if (/^\d{8}$/.test(compact)) {
    return `${compact.slice(0, 4)}-${compact.slice(4, 6)}-${compact.slice(6, 8)}`;
  }
  return compact;
}

/**
 * Returns today's date in Asia/Shanghai as YYYY-MM-DD.
 */
export function todayShanghai(now: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(now);
}

export class FuyaoClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly retryBaseDelayMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: FuyaoClientOptions) {
    if (!options.apiKey || !options.apiKey.trim()) {
      throw new Error("HITHINK_FINANCE_API_KEY is required for live FuyaoClient");
    }
    this.apiKey = options.apiKey.trim();
    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
    this.timeoutMs = options.timeoutMs ?? 15_000;
    this.maxRetries = options.maxRetries ?? 2;
    this.retryBaseDelayMs = options.retryBaseDelayMs ?? 450;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
  }

  private redactSecret(text: string): string {
    if (!this.apiKey) return text;
    return text.split(this.apiKey).join("[REDACTED]");
  }

  async get<T>(
    path: string,
    params?: Record<string, string | number | boolean | undefined>,
  ): Promise<T> {
    const url = new URL(`${this.baseUrl}${path}`);
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== "") {
          url.searchParams.set(k, String(v));
        }
      }
    }

    let lastError: unknown;
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);
      try {
        const res = await this.fetchImpl(url.toString(), {
          method: "GET",
          headers: {
            "X-api-key": this.apiKey,
            Accept: "application/json",
            "User-Agent": "ashare-pulse/1.0.0",
          },
          signal: controller.signal,
        });

        clearTimeout(timer);

        if (res.status === 429 || res.status >= 500) {
          lastError = new FuyaoApiError(
            `Upstream HTTP ${res.status} on ${path}`,
            { endpoint: path, httpStatus: res.status },
          );
          if (attempt < this.maxRetries) {
            const delay = this.retryBaseDelayMs * Math.pow(2, attempt);
            await new Promise((r) => setTimeout(r, delay));
            continue;
          }
          throw lastError;
        }

        if (!res.ok) {
          throw new FuyaoApiError(
            `HTTP ${res.status} on ${path} (check API key or endpoint permission)`,
            { endpoint: path, httpStatus: res.status },
          );
        }

        const envelope = (await res.json()) as ApiEnvelope<T>;
        if (!envelope || typeof envelope.code !== "number") {
          throw new FuyaoApiError(`Malformed response envelope from ${path}`, {
            endpoint: path,
            httpStatus: res.status,
          });
        }

        // Business success requires both HTTP 200 and code === 0
        if (envelope.code !== 0) {
          throw new FuyaoApiError(
            this.redactSecret(
              `API business error code=${envelope.code} on ${path}: ${envelope.message || "unknown error"}`,
            ),
            { endpoint: path, code: envelope.code, httpStatus: res.status },
          );
        }

        return envelope.data as T;
      } catch (err) {
        clearTimeout(timer);
        if (err instanceof FuyaoApiError) {
          // Do not retry auth/validation business errors
          if (err.code !== undefined || (err.httpStatus !== undefined && err.httpStatus < 500 && err.httpStatus !== 429)) {
            throw err;
          }
          lastError = err;
        } else {
          const msg = err instanceof Error ? this.redactSecret(err.message) : String(err);
          lastError = new FuyaoApiError(`Network error on ${path}: ${msg}`, { endpoint: path });
        }
        if (attempt < this.maxRetries) {
          const delay = this.retryBaseDelayMs * Math.pow(2, attempt);
          await new Promise((r) => setTimeout(r, delay));
          continue;
        }
        throw lastError;
      }
    }

    throw lastError instanceof Error ? lastError : new Error(`Request failed on ${path}`);
  }

  async getTradingDays(): Promise<TradingDaysData> {
    return this.get<TradingDaysData>("/api/a-share/calendar/trading-days");
  }

  async resolveLatestTradeDate(requestedDate?: string): Promise<{ tradeDate: string; dateMs: number }> {
    if (requestedDate) {
      return { tradeDate: requestedDate, dateMs: shanghaiDateToMs(requestedDate) };
    }
    try {
      const cal = await this.getTradingDays();
      const items = cal?.item ?? [];
      const latest = items[items.length - 1];
      if (latest) {
        return {
          tradeDate: formatCompactDate(latest.date),
          dateMs: latest.date_ms,
        };
      }
    } catch {
      // Fall back to Asia/Shanghai natural date if calendar endpoint is unavailable
    }
    const fallback = todayShanghai();
    return { tradeDate: fallback, dateMs: shanghaiDateToMs(fallback) };
  }

  async getIndexSnapshots(thscodes: string[]): Promise<IndexSnapshotData> {
    return this.get<IndexSnapshotData>("/api/a-share-index/prices/snapshot", {
      thscodes: thscodes.join(","),
    });
  }

  async getLimitUpStatistics(date?: string): Promise<LimitUpStatisticsData> {
    return this.get<LimitUpStatisticsData>("/api/a-share/special-data/limit-up-statistics", {
      date,
    });
  }

  async getLimitUpPool(dateMs?: number, size = 200): Promise<LimitUpPoolData> {
    return this.get<LimitUpPoolData>("/api/a-share/special-data/limit-up-pool", {
      date_ms: dateMs,
      page: 1,
      size,
      sort_field: "continue_day_cnt",
      sort_dir: "desc",
    });
  }

  async getLimitDownPool(dateMs?: number, size = 100): Promise<LimitDownPoolData> {
    return this.get<LimitDownPoolData>("/api/a-share/special-data/limit-down-pool", {
      date_ms: dateMs,
      page: 1,
      size,
      sort_field: "last_limit_time",
      sort_dir: "desc",
    });
  }

  async getLimitBreakPool(dateMs?: number, size = 100): Promise<LimitBreakPoolData> {
    return this.get<LimitBreakPoolData>("/api/a-share/special-data/limit-break-pool", {
      date_ms: dateMs,
      page: 1,
      size,
      sort_field: "open_times",
      sort_dir: "desc",
    });
  }

  async getLimitUpLadder(): Promise<LimitUpLadderData> {
    return this.get<LimitUpLadderData>("/api/a-share/special-data/limit-up-ladder");
  }

  async getDragonTigerList(
    boardType: "all" | "org" | "hot_money",
    date?: string,
  ): Promise<DragonTigerData> {
    return this.get<DragonTigerData>("/api/a-share/special-data/dragon-tiger-list", {
      board_type: boardType,
      date,
    });
  }

  async getHotStockList(period: "day" | "hour" = "day", limit = 30): Promise<HotListData> {
    return this.get<HotListData>("/api/a-share/special-data/hot-stock-list", { period, limit });
  }

  async getSkyrocketList(period: "day" | "hour" = "day", limit = 30): Promise<HotListData> {
    return this.get<HotListData>("/api/a-share/special-data/skyrocket-list", { period, limit });
  }

  async getHotTopics(limit = 8): Promise<TopicHotListData> {
    return this.get<TopicHotListData>("/api/news/topic/hot-list", { limit });
  }

  async getQdiiSummary(tabs: string[] = DEFAULT_QDII_TABS): Promise<QdiiQuotaSummaryItem[]> {
    return this.get<QdiiQuotaSummaryItem[]>("/api/fund/quota/summary", {
      tab: JSON.stringify(tabs),
    });
  }

  async getQdiiList(tabs: string[] = DEFAULT_QDII_TABS, buy = true): Promise<QdiiQuotaTabGroup[]> {
    return this.get<QdiiQuotaTabGroup[]>("/api/fund/quota/list", {
      tab: JSON.stringify(tabs),
      buy,
    });
  }

  /**
   * Fetches all market modules in throttled batches so rate limits are respected
   * and partial upstream failures degrade gracefully without aborting the digest.
   */
  async fetchMarketBundle(options?: { date?: string; includeQdii?: boolean }): Promise<RawMarketBundle> {
    const warnings: string[] = [];
    const { tradeDate, dateMs } = await this.resolveLatestTradeDate(options?.date);

    const safeCall = async <T>(label: string, fn: () => Promise<T>): Promise<T | null> => {
      try {
        return await fn();
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        warnings.push(`${label}: ${msg}`);
        return null;
      }
    };

    // Batch 1: Core indices + limit-up/down/break pools + statistics
    const [indexData, statsData, limitUpData, limitDownData, limitBreakData] = await Promise.all([
      safeCall("指数快照", () => this.getIndexSnapshots(CORE_INDICES.map((i) => i.thscode))),
      safeCall("涨停强度统计", () => this.getLimitUpStatistics(tradeDate)),
      safeCall("涨停股票池", () => this.getLimitUpPool(dateMs, 200)),
      safeCall("跌停股票池", () => this.getLimitDownPool(dateMs, 100)),
      safeCall("炸板股票池", () => this.getLimitBreakPool(dateMs, 100)),
    ]);

    // Batch 2: Ladder + Dragon-Tiger (all / org / hot_money)
    const [ladderData, lhbAll, lhbOrg, lhbHotMoney] = await Promise.all([
      safeCall("连板天梯", () => this.getLimitUpLadder()),
      safeCall("龙虎榜全榜", () => this.getDragonTigerList("all", tradeDate)),
      safeCall("龙虎榜机构榜", () => this.getDragonTigerList("org", tradeDate)),
      safeCall("龙虎榜游资榜", () => this.getDragonTigerList("hot_money", tradeDate)),
    ]);

    // Batch 3: Hot lists + Topics + optional QDII radar
    const includeQdii = options?.includeQdii ?? true;
    const [hotData, skyrocketData, topicData, qdiiSummary, qdiiFunds] = await Promise.all([
      safeCall("同花顺热股榜", () => this.getHotStockList("day", 30)),
      safeCall("同花顺飙升榜", () => this.getSkyrocketList("day", 30)),
      safeCall("热门深度专题", () => this.getHotTopics(8)),
      includeQdii ? safeCall("QDII额度汇总", () => this.getQdiiSummary(DEFAULT_QDII_TABS)) : Promise.resolve(null),
      includeQdii ? safeCall("QDII额度列表", () => this.getQdiiList(DEFAULT_QDII_TABS, true)) : Promise.resolve(null),
    ]);

    const nameMap = new Map(CORE_INDICES.map((c) => [c.thscode, c.name]));
    const indices = (indexData?.item ?? []).map((item) => ({
      ...item,
      name: item.name || nameMap.get(item.thscode) || item.thscode,
    }));

    const resolvedDate = statsData?.trade_date || lhbAll?.trade_date || tradeDate;

    return {
      tradeDate: resolvedDate,
      generatedAt: new Date().toISOString(),
      isDemo: false,
      warnings,
      indices,
      limitUpStats: statsData,
      limitUpPool: limitUpData?.item ?? [],
      limitUpTotal: limitUpData?.pagination?.total ?? limitUpData?.item?.length ?? 0,
      limitDownPool: limitDownData?.item ?? [],
      limitDownTotal: limitDownData?.pagination?.total ?? limitDownData?.item?.length ?? 0,
      limitBreakPool: limitBreakData?.item ?? [],
      limitBreakTotal: limitBreakData?.pagination?.total ?? limitBreakData?.item?.length ?? 0,
      ladder: ladderData,
      dragonTigerAll: lhbAll,
      dragonTigerOrg: lhbOrg,
      dragonTigerHotMoney: lhbHotMoney,
      hotStocks: hotData?.item ?? [],
      skyrocketStocks: skyrocketData?.item ?? [],
      hotTopics: topicData?.items ?? [],
      qdiiSummary: qdiiSummary ?? [],
      qdiiFunds: qdiiFunds ?? [],
    };
  }
}
