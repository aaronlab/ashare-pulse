#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { FuyaoClient } from "./client.js";
import { generatePulseArtifacts } from "./generator.js";
import type { NotifierConfig } from "./notifiers.js";
import { startStudioServer } from "./server.js";

function loadDotEnvIfPresent(cwd = process.cwd()): void {
  const envPath = path.join(cwd, ".env");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

function readNotifierConfigFromEnv(): NotifierConfig {
  return {
    feishuWebhookUrl: process.env.FEISHU_WEBHOOK_URL?.trim() || undefined,
    dingtalkWebhookUrl: process.env.DINGTALK_WEBHOOK_URL?.trim() || undefined,
    dingtalkSecret: process.env.DINGTALK_WEBHOOK_SECRET?.trim() || undefined,
    wecomWebhookUrl: process.env.WECOM_WEBHOOK_URL?.trim() || undefined,
    telegramBotToken: process.env.TELEGRAM_BOT_TOKEN?.trim() || undefined,
    telegramChatId: process.env.TELEGRAM_CHAT_ID?.trim() || undefined,
    genericWebhookUrl: process.env.GENERIC_WEBHOOK_URL?.trim() || undefined,
  };
}

function printHelp(): void {
  console.log(`
ashare-pulse — BYOK A-Share Post-Market Sentiment Dashboard & Publishing Engine

Usage:
  ashare-pulse generate [options]   Fetch market data (or --demo) and generate HTML, 3:4 cards, Markdown & JSON
  ashare-pulse serve [options]      Start local BYOK web studio with live refresh support
  ashare-pulse doctor [--probe]     Verify Node runtime, API key & webhook configuration

Generate options:
  --demo                    Use built-in schema-exact demo dataset (no API key needed)
  --date <YYYY-MM-DD>       Target A-share trading date (defaults to latest trading day)
  --out <dir>               Output directory (default: ./output)
  --brand <name>            Custom brand title shown in dashboard & social cards
  --public-url <url>        Public URL of deployed dashboard (included in posts & pushes)
  --no-qdii                 Skip QDII quota radar module
  --notify                  Send digest to configured webhooks (Feishu/DingTalk/WeCom/Telegram)
  --dry-run                 Build webhook payloads without actually sending HTTP POSTs

Serve options:
  --demo                    Start in demo mode (still supports entering BYOK key in browser)
  --date <YYYY-MM-DD>       Initial trade date
  --port <number>           HTTP port (default: 4173)
  --host <addr>             Bind address (default: 127.0.0.1)

Environment variables:
  HITHINK_FINANCE_API_KEY   Your personal Hithink Fuyao API key (https://fuyao.aicubes.cn/admin/)
  FEISHU_WEBHOOK_URL        Feishu custom bot webhook
  DINGTALK_WEBHOOK_URL      DingTalk custom bot webhook (+ optional DINGTALK_WEBHOOK_SECRET)
  WECOM_WEBHOOK_URL         WeCom group bot webhook
  TELEGRAM_BOT_TOKEN        Telegram bot token (+ TELEGRAM_CHAT_ID)
  GENERIC_WEBHOOK_URL       Generic JSON webhook endpoint
`);
}

async function main(): Promise<void> {
  loadDotEnvIfPresent();

  const argv = process.argv.slice(2);
  const cmd = argv[0];

  if (!cmd || cmd === "-h" || cmd === "--help" || cmd === "help") {
    printHelp();
    return;
  }

  const rest = argv.slice(1);

  if (cmd === "generate") {
    const { values } = parseArgs({
      args: rest,
      options: {
        demo: { type: "boolean", default: false },
        date: { type: "string" },
        out: { type: "string", default: "./output" },
        brand: { type: "string" },
        "public-url": { type: "string" },
        "no-qdii": { type: "boolean", default: false },
        notify: { type: "boolean", default: false },
        "dry-run": { type: "boolean", default: false },
      },
      strict: true,
    });

    const result = await generatePulseArtifacts({
      outDir: values.out ?? "./output",
      demo: values.demo,
      apiKey: process.env.HITHINK_FINANCE_API_KEY,
      baseUrl: process.env.HITHINK_FINANCE_BASE_URL,
      date: values.date,
      includeQdii: !values["no-qdii"],
      brandName: values.brand ?? process.env.PULSE_BRAND_NAME,
      publicUrl: values["public-url"] ?? process.env.PULSE_PUBLIC_URL,
      notify: values.notify,
      dryRunNotify: values["dry-run"],
      notifierConfig: readNotifierConfigFromEnv(),
    });

    const { report, files, notifications } = result;
    console.log(
      `✓ Generated AShare Pulse (${report.meta.isDemo ? "DEMO" : "LIVE"}) for ${report.meta.tradeDate}`,
    );
    console.log(
      `  Sentiment: ${report.sentiment.score}/100 (${report.sentiment.regime}) | Limit-Up: ${report.sentiment.limitUpCount} | Seal Rate: ${report.sentiment.sealRatePct.toFixed(1)}% | Max Board: ${report.sentiment.maxBoardHeight}`,
    );
    console.log(`  Dashboard : ${files.dashboardHtml}`);
    console.log(`  Cards 3:4 : ${files.cardsHtml}`);
    console.log(`  Digest MD : ${files.digestMd}`);
    console.log(`  XHS Post  : ${files.xhsMd}`);
    console.log(`  JSON Data : ${files.summaryJson}`);

    if (report.meta.warnings.length > 0) {
      console.log(`  Warnings  : ${report.meta.warnings.length}`);
      for (const w of report.meta.warnings) {
        console.log(`    - ${w}`);
      }
    }

    if (notifications.length > 0) {
      console.log(`  Webhooks  :`);
      for (const n of notifications) {
        console.log(`    - [${n.channel}] ${n.status}: ${n.detail}`);
      }
    }
    return;
  }

  if (cmd === "serve") {
    const { values } = parseArgs({
      args: rest,
      options: {
        demo: { type: "boolean", default: false },
        date: { type: "string" },
        port: { type: "string", default: "4173" },
        host: { type: "string", default: "127.0.0.1" },
        brand: { type: "string" },
      },
      strict: true,
    });

    const port = Number(values.port ?? "4173");
    if (!Number.isInteger(port) || port < 0 || port > 65535) {
      throw new Error(`Invalid port "${values.port}"`);
    }

    const running = await startStudioServer({
      host: values.host,
      port,
      demo: values.demo,
      apiKey: process.env.HITHINK_FINANCE_API_KEY,
      baseUrl: process.env.HITHINK_FINANCE_BASE_URL,
      date: values.date,
      brandName: values.brand ?? process.env.PULSE_BRAND_NAME,
    });

    console.log(`✓ AShare Pulse Studio listening at ${running.url}`);
    console.log(`  Dashboard : ${running.url}/`);
    console.log(`  3:4 Cards : ${running.url}/cards.html`);
    console.log(`  Digest MD : ${running.url}/digest.md`);
    console.log(`  XHS Post  : ${running.url}/xhs.md`);
    console.log(`  Press Ctrl+C to stop.`);

    const shutdown = async () => {
      await running.close();
      process.exit(0);
    };
    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
    return;
  }

  if (cmd === "doctor") {
    const { values } = parseArgs({
      args: rest,
      options: {
        probe: { type: "boolean", default: false },
      },
      strict: true,
    });

    const hasKey = Boolean(process.env.HITHINK_FINANCE_API_KEY?.trim());
    const webhooks = readNotifierConfigFromEnv();
    const configuredChannels = [
      webhooks.feishuWebhookUrl ? "feishu" : null,
      webhooks.dingtalkWebhookUrl ? "dingtalk" : null,
      webhooks.wecomWebhookUrl ? "wecom" : null,
      webhooks.telegramBotToken && webhooks.telegramChatId ? "telegram" : null,
      webhooks.genericWebhookUrl ? "generic" : null,
    ].filter(Boolean);

    console.log(`Node.js     : ${process.version}`);
    console.log(
      `API Key     : ${hasKey ? "configured (hidden)" : "not set (use --demo or set HITHINK_FINANCE_API_KEY)"}`,
    );
    console.log(
      `Webhooks    : ${configuredChannels.length > 0 ? configuredChannels.join(", ") : "none configured"}`,
    );

    if (values.probe) {
      if (!hasKey) {
        console.error("Cannot run --probe without HITHINK_FINANCE_API_KEY.");
        process.exitCode = 1;
        return;
      }
      const client = new FuyaoClient({
        apiKey: process.env.HITHINK_FINANCE_API_KEY!,
        baseUrl: process.env.HITHINK_FINANCE_BASE_URL,
      });
      const resolved = await client.resolveLatestTradeDate();
      console.log(`Live Probe  : OK (latest A-share trading day: ${resolved.tradeDate})`);
    }
    return;
  }

  console.error(`Unknown command: "${cmd}"`);
  printHelp();
  process.exitCode = 1;
}

main().catch((err) => {
  console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
});
