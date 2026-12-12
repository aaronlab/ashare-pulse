import http from "node:http";
import { buildPulseReport } from "./analytics.js";
import { FuyaoClient } from "./client.js";
import { createDemoMarketBundle } from "./demo-data.js";
import { renderSocialCardsHtml } from "./renderers/cards.js";
import { renderDashboardHtml } from "./renderers/html.js";
import { renderDeepDigestMarkdown, renderSocialPostMarkdown } from "./renderers/markdown.js";
import type { PulseReport } from "./types.js";

export interface StudioServerOptions {
  host?: string;
  port?: number;
  demo?: boolean;
  apiKey?: string;
  baseUrl?: string;
  date?: string;
  brandName?: string;
}

export interface RunningStudioServer {
  server: http.Server;
  url: string;
  close: () => Promise<void>;
}

interface CachedViews {
  report: PulseReport;
  dashboardHtml: string;
  cardsHtml: string;
  digestMd: string;
  xhsMd: string;
  summaryJson: string;
}

function renderViews(report: PulseReport): CachedViews {
  const digestMd = renderDeepDigestMarkdown(report);
  const xhsMd = renderSocialPostMarkdown(report);
  const dashboardHtml = renderDashboardHtml(report, {
    digestMd,
    xhsMd,
    enableLiveRefresh: true,
  });
  const cardsHtml = renderSocialCardsHtml(report);
  const summaryJson = JSON.stringify(report, null, 2);
  return { report, dashboardHtml, cardsHtml, digestMd, xhsMd, summaryJson };
}

function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let body = "";
    req.setEncoding("utf8");
    req.on("data", (chunk: string) => {
      body += chunk;
      if (body.length > 64 * 1024) {
        reject(new Error("Request body too large"));
      }
    });
    req.on("end", () => {
      if (!body.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(body) as Record<string, unknown>);
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

export async function startStudioServer(options: StudioServerOptions): Promise<RunningStudioServer> {
  const host = options.host ?? "127.0.0.1";
  const port = options.port ?? 4173;
  const brandName = options.brandName ?? "A股盘后脉搏 · AShare Pulse";

  const loadInitial = async (): Promise<CachedViews> => {
    if (options.demo || !options.apiKey) {
      const raw = createDemoMarketBundle(options.date);
      return renderViews(buildPulseReport(raw, { brandName }));
    }
    const client = new FuyaoClient({ apiKey: options.apiKey, baseUrl: options.baseUrl });
    const raw = await client.fetchMarketBundle({ date: options.date, includeQdii: true });
    return renderViews(buildPulseReport(raw, { brandName }));
  };

  let current = await loadInitial();

  const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url ?? "/", `http://${host}:${port}`);
    const pathname = reqUrl.pathname;

    if (req.method === "GET" && pathname === "/favicon.ico") {
      res.writeHead(204);
      res.end();
      return;
    }

    if (req.method === "GET" && (pathname === "/" || pathname === "/index.html")) {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(current.dashboardHtml);
      return;
    }

    if (req.method === "GET" && pathname === "/cards.html") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(current.cardsHtml);
      return;
    }

    if (req.method === "GET" && pathname === "/digest.md") {
      res.writeHead(200, { "Content-Type": "text/markdown; charset=utf-8" });
      res.end(current.digestMd);
      return;
    }

    if (req.method === "GET" && pathname === "/xhs.md") {
      res.writeHead(200, { "Content-Type": "text/markdown; charset=utf-8" });
      res.end(current.xhsMd);
      return;
    }

    if (req.method === "GET" && (pathname === "/summary.json" || pathname === "/api/report")) {
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(current.summaryJson);
      return;
    }

    if (req.method === "POST" && pathname === "/api/refresh") {
      try {
        const body = await readJsonBody(req);
        const headerKey = typeof req.headers["x-api-key"] === "string" ? req.headers["x-api-key"].trim() : "";
        const effectiveKey = headerKey || options.apiKey?.trim() || "";
        const requestedDate = typeof body.date === "string" && body.date.trim() ? body.date.trim() : undefined;

        if (!effectiveKey) {
          res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
          res.end(
            JSON.stringify({
              ok: false,
              error: "请在输入框提供 HITHINK_FINANCE_API_KEY 或通过环境变量配置后再实时刷新。",
            }),
          );
          return;
        }

        const client = new FuyaoClient({ apiKey: effectiveKey, baseUrl: options.baseUrl });
        const raw = await client.fetchMarketBundle({ date: requestedDate, includeQdii: true });
        current = renderViews(buildPulseReport(raw, { brandName }));

        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        res.end(
          JSON.stringify({
            ok: true,
            tradeDate: current.report.meta.tradeDate,
            score: current.report.sentiment.score,
            warnings: current.report.meta.warnings,
          }),
        );
      } catch (err) {
        res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
        res.end(
          JSON.stringify({
            ok: false,
            error: err instanceof Error ? err.message : String(err),
          }),
        );
      }
      return;
    }

    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not Found");
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => resolve());
  });

  const addr = server.address();
  const actualPort = typeof addr === "object" && addr ? addr.port : port;
  const url = `http://${host}:${actualPort}`;

  return {
    server,
    url,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}
