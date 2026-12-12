import crypto from "node:crypto";
import { formatPct, formatYuan } from "./analytics.js";
import type { PulseReport } from "./types.js";
import { COMPLIANCE_DISCLAIMER } from "./renderers/markdown.js";

export interface NotifierConfig {
  feishuWebhookUrl?: string;
  dingtalkWebhookUrl?: string;
  dingtalkSecret?: string;
  wecomWebhookUrl?: string;
  telegramBotToken?: string;
  telegramChatId?: string;
  genericWebhookUrl?: string;
}

export interface NotifyResult {
  channel: string;
  status: "sent" | "dry-run" | "failed";
  detail: string;
  payload?: unknown;
}

export function buildDingTalkSignedUrl(baseUrl: string, secret: string, timestampMs = Date.now()): string {
  const stringToSign = `${timestampMs}\n${secret}`;
  const hmac = crypto.createHmac("sha256", secret).update(stringToSign).digest("base64");
  const sign = encodeURIComponent(hmac);
  const sep = baseUrl.includes("?") ? "&" : "?";
  return `${baseUrl}${sep}timestamp=${timestampMs}&sign=${sign}`;
}

function buildCompactLines(report: PulseReport): string[] {
  const { meta, sentiment, indices, themes, smartMoney, qdii } = report;
  const demo = meta.isDemo ? "[DEMO] " : "";
  const lines: string[] = [];

  lines.push(`${demo}${meta.brandName} · ${meta.tradeDate}`);
  lines.push(
    `情绪温度：${sentiment.score}/100（${sentiment.regime}）｜封板率 ${sentiment.sealRatePct.toFixed(1)}%｜最高 ${sentiment.maxBoardHeight} 连板`,
  );
  lines.push(
    `涨跌停：涨停 ${sentiment.limitUpCount} / 炸板 ${sentiment.limitBreakCount} / 跌停 ${sentiment.limitDownCount}`,
  );

  const idxSummary = indices
    .slice(0, 3)
    .map((i) => `${i.name} ${formatPct(i.changePct, true)}`)
    .join(" · ");
  if (idxSummary) lines.push(`核心指数：${idxSummary}`);

  if (themes.length > 0) {
    const topThemes = themes
      .slice(0, 3)
      .map((t) => `${t.theme}(${t.limitUpCount}家)`)
      .join("、");
    lines.push(`最强主线：${topThemes}`);
  }

  if (smartMoney.dualDriven.length > 0) {
    const dual = smartMoney.dualDriven
      .slice(0, 3)
      .map((s) => `${s.name}(${formatYuan(s.net_value)})`)
      .join("、");
    lines.push(`机构×游资合力：${dual}`);
  }

  const tightest = qdii.tightestQuota[0];
  if (tightest && !tightest.isUnlimited) {
    lines.push(`QDII 紧限额关注：${tightest.fundName} (${tightest.quotaLabel})`);
  }

  if (meta.publicUrl) {
    lines.push(`交互看板：${meta.publicUrl}`);
  }

  return lines;
}

export function buildFeishuPayload(report: PulseReport): Record<string, unknown> {
  const { meta, sentiment } = report;
  const lines = buildCompactLines(report);
  const headerTemplate = sentiment.score >= 68 ? "red" : sentiment.score >= 45 ? "orange" : "green";
  const elements: Array<Record<string, unknown>> = [
    {
      tag: "markdown",
      content: lines.slice(1).join("\n"),
    },
    {
      tag: "note",
      elements: [{ tag: "plain_text", content: COMPLIANCE_DISCLAIMER }],
    },
  ];
  if (meta.publicUrl) {
    elements.splice(1, 0, {
      tag: "action",
      actions: [
        {
          tag: "button",
          text: { tag: "plain_text", content: "打开交互式盘后看板" },
          type: "primary",
          url: meta.publicUrl,
        },
      ],
    });
  }
  return {
    msg_type: "interactive",
    card: {
      header: {
        title: {
          tag: "plain_text",
          content: `${meta.isDemo ? "[DEMO] " : ""}${meta.brandName}｜${meta.tradeDate} 情绪 ${sentiment.score} 分（${sentiment.regime}）`,
        },
        template: headerTemplate,
      },
      elements,
    },
  };
}

