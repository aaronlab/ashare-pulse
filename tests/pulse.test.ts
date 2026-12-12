import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { buildPulseReport, formatYuan, splitReasonTags } from "../src/analytics.js";
import { FuyaoApiError, FuyaoClient, shanghaiDateToMs } from "../src/client.js";
import { createDemoMarketBundle } from "../src/demo-data.js";
import { generatePulseArtifacts } from "../src/generator.js";
import {
  buildDingTalkSignedUrl,
  buildFeishuPayload,
  dispatchNotifications,
} from "../src/notifiers.js";
import { renderSocialCardsHtml } from "../src/renderers/cards.js";
import { renderDashboardHtml } from "../src/renderers/html.js";
import {
  COMPLIANCE_DISCLAIMER,
  renderDeepDigestMarkdown,
  renderSocialPostMarkdown,
} from "../src/renderers/markdown.js";
import { startStudioServer } from "../src/server.js";

test("FuyaoClient validates HTTP 200 && code === 0, retries 429, and redacts API key", async () => {
  let attempts = 0;
  const fakeSecret = "super-secret-api-key-999";

  const client = new FuyaoClient({
    apiKey: fakeSecret,
    baseUrl: "https://example.test",
    maxRetries: 2,
    retryBaseDelayMs: 5,
    fetchImpl: async (input, init) => {
      attempts += 1;
      const headers = new Headers(init?.headers);
      assert.equal(headers.get("X-api-key"), fakeSecret);
      const url = String(input);

      if (url.includes("retry-test")) {
        if (attempts === 1) {
          return new Response("Too Many Requests", { status: 429 });
        }
        return new Response(
          JSON.stringify({ code: 0, message: "success", data: { ok: true } }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url.includes("biz-error")) {
        return new Response(
          JSON.stringify({
            code: 2003,
            message: `Invalid key ${fakeSecret}`,
            data: null,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      return new Response("Not Found", { status: 404 });
    },
  });

  const data = await client.get<{ ok: boolean }>("/api/retry-test");
  assert.equal(data.ok, true);
  assert.equal(attempts, 2);

  await assert.rejects(
    () => client.get("/api/biz-error"),
    (err: unknown) => {
      assert.ok(err instanceof FuyaoApiError);
      assert.equal(err.code, 2003);
      assert.ok(!err.message.includes(fakeSecret), "API key must never appear in error messages");
      assert.ok(err.message.includes("[REDACTED]"));
      return true;
    },
  );
});

test("shanghaiDateToMs computes Asia/Shanghai midnight accurately", () => {
  assert.equal(shanghaiDateToMs("2026-12-11"), Date.parse("2026-12-11T00:00:00+08:00"));
  assert.throws(() => shanghaiDateToMs("20261211"));
});

test("analytics computes sentiment regime, mainline clustering, resonance, and QDII watch", () => {
  const raw = createDemoMarketBundle("2026-12-11");
  const report = buildPulseReport(raw, { brandName: "Test Pulse" });

  assert.equal(report.meta.tradeDate, "2026-12-11");
  assert.equal(report.meta.isDemo, true);
  assert.ok(report.sentiment.score >= 70 && report.sentiment.score <= 100);
  assert.equal(report.sentiment.maxBoardHeight, 6);
  assert.equal(report.sentiment.limitUpCount, 78);

  // Mainline clustering should surface 存储芯片 & AI算力 near the top
  const themeNames = report.themes.map((t) => t.theme);
  assert.ok(themeNames.includes("存储芯片"));
  assert.ok(themeNames.includes("AI算力"));

  // Multi-signal resonance should pick 兆易创新 (limit-up + org + hot money + hot list + skyrocket)
  assert.ok(report.resonance.length > 0);
  assert.equal(report.resonance[0]?.thscode, "603986.SH");
  assert.ok((report.resonance[0]?.signalCount ?? 0) >= 4);

  // QDII should sort tightest finite quota first (10.00 before 50.00 before unlimited)
  assert.equal(report.qdii.tightestQuota[0]?.thscode, "539001.OF");
  assert.equal(report.qdii.tightestQuota[0]?.quotaNumeric, 10);
  assert.equal(report.qdii.tightestQuota.at(-1)?.isUnlimited, true);
});

test("analytics handles extreme ice-cold market safely without NaN", () => {
  const raw = createDemoMarketBundle("2026-12-11");
  raw.limitUpStats = {
    timestamp: Date.now(),
    trade_date: "2026-12-11",
    seal_rate: 0.3,
    open_stock_count: 14,
    limit_up_stock_count: 6,
    touched_limit_up_stock_count: 20,
    page_boards: [
      { board_level: "one", stock_count: 6, promotion_rate: null },
      { board_level: "two", stock_count: 0, promotion_rate: 0 },
    ],
    exact_boards: [],
  };
  raw.limitUpPool = [];
  raw.limitUpTotal = 6;
  raw.limitDownTotal = 65;

  const report = buildPulseReport(raw);
  assert.ok(Number.isFinite(report.sentiment.score));
  assert.ok(report.sentiment.score < 25);
  assert.equal(report.sentiment.regime, "冰点");
});

test("splitReasonTags and formatYuan handle edge cases", () => {
  assert.deepEqual(splitReasonTags("存储芯片+企业级SSD、国产替代+其他"), [
    "存储芯片",
    "企业级SSD",
    "国产替代",
  ]);
  assert.equal(formatYuan(125_000_000), "1.25亿");
  assert.equal(formatYuan(-32_000_000), "-3200万");
  assert.equal(formatYuan(null), "--");
});

test("HTML dashboard and 3:4 cards escape XSS payloads and include compliance disclaimer", () => {
  const raw = createDemoMarketBundle("2026-12-11");
  raw.limitUpPool[0]!.name = `<script>alert("xss")</script>测试`;
  raw.hotTopics[0]!.url = `javascript:alert(1)`;
  const report = buildPulseReport(raw);

  const html = renderDashboardHtml(report);
  const cards = renderSocialCardsHtml(report);
  const digest = renderDeepDigestMarkdown(report);
  const xhs = renderSocialPostMarkdown(report);

  assert.ok(!html.includes(`<script>alert("xss")</script>`));
  assert.ok(html.includes(`&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;`));
  assert.ok(!html.includes(`href="javascript:alert(1)"`));
  assert.ok(!cards.includes(`<script>alert("xss")</script>`));
  assert.ok(digest.includes(COMPLIANCE_DISCLAIMER));
  assert.ok(xhs.includes(COMPLIANCE_DISCLAIMER));
});

test("notifiers build DingTalk HMAC URL and support dry-run across channels", async () => {
  const report = buildPulseReport(createDemoMarketBundle("2026-12-11"), {
    publicUrl: "https://aaronlab.github.io/ashare-pulse/",
  });

  const signed = buildDingTalkSignedUrl(
    "https://oapi.dingtalk.com/robot/send?access_token=abc",
    "SEC_TEST",
    1700000000000,
  );
  assert.ok(signed.includes("&timestamp=1700000000000&sign="));

  const feishu = buildFeishuPayload(report);
  assert.equal(feishu.msg_type, "interactive");

  const results = await dispatchNotifications(
    report,
    {
      feishuWebhookUrl: "https://open.feishu.cn/open-apis/bot/v2/hook/demo",
      dingtalkWebhookUrl: "https://oapi.dingtalk.com/robot/send?access_token=demo",
      dingtalkSecret: "SEC_DEMO",
      wecomWebhookUrl: "https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=demo",
      telegramBotToken: "123:demo",
      telegramChatId: "-100123",
      genericWebhookUrl: "https://hooks.example.test/pulse",
    },
    { dryRun: true },
  );

  assert.equal(results.length, 5);
  assert.ok(results.every((r) => r.status === "dry-run"));
});

test("generatePulseArtifacts writes complete artifact set and StudioServer serves them", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ashare-pulse-test-"));
  try {
    const out = await generatePulseArtifacts({
      outDir: tmpDir,
      demo: true,
      date: "2026-12-11",
    });

    for (const filePath of Object.values(out.files)) {
      assert.ok(fs.existsSync(filePath), `Expected artifact to exist: ${filePath}`);
      assert.ok(fs.statSync(filePath).size > 100);
    }

    const studio = await startStudioServer({ demo: true, port: 0 });
    try {
      const [indexRes, cardsRes, jsonRes] = await Promise.all([
        fetch(`${studio.url}/`),
        fetch(`${studio.url}/cards.html`),
        fetch(`${studio.url}/summary.json`),
      ]);
      assert.equal(indexRes.status, 200);
      assert.equal(cardsRes.status, 200);
      assert.equal(jsonRes.status, 200);

      const json = (await jsonRes.json()) as { meta: { isDemo: boolean } };
      assert.equal(json.meta.isDemo, true);

      const badRefresh = await fetch(`${studio.url}/api/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      assert.equal(badRefresh.status, 400);
    } finally {
      await studio.close();
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
