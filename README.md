# AShare Pulse · A股盘后脉搏

**BYOK（自带 Key）的 A 股盘后情绪复盘看板、主线题材雷达、社媒图文卡片工作室与多渠道推送引擎**，基于同花顺官方 [Hithink-Tech-Org/Financial-API](https://github.com/Hithink-Tech-Org/Financial-API) 公开 REST 接口构建。

> **在线演示**：[交互式盘后看板](https://aaronlab.github.io/ashare-pulse/) · [3:4 社媒图文卡片工作室](https://aaronlab.github.io/ashare-pulse/cards.html) · [公众号复盘长文](https://aaronlab.github.io/ashare-pulse/digest.md) · [小红书短文案](https://aaronlab.github.io/ashare-pulse/xhs.md)
>
> **零运行时依赖**（纯 Node.js 22.13+ / 24+ TypeScript）· **自带完整演示模式（`--demo`）** · **一键部署 GitHub Pages 每日自动更新**

---

## 核心闭环能力

每次运行（命令行、本地 Studio 或 GitHub Actions 交易日定时任务）一次性产出完整闭环产物：

| 产物 | 文件 | 用途与变现场景 |
| --- | --- | --- |
| **交互式金融终端看板** | `output/index.html` | 暗黑/亮色切换、SVG 情绪温度计、连板高度趋势、主线聚类、龙虎榜、全池实时检索、QDII 限购雷达；直接托管 GitHub Pages / Cloudflare Pages |
| **3:4 竖版社媒卡片工作室** | `output/cards.html` | 3 张高质感 3:4 竖版数据卡片（情绪温度计 / 最强主线与梯队 / 机构游资与传导链），直接截图或打印导出发小红书、公众号、朋友圈、雪球 |
| **公众号 / 知识星球长文** | `output/digest.md` | 结构化盘后深度复盘，含大盘指数、情绪拆解、主线龙头、连板晋级率、机构×游资合力、热点传导链与 QDII 观察 |
| **小红书 / 即刻短图文** | `output/xhs.md` | 带核心钩子、Emoji 分段、话题标签与合规声明的高效短文案 |
| **多渠道社群 Webhook** | 飞书 / 钉钉(加签) / 企微 / Telegram / Generic | 每日 15:35 自动推送到付费社群、个人复盘群或下游 AI Agent |
| **结构化 JSON 归档** | `output/summary.json` & `output/archive/YYYY-MM-DD.*` | 留存历史复盘档案，方便接入二次分析或 AI 对话 |

---

## 为什么采用 BYOK 架构（合规与变现定位）

1. **零数据转售合规风险**：底层数据由同花顺扶摇平台（`https://fuyao.aicubes.cn/admin/`）提供，本项目不内嵌、不缓存、不转售任何共享 API Key。每位使用者通过自己的 `HITHINK_FINANCE_API_KEY`（环境变量或本地 Studio 内存输入）直接访问官方接口。
2. **三条直接可落地的变现路径**：
   - **自动化财经内容矩阵**：每个交易日盘后 1 分钟自动产出 `cards.html` 卡片 + `xhs.md` / `digest.md` 文案，低成本日更小红书/雪球/公众号。
   - **付费复盘社群 / 订阅推送**：配置 GitHub Secrets（API Key + 飞书/钉钉/企微/Telegram Webhook），每个工作日 15:35 自动推送复盘卡片并更新在线看板。
   - **BYOK 工具 / 私有定制交付**：为个人研究者、小团队或财经博主部署品牌定制版（支持 `--brand` 与 `--public-url`）。
3. **严格客观免责边界**：所有产出自动附带客观数据整理声明，仅做数据统计、聚类与可视化，不构成任何证券投资建议。

---

## 快速开始

### 1. 环境要求
- Node.js `>= 22.13.0`（推荐 Node 24+）

```bash
git clone https://github.com/aaronlab/ashare-pulse.git
cd ashare-pulse
npm install
npm run build
```

### 2. 零配置体验（Demo 演示模式）

无需 API Key，立即生成全部产物或启动本地交互工作台：

```bash
# 生成全套复盘产物到 ./output
npm run demo

# 或启动本地交互式 BYOK Studio（浏览器打开 http://127.0.0.1:4173）
npm run serve:demo
```

### 3. 接入真实同花顺扶摇数据（Live 模式）

前往 [同花顺扶摇管理页](https://fuyao.aicubes.cn/admin/) 获取 API Key，配置环境变量或 `.env`（可参考 `.env.example`）：

```bash
export HITHINK_FINANCE_API_KEY="你的API_KEY"

# 检查环境与连通性
node dist/src/cli.js doctor --probe

# 拉取最近一个交易日数据并生成全套产物
node dist/src/cli.js generate --out ./output

# 指定历史交易日并推送到已配置的 Webhook（可先加 --dry-run 预览）
node dist/src/cli.js generate --date 2026-12-11 --notify --dry-run
```

> 在 `serve` 模式下，也可以直接在页面顶部的 BYOK 输入框粘贴 Key 进行单次实时刷新——Key 仅在内存中用于本次请求，不会写入磁盘或日志。

---

## 对接的官方公开接口清单

严格遵循 `HTTP 200 && code === 0` 业务成功校验，并内置 429/5xx 指数退避重试与部分模块降级容错：

- `GET /api/a-share/calendar/trading-days` — A 股交易日历（自动对齐最近交易日）
- `GET /api/a-share-index/prices/snapshot` — 上证/深成/创业板/科创50/沪深300/北证50 宽基快照
- `GET /api/a-share/special-data/limit-up-statistics` — 封板率、炸板家数与各连板晋级率
- `GET /api/a-share/special-data/limit-up-pool` — 涨停池（含涨停原因、连板数、封单额）
- `GET /api/a-share/special-data/limit-down-pool` — 跌停池
- `GET /api/a-share/special-data/limit-break-pool` — 炸板池
- `GET /api/a-share/special-data/limit-up-ladder` — 近 30 个交易日连板天梯矩阵
- `GET /api/a-share/special-data/dragon-tiger-list` — 龙虎榜（`all` / `org` 机构榜 / `hot_money` 游资榜）
- `GET /api/a-share/special-data/hot-stock-list` & `skyrocket-list` — 同花顺热股榜与飙升榜
- `GET /api/news/topic/hot-list` — 热门深度专题与产业链传导链（`propagation_chain`）
- `GET /api/fund/quota/summary` & `list` — 纳指100 / 标普500 / 热门 QDII 限购额度雷达

---

## GitHub Actions 每日全自动部署（免费闭环）

仓库内置定时与 CI 工作流模板（位于 `workflows/ci.yml` 与 `workflows/daily-pulse.yml`）：
1. 在本地启用工作流（需为 GitHub Token 授予 `workflow` 权限：`gh auth refresh -h github.com -s workflow`）：
   ```bash
   mkdir -p .github && cp -r workflows .github/workflows
   git add .github/workflows && git commit -m "ci: enable GitHub Actions workflows" && git push
   ```
2. 在 GitHub 仓库 `Settings -> Pages` 中将 Source 设为 **GitHub Actions**（默认已通过 `gh-pages` 分支提供在线 Demo 预览）。
3. 在 `Settings -> Secrets and variables -> Actions` 中添加：
   - `HITHINK_FINANCE_API_KEY`（配置后自动切为真实行情；未配置时自动以 Demo 模式预览）
   - 可选推送密钥：`FEISHU_WEBHOOK_URL`、`DINGTALK_WEBHOOK_URL`、`DINGTALK_WEBHOOK_SECRET`、`WECOM_WEBHOOK_URL`、`TELEGRAM_BOT_TOKEN`、`TELEGRAM_CHAT_ID`、`GENERIC_WEBHOOK_URL`
4. 每个工作日 **15:35（北京时间）** 自动运行：拉数 → 生成交互看板与图文卡片 → 推送群消息 → 自动发布 GitHub Pages。

---

## 情绪温度计评分公式（完全透明）

总分 `0–100`，由四个客观维度组成：
- **封板质量（0–30 分）**：封板率 40% 记 0 分，85%+ 记满分。
- **涨跌停广度（0–30 分）**：综合涨停绝对家数与涨停/跌停比值。
- **连板高度（0–20 分）**：最高连板高度（7 板及以上满分）。
- **梯队晋级（0–20 分）**：2 板至 5 板+ 页面档位平均晋级率（50%+ 满分）。

情绪区间划分：`[0-24] 冰点` · `[25-39] 退潮` · `[40-53] 分歧` · `[54-67] 修复` · `[68-81] 活跃` · `[82-100] 高潮`。

---

## 开发与验证

```bash
npm run verify   # TypeScript 类型检查 + 编译 + 全量单元测试
npm run demo     # 生成完整示例产物到 ./output
```

---

## 免责声明

本项目及生成的看板、图文与推送内容仅基于公开金融数据接口进行客观整理、统计与可视化展示，不构成任何投资建议、证券咨询或收益承诺。

## License

MIT