export function buildDingTalkPayload(report: PulseReport): Record<string, unknown> {
  const { meta, sentiment } = report;
  const lines = buildCompactLines(report);
  const title = `${meta.tradeDate} A股情绪 ${sentiment.score}分(${sentiment.regime})`;
  return {
    msgtype: "markdown",
    markdown: {
      title,
      text: `### ${lines[0]}\n\n${lines
        .slice(1)
        .map((l) => `- ${l}`)
        .join("\n")}\n\n> ${COMPLIANCE_DISCLAIMER}`,
    },
  };
}

export function buildWeComPayload(report: PulseReport): Record<string, unknown> {
  const lines = buildCompactLines(report);
  return {
    msgtype: "markdown",
    markdown: {
      content: `### ${lines[0]}\n${lines
        .slice(1)
        .map((l) => `> ${l}`)
        .join("\n")}\n\n<font color="comment">${COMPLIANCE_DISCLAIMER}</font>`,
    },
  };
}

export function buildTelegramPayload(report: PulseReport, chatId: string): Record<string, unknown> {
  const lines = buildCompactLines(report);
  return {
    chat_id: chatId,
    text: `${lines.join("\n")}\n\n_${COMPLIANCE_DISCLAIMER}_`,
    parse_mode: "Markdown",
    disable_web_page_preview: false,
  };
}

export async function dispatchNotifications(
  report: PulseReport,
  config: NotifierConfig,
  options?: { dryRun?: boolean; fetchImpl?: typeof fetch },
): Promise<NotifyResult[]> {
  const dryRun = options?.dryRun ?? false;
  const fetchImpl = options?.fetchImpl ?? globalThis.fetch;
  const results: NotifyResult[] = [];

  const sendJson = async (channel: string, url: string, payload: unknown): Promise<NotifyResult> => {
    if (dryRun) {
      return { channel, status: "dry-run", detail: "Payload prepared (not sent)", payload };
    }
    try {
      const res = await fetchImpl(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        return { channel, status: "failed", detail: `HTTP ${res.status}` };
      }
      return { channel, status: "sent", detail: `HTTP ${res.status}` };
    } catch (err) {
      return {
        channel,
        status: "failed",
        detail: err instanceof Error ? err.message : String(err),
      };
    }
  };

  if (config.feishuWebhookUrl) {
    results.push(await sendJson("feishu", config.feishuWebhookUrl, buildFeishuPayload(report)));
  }

  if (config.dingtalkWebhookUrl) {
    const targetUrl = config.dingtalkSecret
      ? buildDingTalkSignedUrl(config.dingtalkWebhookUrl, config.dingtalkSecret)
      : config.dingtalkWebhookUrl;
    results.push(await sendJson("dingtalk", targetUrl, buildDingTalkPayload(report)));
  }

  if (config.wecomWebhookUrl) {
    results.push(await sendJson("wecom", config.wecomWebhookUrl, buildWeComPayload(report)));
  }

  if (config.telegramBotToken && config.telegramChatId) {
    const tgUrl = `https://api.telegram.org/bot${config.telegramBotToken}/sendMessage`;
    results.push(
      await sendJson("telegram", tgUrl, buildTelegramPayload(report, config.telegramChatId)),
    );
  }

  if (config.genericWebhookUrl) {
    results.push(
      await sendJson("generic", config.genericWebhookUrl, {
        event: "ashare_pulse.daily_digest",
        tradeDate: report.meta.tradeDate,
        isDemo: report.meta.isDemo,
        sentiment: report.sentiment,
        topThemes: report.themes.slice(0, 5),
        publicUrl: report.meta.publicUrl ?? null,
      }),
    );
  }

  return results;
}
