import fs from "node:fs";
import path from "node:path";
import { buildPulseReport } from "./analytics.js";
import { FuyaoClient } from "./client.js";
import { createDemoMarketBundle } from "./demo-data.js";
import { dispatchNotifications, type NotifierConfig, type NotifyResult } from "./notifiers.js";
import { renderSocialCardsHtml } from "./renderers/cards.js";
import { renderDashboardHtml } from "./renderers/html.js";
import { renderDeepDigestMarkdown, renderSocialPostMarkdown } from "./renderers/markdown.js";
import type { PulseReport } from "./types.js";

export interface GenerateOptions {
  outDir: string;
  demo?: boolean;
  apiKey?: string;
  baseUrl?: string;
  date?: string;
  includeQdii?: boolean;
  brandName?: string;
  publicUrl?: string;
  notify?: boolean;
  dryRunNotify?: boolean;
  notifierConfig?: NotifierConfig;
  enableLiveRefresh?: boolean;
}

export interface GeneratedArtifacts {
  report: PulseReport;
  outDir: string;
  files: {
    dashboardHtml: string;
    cardsHtml: string;
    digestMd: string;
    xhsMd: string;
    summaryJson: string;
    archiveHtml: string;
    archiveJson: string;
  };
  notifications: NotifyResult[];
}

export async function generatePulseArtifacts(options: GenerateOptions): Promise<GeneratedArtifacts> {
  const useDemo = Boolean(options.demo);
  let raw;
  if (useDemo) {
    raw = createDemoMarketBundle(options.date);
  } else {
    const apiKey = options.apiKey?.trim();
    if (!apiKey) {
      throw new Error(
        "Missing HITHINK_FINANCE_API_KEY. Set the environment variable (from https://fuyao.aicubes.cn/admin/) or pass --demo to preview with sample data.",
      );
    }
    const client = new FuyaoClient({
      apiKey,
      baseUrl: options.baseUrl,
    });
    raw = await client.fetchMarketBundle({
      date: options.date,
      includeQdii: options.includeQdii ?? true,
    });
  }

  const report = buildPulseReport(raw, {
    brandName: options.brandName,
    publicUrl: options.publicUrl,
  });

  const digestMd = renderDeepDigestMarkdown(report);
  const xhsMd = renderSocialPostMarkdown(report);
  const dashboardHtml = renderDashboardHtml(report, {
    digestMd,
    xhsMd,
    enableLiveRefresh: options.enableLiveRefresh,
  });
  const cardsHtml = renderSocialCardsHtml(report);
  const summaryJson = JSON.stringify(report, null, 2);

  const outDir = path.resolve(options.outDir);
  const archiveDir = path.join(outDir, "archive");
  fs.mkdirSync(archiveDir, { recursive: true });

  const files = {
    dashboardHtml: path.join(outDir, "index.html"),
    cardsHtml: path.join(outDir, "cards.html"),
    digestMd: path.join(outDir, "digest.md"),
    xhsMd: path.join(outDir, "xhs.md"),
    summaryJson: path.join(outDir, "summary.json"),
    archiveHtml: path.join(archiveDir, `${report.meta.tradeDate}.html`),
    archiveJson: path.join(archiveDir, `${report.meta.tradeDate}.json`),
  };

  fs.writeFileSync(files.dashboardHtml, dashboardHtml, "utf8");
  fs.writeFileSync(files.cardsHtml, cardsHtml, "utf8");
  fs.writeFileSync(files.digestMd, digestMd, "utf8");
  fs.writeFileSync(files.xhsMd, xhsMd, "utf8");
  fs.writeFileSync(files.summaryJson, summaryJson, "utf8");
  fs.writeFileSync(files.archiveHtml, dashboardHtml, "utf8");
  fs.writeFileSync(files.archiveJson, summaryJson, "utf8");

  let notifications: NotifyResult[] = [];
  if (options.notify && options.notifierConfig) {
    notifications = await dispatchNotifications(report, options.notifierConfig, {
      dryRun: options.dryRunNotify,
    });
  }

  return { report, outDir, files, notifications };
}
