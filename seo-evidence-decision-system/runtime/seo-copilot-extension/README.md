> 本地修订版 v2.6 · 2026-12-20　请先读[本轮变更与执行边界](../../references/search-202612.md)。下面保留原团队的工作台文档，历史验收与旧功能规划以本轮复测和版本说明为准。

# SEO Copilot 小组件

一个面向 SEO 小白和运营团队的 Chrome 页面 SEO 小组件。它会读取当前网页的真实 DOM、HTTP、robots、sitemap、canonical、结构化数据和本机 SEO 工作台数据，给出页面体检、修复清单、SERP 预览、GSC 点击数据和本地证据闭环。

它不会编造流量。`Monthly Visits` 只有接入 Similarweb / Semrush / Ahrefs / 手动估算源时才显示；真实搜索点击只来自你有权限的 Google Search Console Search Analytics、本机 GSC SQLite、GA4 或服务端日志。

## 数据与 MCP 状态

本库不是一个已接通所有 SEO 数据商的 MCP 集成包。目前可运行的是本地 HTTP/robots/sitemap/canonical/JavaScript crawl、用户授权的 GSC service-account 路径，以及 GSC/GA4/日志/Semrush/SERP/PageSpeed/AI observation 的用户导入。当前**没有注册 SEO MCP connector**，因此不能声称正在通过 MCP 查询 Google、Semrush、GA4、AI Search 或日志平台。

`POST /api/seo-data-capabilities/build` 会把每个问题拆为必需数据、已配置 connector、已采集 evidence 与 MCP 状态。它要求 `host`，并且只从该 host 的 Workbench 数据库记录推导“已采集”；请求体中的 `availableSurfaces` 会被忽略。`connector_ready_needs_collection` 不等于已经拥有数据，`needs_data` 不等于 0 或正常。它只做能力/缺口映射，不访问外部平台。

本轮的可交付摘要与能力描述见 [SUMMARY.md](./SUMMARY.md) 和 [DESCRIPTION.md](./DESCRIPTION.md)。

## 权威产品与研究文档

- [SEO Evidence Decision System V2 主 PRD](./PRD-seo-evidence-decision-system-v2.md)：当前权威产品、接口、六树、UX Guard、Agent 权限、实验和验收规范。
- [Research Claim Ledger](./references/seo-v2/research-claims.json)：官方规范、协议、论文和知名 SEO 平台/Agent 模式的 claim-level 证据账本；`accuracyReview=pending` 表示已定位但尚无独立语义复核，不得读成已证明。
- [SEO Rule Registry](./references/seo-v2/rules.json)：规则证据等级、适用页面类型、反条件、严重度、evaluator 和自动化权限。
- [ResearchClaim Schema](./references/seo-v2/research-claims.schema.json) 与 [SeoRule Schema](./references/seo-v2/rules.schema.json)：Draft 2020-12 机器契约。
- [Research Source Verification](./references/seo-v2/research-source-verification.json) 与 [Source Verification Schema](./references/seo-v2/research-source-verification.schema.json)：保存与当前 claim source fingerprint 绑定的 URL/DOI 检查快照；可达不等于 claim 正确，受限或不可达也不自动推翻 claim。

离线验证整个 V2 文档与研究包：

```bash
node verify-prd-v2.mjs
python3 ~/.codex/skills/prd-skills/scripts/validate_prd_harness.py PRD-seo-evidence-decision-system-v2.md
```

`verify-prd-v2.mjs` 内置的是仓库所用关键字的离线执行子集，并会拒绝未实现的 Schema 关键字；它不冒充完整 Draft 2020-12 实现。标准交叉验证使用锁定的 Python `jsonschema`：

```bash
python3 -m venv /tmp/seo-v2-schema-venv
/tmp/seo-v2-schema-venv/bin/pip install -r requirements-seo-v2.txt
/tmp/seo-v2-schema-venv/bin/python scripts/validate-seo-v2-schemas.py
```

这个验证不请求网络；DOI、官方页面和厂商页面的可访问性检查应作为独立、非阻断的 freshness job 运行。旧 `PRD.md` 与 `PRD-seo-decision-workflow.md` 只保留为历史记录。

独立运行来源维护检查：

```bash
node scripts/check-seo-v2-sources.mjs
node scripts/test-check-seo-v2-sources.mjs
```

网络结果不阻断离线 CI。`reachable` 只证明本次请求可达，不能证明转述正确；响应和 DOI hash 只能发现意外漂移，快照明确标记为本地未签名观测。`restricted` 或 `unavailable` 可能来自反爬、限流或本机网络，必须由负责人复核，不能自动退休 claim。若不允许联网，可用 `node scripts/check-seo-v2-sources.mjs --offline --output /tmp/seo-v2-source-offline.json` 生成一次性 `not_checked` 快照；offline 模式拒绝覆盖已有联网快照。

## 2026-07 Evidence Skills 升级

本轮将 Open Knowledge Format v0.2 和 SEO ProCheck 作为**有边界的设计参考**吸收到运行模块。OKF 是早期知识交换规范与 proof of concept，仓库明确声明不是正式 Google 产品；registry 因此保守使用 `vendor_claim`，不是 Google Search guidance、排名信号、Schema.org 替代品或 AI citation 保证。SEO ProCheck 是较新的工具设计样本，其自测只能证明本地 fixture，不证明 SEO 效果；它观察到的是全站 corpus-relative benchmark，页面类型分层是我们的本地安全扩展。两项参考各自只连接到 P2、`propose`、非 blocker 的实验规则。

- `evidence-trust.mjs`：逐 claim 保存 `sourceRefs`、内容 hash、claim locator、生成器、独立核验 artifact、复核期限、生命周期和确定性 computation receipt。核验必须绑定当前 `evidenceId`、`claimId`、canonical `payloadHash`、`sourceSnapshotHash` 和 `generationId`；只有 resolver 能找到 artifact 且 hash 相符的 accepted verification 才能升级 trust tier，未解析、重复、跨 claim、跨 payload、跨 source revision 或跨 generation 的凭据均不能冒充当前核验。它不生成统一 trust/credibility score；仅声明 `human:` 不能冒充 `human_reviewed`；过期证据返回 `needs_data`，不是 false。
- `content-quality.mjs`：保留旧 `qualityScore` 读取兼容，但明确标为 `uncalibrated_triage_compatibility_only`。新判断使用页面类型、demand/conversion evidence、corpus boilerplate subtraction、页面类型内 percentile 和 5-gram/vocabulary near-duplicate candidates；字数、H1、年份、Schema 都不能单独成为 P0/P1 或“Helpful Content”结论。
- `decay-freshness.mjs`：只比较两个以上不同日期且至少有一个共同已知指标的 GSC 观察；同一导入的 raw rows、topPages、scope totals 是替代视图，不会重复充当时间点。`capturedAt` 不再冒充内容 `lastmod`，未跨本地阈值只表示 observed threshold result，不表示 `no_measurable_change`。生成的调查任务固定 `P2 + propose + outcomeEligible=false + implementationTemplateEligible=false`，重复构建按稳定 key 更新未关闭任务。
- `seo-evidence-collector.mjs`：H1/120/180 字数只作为 P2 `local_heuristic`；页面类型或 demand 未知时输出 `manual_review/needs_data`。CJK 或未知分词不套英文 word-count screen；Schema 缺失可为 `not_applicable`；旧 `p0Signals` 缺数据改为 `null`，并新增 typed `decisionSignals`。
- `site-crawler.mjs` / `site-audit.mjs`：抓取状态分为 `available | partial | unavailable`；传输失败的 HTTP、metadata、正文和链接保持 unknown，不再伪装成 `status=0` 和一串零值。Sitemap 另存 `httpStatus`、root/child 请求与解析数、raw/returned URL 数、错误和截断状态；合法空 `urlset` 是 available+0，传输/解析失败是 unavailable+unknown，失败或 partial sitemap 不会把页面误标为不在 sitemap。maxPages 截断会把 crawl 标为 partial；失败语言页不能伪造 hreflang return error。URL-only import、未知 sitemap 布尔值和全不可用页面摘要都 fail closed。inlink 会从 source-target edge 重算，anchor text 来自实际 `<a>...</a>` 内容。title/description/canonical/H1/字数缺失只生成 P2 上下文评审；P0 保留给直接可复现的访问或生产阻断。
- `keyword-matrix.mjs` / `semrush-parsers.mjs`：默认 `allowNewPages=false`，不再自动编造 `/blog/...` 或 `/compare/...` 路由。缺承接页先生成 existing-page ownership review；FAQ、Schema、内链和可见扩写分别做 applicability/UX Guard 评审，不能作为统一 Brief 套餐。
- `pagespeed-insights.mjs`：分别保存 CrUX page field、CrUX origin field、Lighthouse lab 和来源不明 CSV。lab-only 不冒充 field CWV；field/lab divergence 只报告观察差异和候选解释，不自动诊断原因。
- `internal-link-graph.mjs`：建议包含候选源句、语义相关性、图社区、anchor diversity 和 UI placement cost。所有加链接行为都是 `navigation_or_link_ui` proposal，必须经过桌面/移动 UX Guard、人工 apply approval 和独立 publish approval。
- `authority-visibility.mjs`：AI mention/citation gap 只生成 `experiment_hypothesis`。FAQ、Schema、事实和内链是可以分别测试的 extractability 候选，不保证 citation、排名或全网 AI 可见度。

本轮没有复制 SEO ProCheck 无明确许可证的浏览器源码或 UI，也没有修改任何目标站、创建页面、部署或发布。新增核心验证：

- SEO ProCheck 固定版本还暴露出隐私边界：部分 live-check 会把输入 URL 发送到 `corsproxy.io` / `api.allorigins.win`。本库只吸收交互机制，不复制这种未明确 opt-in 的第三方出口；live fetch 必须披露 destination、记录请求，并优先走本地 connector。
- OKF 的 `generated`、`verified`、`status`、`stale_after` 和 computation receipt 被用于证据治理；它们不验证真人身份、来源真实性、SEO 排名或 AI citation。
- GSC evidence 分为 `provider_verified`、`imported_export` 和 `legacy_unbound`。浏览器 CSV 属于 hash-bound 用户导入，不会冒充 Google API 或 provider 身份；服务端以规范化 snapshot hash 为权威，客户端声明的 raw-file hash 只保留为未解析声明。
- 因果 computation receipt 的对抗 fixtures 已接通，但普通 Workbench DB 尚未 provision 外部固定 trust root 与独立 attester registry，因此生产路径继续 fail closed，不能把 fixture 正例描述为 production causal capability。

```bash
node verify-evidence-trust.mjs
node verify-content-quality.mjs
node verify-seo-evidence-collector.mjs
node verify-pagespeed-insights.mjs
node verify-evidence-202612.mjs
node verify-internal-link-graph.mjs
node verify-authority-visibility.mjs
```

## 快速开始

请先阅读仓库根目录的 [中文教程](../../../GUIDE.md)。Chrome 在开发者模式下选择本目录（直接包含 manifest.json）加载。本机服务需要单独启动，使用临时随机口令。这里的扩展会发起网络请求。只处理本地数据时，请优先使用 [离线复核脚本](../../QUICKSTART.md)。

下文保留上游历史说明，其中的绝对路径和示例数据仅作占位。请按本机实际路径操作，真实凭据与报告不要提交至 Git。

## 核心能力

- 证据优先的页面决策摘要：已验证 P0、待补证据、索引/Canonical/Sitemap 观察和下一步；不展示通用 SEO 总分。
- 小白、专家、开发、管理四种显示模式。
- 读屏和键盘可用：左侧模块是标准 tab/tabpanel，方向键、Home、End 可切换模块，顶部有跳过导航链接，操作状态会通过 `role=status` 播报。
- Overview 里的 `SEO Runbook` 会按顺序告诉你先修可索引性、再接真实点击、再导入 CSV、再构建关键词矩阵/Brief/任务，最后验证和导出；可以复制成文字版操作清单。
- Workbench 顶部有 `Project Dashboard`：先显示当前项目、已验证 P0/P1、Workbench 在线状态、GSC 点击就绪度、真实数据源数和竞品数；`Project Switcher` 会列出已保存站点；每个行动按钮只定位到原功能，不会自动执行或生成数据。
- 页面顶部有 `读屏行动摘要`：打开插件后先读出采集状态、最强允许结论、最大风险或证据缺口、下一步、Apply/Publish 边界，再补充索引/Canonical/Sitemap、Workbench 和真实 GSC 状态；`复制读屏摘要` 会把同样内容复制为带证据 ID 的文本，未知点击不会被写成 0。
- 工作台 Markdown/Excel/HTML/PDF 报告第一节也是 `Screen Reader Action Summary`：先读当前主风险、P0/P1、真实 GSC 是否 ready、live proof 卡点、关键词矩阵/任务/验证状态和推荐下一步。它只是导航摘要，不会创造新的点击、排名、收录、外链或 AI mention。
- Workbench 顶部有 `下一步行动中心`：它会把当前状态翻译成下一步操作，明确告诉你 Workbench 是否在线、P0 是否挡住收录、真实 GSC 点击是否可用、是否需要导入 Semrush/Ahrefs/AI Visibility CSV、下一步该构建矩阵/Brief/任务还是先补 proof。
- Workbench 顶部有 `真实数据就绪度`：它会读取本地 workbench DB 里的真实入库记录，集中列出 GSC、Semrush/Ahrefs、URL Inspection、SERP、AI Visibility、GA4/转化、日志、PageSpeed/CrUX 这些输入目前是 ready、needs data 还是 blocked，并把你定位到对应导入/刷新按钮。点 `刷新就绪度` 会手动重读本地 DB；点 `复制补数清单` 会复制每个数据源的状态、入库行数、证据边界和下一步控件；点 `生成补数任务` 会把所有缺失输入转成 `data_readiness_setup` / `data_pipeline` 任务，默认 proof=missing，进入任务队列、Job History 和 Verification Center；当你后续导入真实 GSC/Semrush/URL Inspection/SERP/AI Visibility/GA4/log/PageSpeed 数据，或者 GSC service account sync 成功写入 SQLite 后，Workbench 会自动尝试把 ready 数据源的 snapshots/imports/rows/latest id 摘要附回对应补数任务 proof；你也可以点 `附数据 proof 到任务` 手动重跑同一步。自动/手动附 proof 都不会自动标记 verified，也不会证明点击、排名、收入或外部平台结果已经改善；自动附 proof 失败不会回滚成功导入。任务必须附后续 CSV/API/SQLite/import manifest/Traffic snapshot proof 才能 verified。导入 GSC、Semrush、URL Inspection、SERP、AI Visibility、GA4、日志或 PageSpeed 后，这块会重新读取本地 DB 并即时刷新。它只诊断、定位、创建数据管道待办和附输入 proof，不导入数据、不调用外部平台、不生成假指标。
- Workbench 有 `操作搜索`：输入 GSC、Semrush、任务、报告、外链、索引、矩阵等关键词，会列出匹配操作；回车或点击结果只会定位到原按钮，不会执行操作，也不会生成任何数据。
- Workbench 的操作按钮已经按工作流分组：`站点与系统`、`导入真实数据`、`关键词、排名与落地页`、`技术、内容与框架修复`、`竞品、权威与 AI 可见性`、`任务、验证与影响评估`、`报告、历史与备份`。这不是装饰分组，读屏会按这些区块读，行动中心的 `打开` 会定位到具体按钮。
- Workbench 里的 `PRD 覆盖中心` 会列出可分页读完的已闭环能力、对应 verifier 文件、最近运行证据、外部权限边界和不可自动化项目；它还会把 missing verifier、failed verifier、local permission、not_run 和外部依赖转成可分页读完的 `下一步行动`。点 `生成 PRD 覆盖任务` 会把这些行动项转成 `prd_coverage_setup` 任务，默认 proof=missing，进入任务队列、Job History 和 Verification Center；点 `附 verifier proof 到任务` 会把最近本地 verifier run 的匹配文件摘要附到对应 PRD 任务 proof，但不会自动标记 verified，也不会给外部依赖任务补 verifier proof。点 `附外部边界 proof` 会给 Google Request Indexing、Semrush paid export、OAuth callback、live issue connector、live code patch 这类外部依赖任务附一条 boundary decision proof，说明它是平台/权限/付费/人工审查边界；这只消除“没有记录决策”的 proof 缺口，不代表外部权限已解决、不代表 live automation 已启用、不代表 SEO 结果改善，也不会自动 verified。运行 Quick/Selected Verifiers 后，Workbench 也会自动尝试执行 verifier proof attach，并刷新任务队列、Verification Center 和 Change Log。必须附后续 verifier run id、PASS 结果、修复说明、权限重跑证据、外部 owner/permission 决策或 live connector 证据才能 verified。它不声称刚刚跑过测试，也不会把外部依赖、行动项或任务创建说成已自动化/已产生 SEO 结果。
- Overview 模块卡片，可跳转到对应详情页。
- P0/P1/P2/P3 修复清单。
- title、description、canonical、robots、X-Robots-Tag、H1、lang、hreflang、图片 alt、图片尺寸、链接、Schema、OG/Twitter Card 检查。
- 原始 HTML 抓取，辅助判断 SSR/CSR 风险和正文可见性。
- robots.txt 抓取，判断当前路径是否被阻断，并读取 `Sitemap:` 声明。
- sitemap 抓取，支持 sitemap index 的子 sitemap 抽查。
- canonical URL 抓取，检查 canonical 是否可访问、是否跳转。
- SERP 预览和 snippet 改写建议。
- 词频 Density 模块。
- Headings / Images / Links 页面标记：H 标签、缺 alt 图片、nofollow 链接。
- 本地审计历史。
- 本地工作台 API 入库。
- GSC / 第三方估算 CSV 导入。
- 真实 GSC 点击数据展示：当前页面和全站分开。
- 数据源体检：当前域名是否已配置 GSC SQLite、最新同步时间、Search Analytics 日期范围、行数、维度和失败原因。
- GSC 连接向导：点击 `连接本机 GSC` 后，Traffic 页会直接显示诊断检查、下一步、真实性边界和 `gsc-sources.json` 配置模板，同时复制一份文字说明，方便屏幕阅读器复核。
- 当前页修复项一键创建工作台任务：每条任务包含 URL、优先级、证据 ID、原因、做法和验证步骤。

## Workbench 怎么操作

Workbench 页面不要从下面几十个按钮开始读，先读顶部的 `下一步行动中心`，再用 `操作搜索` 快速定位按钮。行动中心会按真实 SEO 顺序给你 7 步：

1. 看本地 Workbench API 是否在线。
2. 看当前页有没有 P0 可索引问题。
3. 看真实 GSC clicks / impressions / CTR / average position 是否已经接入。
4. 导入 Semrush、Ahrefs、AI Visibility、SERP、GA4、Log、PageSpeed 等 CSV。
5. 构建关键词矩阵、内容 Brief 和落地页任务。
6. 刷新验证中心，给完成的任务补 proof。
7. 导入后续证据，构建 Business Impact 和 Outcome Validation。

每一条行动都有 `Ready`、`Needs data`、`Blocked` 或 `Done` 状态。点击行动里的 `打开` 后，插件会切到对应模块并把焦点放到具体控件，例如：

- 缺真实 GSC 数据时，定位到 `连接本机 GSC`。
- 需要导入 Semrush CSV 时，定位到 `导入 Semrush CSV`。
- 要构建关键词矩阵时，定位到 `构建关键词矩阵`。
- 要补验证时，定位到 `刷新验证`。
- 要估算业务影响时，定位到 `构建 Business Impact`。

行动中心也可以复制成文字版。复制内容会保留真实性规则：不编点击、曝光、CTR、排名、收入、转化；第三方访问量只能是 estimate；没有 proof 的任务最多是 `Done`，不能叫 `Verified`。

`操作搜索` 的用法：

- 输入 `GSC`：定位真实点击、Search Analytics、GSC 连接向导和配置相关操作。
- 输入 `Semrush`：定位 Semrush CSV 类型选择、导入、模板、预检确认。
- 输入 `任务`：定位任务队列、任务 CSV、任务报告、Issue dry run。
- 输入 `报告`：定位工作台报告、验证报告、Excel、PDF、打印 HTML。
- 输入 `外链` 或 `AI`：定位外链/AI、Backlink Intelligence、AI Visibility Intelligence。
- 输入 `索引`：定位 URL Inspection、URL Inventory、Sitemap Diagnostics、Site Audit。

搜索结果只做定位。它不会自动点击按钮，不会导入 CSV，不会刷新数据，也不会生成任务。这样做是为了让盲人用户和 SEO 小白可以快速找到功能，但所有真实数据动作仍然需要你明确触发。

Workbench 下方的操作区按工作流分组：

- `站点与系统`：保存站点、刷新站点、网页端提醒、Jobs、Change Log、计划、PRD 覆盖。
- `导入真实数据`：Semrush CSV 预检导入、SERP CSV、GA4/转化 CSV、Log CSV、PageSpeed/CrUX。
- `关键词、排名与落地页`：Keyword Intelligence、Position Tracking、关键词矩阵、结构词地图。
- `技术、内容与框架修复`：站点抓取、Site Audit、URL Inspection、URL Inventory、Sitemap Diagnostics、On Page Ideas、内容质量、Decay/Freshness、内链、框架模板、Patch Plan。
- `竞品、权威与 AI 可见性`：竞品策略、外链/AI、Backlink Intelligence、AI Visibility Intelligence、Entity/Brand、Agent Review。
- `任务、验证与影响评估`：任务队列、验证中心、Business Impact、Impact/Effort、Outcome Validation、外部 Issue dry run。
- `报告、历史与备份`：工作台报告、验证报告、Excel/PDF/打印 HTML、任务报告、Brief 报告、任务 CSV、DB 备份/恢复、SQLite 镜像、JSON、历史。

`Entity/Brand` 面板的检查行和 `Agent Review` 面板的 recommendations 都支持每页数量、上一页、下一页。Entity/Brand 只展示有证据的 schema、sameAs、profile、AI mention/citation；Agent Review 是证据合成层，只给策略建议，不生成原始 GSC、排名、外链、AI mention 或社媒事实。

`Local SEO` 已进入本地工作台、网页端按钮/面板和报告层：它检查真实配置过的城市/服务区域、NAP、LocalBusiness schema、城市/服务页、评论证据、map-pack/local SERP 证据和城市页重复风险。没有 Google Business Profile、Reviews、Maps 或本地排名证据时会显示 unavailable，不会编 GBP 状态或 map-pack 排名。

`International SEO` 已进入本地工作台、网页端按钮/面板和报告层：它检查站点 profile、crawl、page audit 和 sitemap 证据里的 locale、hreflang、return tags、x-default、localized canonical、localized sitemap、mixed language content、cross-locale duplicate risk 和 auto-redirect risk。它不会调用 Google 收录系统、geo SERP、翻译 API 或浏览器定位，也不会声称 Google 已经选择了正确语言版本；任务必须用后续 crawl/page/sitemap/profile proof 才能 verified。

## Traffic 模块怎么读

Traffic 页面现在分三层。

### 1. Data Source

先看数据源状态。这里会显示：

- 当前域名。
- 数据源是否已配置。
- GSC property。
- 本机 SQLite 路径。
- 最新同步时间。
- Search Analytics 日期范围。
- 行数。
- 维度，例如 `query,page`。
- 异常原因。

如果当前域名没有 Search Console / GA4 / 服务端日志权限，插件会明确显示不能展示真实点击，不会用 `0 Clicks` 或估算访问量冒充真实数据。

点击 `连接本机 GSC` 时，插件不会假装授权 Google；这个诊断动作本身不会创建 OAuth token。它会做三件事：

- 刷新当前域名的数据源诊断。
- 在 Traffic 页显示 `GSC Connection Guide`，列出哪些检查通过、缺哪一步、下一步怎么接 SQLite/CSV。
- 复制同一份文字版诊断，方便你粘贴给工程同事或保存到任务里。

Traffic 页还会显示 `Service Account Backend Sync` 面板：它读取 Workbench 后端的 service account key 配置状态，显示 key 是否可解析、账号邮箱、Google Cloud 项目、目标 property、推荐 SQLite、`--list-sites` 只读验证命令和 Search Analytics 同步命令。你可以在网页里粘贴一次本机 service account JSON 文件路径，点击 `保存 key 路径并解析`；Workbench 只保存这个本机路径到 `data/gsc-service-account-config.json`，不会保存 JSON 内容、私钥字段、key id 字段或 token。面板也能通过网页端按钮调用本机 Workbench 后端的固定诊断和同步流程，完成五种动作：一键跑 GSC 证据流、检查 Google API 网络、只读列出可见 GSC property、试运行 Search Analytics、同步真实 Search Analytics 到本机 SQLite。`一键跑 GSC 证据流` 会按顺序执行 Google API 网络检查、本机 key 解析、只读 list-sites 和 Search Analytics dry-run，失败就停在明确卡点并保存安全证据；默认不写 SQLite、不产生 clicks。这个面板不会在浏览器保存私钥，不会返回 access token，不会把 key 可解析或 Google API 网络可达说成 GSC 已授权/已同步；真实 clicks 仍然只在本机 SQLite 写入 Search Analytics 行后显示。

Traffic 页顶部还有 `GSC Clicks Troubleshooter` 四步排障阶梯，按顺序显示真实点击链路卡在哪里：本机 Workbench、Google API 网络、Service Account / GSC 权限、Search Analytics SQLite 入库。每一步都会用 `OK` / `BLOCKED` / `WAIT` 标出来，并给出下一步动作和对应按钮，例如刷新真实点击、检查 Google API 网络、只读列出 GSC Property、试运行 Search Analytics、同步到 SQLite。Google API 网络检查会保存为安全 readiness 诊断，重开插件后仍能看到最近一次结果；这个阶梯只解释卡点，不把网络、key、权限或配置诊断当成 GSC traffic proof。

`GSC Connection Guide` 和 `Service Account Backend Sync` 里有这些复制按钮：

- `复制 GSC 执行清单`：复制当前域名的诊断检查、下一步和真实性规则。
- `复制配置 JSON`：复制可粘贴到 `data/gsc-sources.json` 的配置片段。
- `复制 OAuth 安全接入包`：复制 readonly scope、SQLite 合约、实现 checklist、边界说明；它不会启动 Google OAuth，不会保存 refresh token/client secret，也不会声称已经有 clicks。
- `生成 OAuth 授权链接`：调用本机 `/api/gsc/oauth/start`，生成带 PKCE 的 Google consent URL 并复制给你；必须先配置 `SEO_COPILOT_GOOGLE_CLIENT_ID`、`SEO_COPILOT_GOOGLE_CLIENT_SECRET` 和 `SEO_COPILOT_SECRET_KEY`。这个动作只生成授权 URL，不代表 Google 已授权；只有 `/api/gsc/oauth/callback` 用真实 `code/state` 换 token 成功后，refresh token 才会加密写入 Secret Vault。
- `复制 Service Account 同步清单`：复制账号状态、权限/网络前置检查、`--list-sites` 验证命令、SQLite 同步命令和真实性边界；它不包含 private key material、private key id、access token、refresh token、cookie 或 client secret。
- `复制 Google API 网络诊断包`：复制最近一次 `lastNetworkCheck` 的 endpoint、状态、category、latency、下一步和 `curl -I` 手动检查命令；它只用于排查 VPN/代理/DNS/防火墙，不证明 GSC 权限或真实点击。
- `保存 key 路径并解析`：把本机 service account JSON 文件路径保存到 Workbench 本地配置，并解析出 service account 邮箱和 Google Cloud 项目；它不保存/复制 JSON 内容，不返回 private key 或 private key id，也不调用 Google API。保存成功只证明 key 文件能被本机后端读取。
- `一键跑 GSC 证据流`：调用本机 `/api/gsc/service-account/live-proof-run`，按顺序检查 Google API 网络、service account key、只读 list-sites、Search Analytics dry-run；任何一步失败都会显示 blockedAt、诊断 category、下一步和安全 evidence。默认不写 SQLite，所以 dry-run 通过也不等于真实 clicks 已经显示。
- `检查 Google API 网络`：调用本机 `/api/gsc/network-check`，只探测固定的 `oauth2.googleapis.com` 和 `searchconsole.googleapis.com` endpoint 是否可达；它不读取 service account key、不换 token、不调用 Search Analytics、不产生 clicks。若返回 `network_timeout` / `network_unreachable`，先修 VPN、代理、DNS、防火墙或 Google 访问，再验证权限。
- `只读列出 GSC Property`：从 Workbench 后端运行固定的 `scripts/sync-gsc-service-account.mjs --list-sites`，只证明网络和权限可见性，不写 SQLite，不产生 clicks。
- `只读列出 GSC Sitemap`：从 Workbench 后端运行固定的 `scripts/sync-gsc-service-account.mjs --list-sitemaps`，读取 Search Console 里的 sitemap submitted/download/error/warning 摘要；它不写 SQLite，不产生 clicks，也不等于页面已经索引。
- `试运行 Search Analytics`：用填写的 property/date range 发起 Search Analytics dry-run，不写 SQLite；如果失败会显示 `network_timeout`、`gsc_permission_denied`、`gsc_property_not_found` 等诊断。
- `同步到 SQLite`：只有在 property 和 SQLite 路径填写后才运行，成功后把真实 Search Analytics 行写入本机 SQLite，并保存 host/property/db 映射；失败结果只作为诊断，不会显示成流量。
- `生成 GSC 设置任务`：把当前 readiness 卡点转成 Workbench 任务，例如配置 key 路径、修 Google API 网络、验证 GSC property 权限、同步 Search Analytics SQLite。任务来源是 `gsc_readiness_setup`，默认 proof=missing；创建任务不代表 GSC 已连上，不代表 clicks 已存在，也不会把任务标成 verified。

每次网页端运行都会保存一条安全的 GSC readiness snapshot。重新打开插件或刷新 Traffic 页时，`Service Account Backend Sync` 会显示同一域名最近一次运行的 mode、property、row count、diagnostic stage/category、endpoint，以及安全 context：key 是否已解析、service account 邮箱、Google Cloud project。这个 context 不含 key 路径、私钥或 token，用来区分“key 已解析但 Google OAuth 网络失败”“GSC property 权限不足”“property 拼写不匹配”。本地 key path 配置文件只用于后端读取凭据，不会进入复制包、报告或任务 proof。这个历史诊断只用于排障，不会被 Data Readiness 当作 GSC traffic，也不会让任务自动变成 verified。

向导里也有 `保存并重新诊断` 表单。它只会把当前域名的 `host`、`GSC property`、本机 SQLite 路径和 `source label` 写入本地 `gsc-sources.json`，然后重新检查文件是否存在、是否有 Search Analytics 行、是否包含 `query,page` 维度。它不会保存 Google OAuth refresh token、access token、client secret、cookie 或 authorization header。保存配置也不等于已经有真实 clicks；只有真实 SQLite/CSV 数据存在后，插件才会显示 clicks。

OAuth start/callback 是单独的本机后端流程，不在 Chrome popup 里保存 token。`/api/gsc/oauth/start` 只创建短期 state、PKCE verifier 和 Google consent URL；`/api/gsc/oauth/callback` 校验 state 后才向 Google token endpoint 换 token，成功后只把 refresh token 存进加密 Secret Vault。失败会显示 `token_exchange`、`network_unreachable`、`missing_refresh_token`、`oauth_callback_failed` 等诊断。OAuth 成功只证明授权 token 已安全保存，不证明 Search Analytics 已同步；仍需后续同步写入 SQLite 后才显示真实 clicks。

读表格时注意：

- `—` 表示这个字段没有真实数据，或者 CSV / SQLite 没有提供这个字段。
- `0` 表示数据源明确给出了真实零值，例如 GSC 里该 query 的 clicks 是 0。
- 汇总 totals 可以把空值按 0 参与数学计算，但行级 query/page 表格不会把空字段显示成 0。
- 当前页面 Queries、全站 Top Queries、全站 Top Pages、Estimated Top Keywords 和 Traffic Opportunities 都有每页数量、上一页、下一页控件。数据很多时可以完整翻完；插件不会只展示前几条就假装完成分析。

### 2. 当前页面 GSC 数据

这是当前 URL 的页面级 Search Analytics 数据。指标包括：

- Clicks。
- Impressions。
- CTR。
- Avg Position。
- 当前页面 Top Queries。
- 当前页面趋势。

当前页面 query 表只展示当前 URL 命中的真实 GSC `query,page` 行，不会把全站 query 冒充成当前页面点击。

如果全站有 GSC 数据，但当前 URL 没有命中 query/page 行，会显示：

```txt
当前 URL 暂无页面级 GSC 数据
```

这通常意味着页面还没有展示、canonical URL 不一致，或者 GSC 同步维度没有覆盖当前页面。

### 3. 全站 GSC 汇总

这是当前域名的全站 Search Analytics 汇总。它和当前页面数据分开展示，避免把全站点击误当成当前页面点击。

指标包括：

- Site Clicks。
- Site Impressions。
- Site CTR。
- Site Avg Position。
- 全站 Top Queries。
- 全站 Top Pages。
- 全站趋势。

全站 Top Queries 和 Top Pages 支持分页读完整快照，用来找高曝光弱承接页、低 CTR query 和需要单独落地页承接的机会。

### 4. Traffic Opportunities

导入或读取到真实 GSC Search Analytics 后，插件会用 query/page 行自动计算：

- `CTR opportunity`：高曝光、排名靠前但 CTR 低于预期的词。
- `Ranking opportunity`：已有曝光、排名在 5-20 名附近，适合通过内容深度和内链推进的词。
- `Cannibalization risk`：同一个 query 被多个页面同时承接，可能发生关键词蚕食。

这里的机会只来自 verified GSC rows，不会使用 Similarweb / Semrush / Ahrefs 的估算访问量造任务。点击 `生成 Traffic 任务` 后，会把这些机会写入统一任务队列；任务仍然需要 14/28 天后的 GSC/Search Analytics proof 才能标记为 `verified`。

机会列表也支持分页。GSC impressions、CTR 与 average position 只形成分层调查线索；通用 position-to-CTR 曲线明确标为 `generic_unvalidated_prior` 和 `local_heuristic`，当前不会推导 expected/lost clicks、转化、收入或优先级。只有未来引入站点/查询分层、版本化、带校准与区间的模型时，才可单独输出预测，并且仍不能把预测当作实际点击或因果结果。

## Issues 模块怎么用

Issues 页面有三个核心按钮：

- `创建工作台任务`：把当前页的 P0/P1/P2/P3 修复项真实发送到本地 workbench API 的 `/api/tasks/create-from-page`。
- `复制修复清单`：只复制文本，不入库。
- `复制完整报告`：复制当前页报告。

复制报告、修复清单、JSON、工作台报告、任务 CSV、关键词矩阵 CSV、Excel XML、PDF base64 或打印 HTML 前，插件都会先打开网页内的敏感数据确认面板。面板会说明导出可能包含 URL、标题描述、任务 proof、GSC/CSV 指标、竞品 URL、关键词排名、内部文件名或 patch plan 摘要。用户取消时不会复制任何内容，确认前也不会写入剪贴板。

任务创建成功后，任务默认是 `todo`，不是 `done`。每条任务会带：

- 当前 URL。
- evidenceId。
- priority。
- title。
- why。
- how。
- verificationSteps。
- proof 状态。

proof 默认是 `missing`，意思是修复完成后还需要重新审计、截图或 GSC/Search Analytics 复查。插件不会把“创建任务”伪装成“已经修好”。

## 真实 GSC 数据源配置

本插件当前读取本机 SQLite 数据源。配置文件在：

```txt
/Users/mac/Documents/seo/seo-beginner-extension/data/gsc-sources.json
```

示例：

```json
{
  "sites": [
    {
      "host": "alphane.ai",
      "property": "sc-domain:alphane.ai",
      "db": "/Users/mac/.openclaw/workspace/output/seo-sites/alphane/gsc.sqlite",
      "sourceLabel": "GSC Search Analytics · local SQLite"
    }
  ]
}
```

要让新网站显示真实点击，需要满足：

1. 你拥有该网站的 GSC 权限，或者拥有 GA4 / 服务端日志。
2. 已经把 Search Analytics 数据同步到本机 SQLite。
3. 在 `gsc-sources.json` 中添加该 host、property 和 db 路径。
4. 启动 `workbench-api.mjs`。
5. 在插件里点击 `刷新真实点击`。

点击 `连接本机 GSC` 会复制当前域名的诊断清单和配置模板。诊断会检查：

- `gsc-sources.json` 是否存在。
- 当前 host 是否有 mapping。
- 本机 SQLite 文件是否存在。
- SQLite schema 是否有 Search Analytics rows。
- 是否有 `query,page` 维度。
- 下一步应该补配置、重新同步，还是直接刷新真实点击。

这个诊断不会执行 Google OAuth，不会请求索引，也不会编造 clicks、impressions、CTR 或 average position。

### 用 service account key 拉取 GSC

如果你手里的是 Google service account JSON key，它可以用于后端同步 Search Console Search Analytics，但它不是浏览器 OAuth refresh token。必须先满足三件事：

1. 把 service account 邮箱添加到目标网站的 Google Search Console property。
2. 在 Google Cloud project 里启用 Search Console API。
3. 本机网络能访问 `oauth2.googleapis.com` 和 `searchconsole.googleapis.com`。

你可以在 Traffic 页直接点网页按钮，也可以用命令行。网页端最简单的顺序是：

1. 在 `Service Account Backend Sync` 里把本机 JSON key 文件路径粘到 `Service account key 文件路径`。
2. 点 `保存 key 路径并解析`，确认能看到 service account 邮箱和 Google Cloud 项目。
3. 点 `检查 Google API 网络`。如果 Google API 超时，先处理代理/VPN/DNS。
4. 点 `只读列出 GSC Property`，确认能看到目标 property。
5. 点 `试运行 Search Analytics`。
6. 点 `同步到 SQLite`，成功后再点 `刷新真实点击`。
7. 如果中间任何一步卡住，点 `生成 GSC 设置任务`，把卡点写入任务队列；修完后仍要附上 network/list-sites/dry-run/sync 或 SQLite Search Analytics rows 作为 proof。

命令行同步命令：

```bash
cd /Users/mac/Documents/seo/seo-beginner-extension
node scripts/sync-gsc-service-account.mjs \
  --key /secure/path/service-account.json \
  --property sc-domain:alphane.ai \
  --db /Users/mac/.openclaw/workspace/output/seo-sites/alphane/gsc.sqlite \
  --start 2026-05-01 \
  --end 2026-06-15 \
  --timeout-ms 60000
```

先确认这个 service account 能看到哪些 GSC property：

```bash
node scripts/sync-gsc-service-account.mjs \
  --key /secure/path/service-account.json \
  --list-sites \
  --timeout-ms 60000
```

脚本只使用 `https://www.googleapis.com/auth/webmasters.readonly`。它会把真实 `query,page,country,device,date,clicks,impressions,ctr,position` 写入本机 SQLite 的 `keyword_observations` / `data_source_runs` 表。它不会打印私钥或 access token，不会保存 refresh token，不会调用 Request Indexing，也不会编造点击。

如果失败，脚本会输出结构化 `diagnostic`，用来区分下一步：

- `network_timeout` / `network_unreachable`：先修本机网络、VPN、代理或 DNS，确认能访问 `oauth2.googleapis.com` 和 `searchconsole.googleapis.com`。
- `token_exchange_failed`：检查 key 是否仍有效、Google Cloud 项目是否启用 Search Console API、本机时间是否异常。
- `gsc_permission_denied` / `gsc_property_not_found`：把 service account 邮箱加入正确的 GSC property，并用 `--list-sites` 返回的 `siteUrl` 作为 `--property`。

同步完成后，网页端会自动刷新本机 GSC 诊断和 Traffic 面板；命令行同步时，确认 `data/gsc-sources.json` 里的 `host`、`property`、`db` 指向同一个 SQLite，然后在插件里点 `刷新真实点击`。

## CSV 导入

### GSC Search Analytics CSV

字段：

```csv
query,page,clicks,impressions,ctr,position,country,device,date
search query,https://example.com/page,,,,,,YYYY-MM-DD
```

这是第一方搜索表现数据，可以用于真实 clicks、impressions、CTR、position。空值不是 0；只填 GSC Search Analytics 真实导出的指标。

### 第三方估算 CSV

字段：

```csv
host,monthly_visits,bounce_rate,pages_per_visit,visit_duration,global_rank,country_rank,country,domain_created_at,domain_expires_at,domain_age_years,source,captured_at,direct,search,referrals,social,display_ads,mail,other,top_keywords
example.com,,,,,,,,,,,similarweb_or_semrush_import,,,,,,,,,"keyword:estimated_traffic:volume:cpc"
```

这是估算数据，不等于真实 GSC 点击。空值不是 0；只有从 Similarweb、Semrush、Ahrefs 或你自己的估算文件拿到对应值时才填写。

### SEMrush CSV

本地 workbench API 已经有专门解析器，支持这些 kind：

- `keyword_overview`
- `keyword_magic`
- `keyword_gap`
- `position_tracking`
- `on_page_ideas`
- `backlink_analytics`
- `backlink_audit`
- `ai_visibility`

字段要求：

```txt
keyword_overview: Keyword, Volume, KD, Intent, CPC, Trend, SERP Features
keyword_magic: Keyword, Volume, KD, Intent, CPC, Com., Results, Trend, Group
position_tracking: Keyword, Position, Previous, Difference, URL, SERP Features
keyword_gap: Keyword, Volume, KD, Intent, My Position, My URL, Competitor, Competitor Position, Competitor URL
on_page_ideas: Page, Idea Type, Idea, Priority, Difficulty
backlink_analytics: Source URL, Target URL, Anchor, Authority, First Seen, Last Seen
backlink_audit: Source URL, Target URL, Anchor, Toxic Score, Category, Action
ai_visibility: Prompt, Platform, Model, Model Version, Locale, Region, Captured At, Sample ID, Answer Text, Answer Complete, Mentioned Brand, Competitors Mentioned, Citation URLs
```

插件 UI 导入：

1. 打开任意网站页面。
2. 打开 `SEO Copilot`。
3. 进入 `Workbench`。
4. 在下拉框选择 CSV 类型，例如 `Keyword Magic`。
5. 点击 `导入 Semrush CSV`，选择对应 CSV 文件。
6. 导入成功后，点击 `构建关键词矩阵`。
7. 点击 `构建结构词地图`，查看反复出现的长尾结构、topic cluster 和缺承接页结构。
8. 查看 `关键词矩阵`、`结构词地图`、`内容 Brief` 和 `任务队列`。

如果 CSV 缺少必需列，例如没有 `Keyword`，插件会显示导入失败，workbench API 不会写入正式数据。

导入失败时，Workbench 会保留一个 `最近导入诊断` 面板。它会用读屏友好的文字说明：

- CSV 一共读到多少行，接受多少行。
- 哪些行是模板或占位数据，例如 `search query`、`your prompt`、`https://example.com/page`。
- 缺少哪些必需列。
- 下一步应该从 GSC、Semrush/Ahrefs、GA4、Site Audit 或 AI Visibility 里导出什么真实字段。

这个面板有 `复制诊断` 和 `清空` 按钮，也可以在 Workbench 的 `操作搜索` 里搜 `导入诊断`、`CSV`、`缺列`、`模板` 直接定位。模板/占位行和错误/警告明细支持每页数量、上一页、下一页，可以在页面内分页读完整错误清单，不只看前几条。最近一次诊断会安全保存在 Chrome 本地 storage，关闭再打开插件仍可回看；只保存净化后的诊断摘要，例如行数、缺列、模板/占位说明、错误/警告和下一步，并会 redacted token、authorization、cookie、private key、private key id 等敏感字段；不保存上传 CSV 原文、OAuth token、API token、cookie 或私钥。成功导入后旧诊断会被清空，避免把旧错误当成当前状态。诊断只解释为什么没入库，不会生成假点击、假排名或假外链。

`Semrush CSV 导入` 面板现在也是证据账本：它会列出所有已入库 import 的 type、site、host、rows、source 和 imported time，并支持每页数量、上一页、下一页。这里可以完整翻完导入历史，用来确认是哪一批 CSV 产生了关键词矩阵、竞品策略、外链或 AI Visibility 任务。Import 记录只证明 CSV 已解析入库，不证明排名、点击、外链或 AI mention 已改善。

外链和 AI Visibility 也走同一个导入入口：

- `backlink_analytics` 会统计 referring domains、Authority、竞品链接机会，并在构建矩阵时生成 outreach/机会任务。
- `backlink_audit` 会识别 toxic score、remove/disavow 候选，并生成外链风险任务。
- `ai_visibility` 会识别 prompt mention gap、citation gap、竞品被提及情况，并生成 AI visibility 内容任务。

这些任务同样要求 proof。外链任务需要来源 URL 检查、移除/拒绝/外联证据；AI visibility 任务需要后续同 prompt 复测或内容发布证据。

### Keyword Intelligence

`构建 Keyword Intelligence` 会从已导入的 `Keyword Overview` 和 `Keyword Magic` CSV 生成关键词资产台账。它回答：

- 哪些词是 landing page 机会。
- 哪些词是 FAQ / question 机会。
- 哪些 modifier 反复出现。
- 哪些 SERP features 出现在导入 CSV 中。
- 哪些 trend 字段显示上升/下降。
- 哪些关键词应生成内容任务。

Workbench UI 操作：

1. 在下拉框选择 `Keyword Overview` 或 `Keyword Magic`。
2. 点击 `导入 Semrush CSV`。
3. 点击 `构建 Keyword Intelligence`。
4. 点击 `刷新 Keyword Intelligence`。
5. 查看 `Keyword Opportunity Queue`、`Questions / FAQ`、`Modifier Clusters`、`SERP Features`。

边界：

- 这个模块只使用导入的 Keyword Overview / Keyword Magic CSV。
- 不实时抓 Google。
- 不实时调用 Semrush。
- 不编 volume、KD、SERP features、trend 或 question counts。
- 生成任务后仍需要页面审计、GSC、Position Tracking 或 crawl proof 才能 `Verified`。

### SERP Snapshot Viewer

`导入 SERP Evidence CSV` 后，Workbench 会显示 `SERP Snapshot Viewer`。它用于检查导入 SERP 行，而不是实时抓 Google。

可操作能力：

- 搜索 query、PAA 问题、SERP feature、AI Overview、论坛/视频信号、竞品 URL 和 recommended action。
- 选择每页 12 / 25 / 50 / 100 行。
- 用上一页 / 下一页读完全部导入行，不再只看前几条。
- 把 SERP features、PAA、竞品 URL 补进 Content Brief 和相关任务。

真实性边界：

- 不实时抓 Google。
- 不伪造排名。
- 不伪造 SERP feature。
- 导入 CSV 没有的竞品 URL、PAA、AI Overview 不会被补出来。

### Conversion / UX Insights

`导入 GA4/转化 CSV` 后，Workbench 会显示真实的页面级 sessions、conversions、CVR、revenue/value 字段，并生成高流量无转化、低互动、SEO 流量无转化等任务。

可操作能力：

- 查看全站汇总：sessions、conversions、CVR、生成任务数。
- 查看每个 landing page 的 sessions、conversions、CVR 和 opportunity type。
- 选择每页 12 / 25 / 50 / 100 行。
- 用上一页 / 下一页读完全部导入行。
- 优先修复卡会列出最需要处理的转化缺口和推荐动作。

真实性边界：

- 只使用 GA4、产品埋点、服务端日志或你手动导入 CSV 里的真实字段。
- 没有导入 sessions、conversions、revenue/value 时保持不可用。
- 不把缺失数据补成 `0`。
- 不估算 revenue 或 uplift。
- 任务必须用后续 analytics snapshot 才能标记为 `Verified`。

### Log Analysis

`导入 Log CSV` 后，Workbench 会显示服务器/CDN 日志里的 Googlebot 抓取证据，用来发现 4xx、5xx、重定向浪费和可接受噪音。

可操作能力：

- 查看 Googlebot hits、Googlebot errors、Googlebot redirects、accepted noise ratio。
- 查看每一行日志的 URL、HTTP status、bot family、issue type 和是否 accepted。
- 选择每页 12 / 25 / 50 / 100 行。
- 用上一页 / 下一页读完全部导入日志行。
- Googlebot 抓取问题卡会基于全部导入行提取，不只看当前页。

真实性边界：

- 只解析你导入的服务器/CDN 日志 CSV。
- 只有 user-agent 或 bot 字段明确是 Googlebot 时，才算 Googlebot 抓取证据。
- `chats`、`journey`、静态资源、API 等可接受噪音不会生成 SEO 修复任务。
- 不推断 Googlebot 抓过某个 URL。
- `Verified` 必须用后续日志、crawl 或 live URL proof。

### Internal Link Graph

`构建内链图谱` 会用最近一次 Site Audit / Crawl 的真实页面和链接证据，生成 source-target 内链图谱，找孤儿页、深层页、弱入口页，并生成 hub-spoke 内链任务。

可操作能力：

- 查看 page count、edge count、orphan pages、deep pages、weak pages 和任务数。
- `内链推荐` 表显示 priority、source URL、target URL、anchor 和 reason。
- `弱入口目标页` 列出 orphan/deep/weak 页面及 inlinks/outlinks/depth。
- 内链推荐和弱入口页面分别支持每页 12 / 25 / 50 / 100 行。
- 用推荐上一页 / 推荐下一页、弱页上一页 / 弱页下一页读完全部图谱行。

真实性边界：

- 只使用已抓取或导入的 Site Audit / Crawl link evidence。
- 没有抓取证据时不会猜 source-target 链接。
- 生成的内链任务必须在后续 crawl / graph snapshot 中看到新 source-target edge，才能标记 `Verified`。

### PageSpeed / Core Web Vitals

`导入 PageSpeed / CrUX` 支持 PageSpeed Insights JSON、CrUX CSV、Lighthouse 或一方性能导出，用于生成 LCP、INP、CLS、TTFB 等性能任务。

可操作能力：

- 查看 Good / Needs improvement / Poor / Tasks 汇总。
- 查看每个 URL 的 CWV verdict、LCP、INP、CLS 和 opportunities。
- 选择每页 12 / 25 / 50 / 100 行。
- 用上一页 / 下一页读完全部 PageSpeed / Core Web Vitals 导入行。

真实性边界：

- 只展示导入的 PSI、CrUX、Lighthouse 或一方性能数据。
- 插件当前页面采到的 LCP 只是浏览器会话信号，不是 CrUX field data。
- 空 LCP / INP / CLS / TTFB 保持 unavailable，不会补 0。
- `Verified` 必须用后续 PSI / CrUX / Lighthouse / 一方性能快照复核。

### Content Quality

`运行内容质量评分` 会用已保存的页面审计和 Site Audit / Crawl 证据，对页面做 Helpful Content、原创证据、意图满足、品牌信任、模板重复、更新信号等评分，并生成 rewrite / merge / noindex review 候选任务。

可操作能力：

- 查看平均质量分、高风险页面、中风险页面和生成任务数。
- 查看每个页面的 score、risk、URL 和 top gaps。
- 选择每页 12 / 25 / 50 / 100 行。
- 用上一页 / 下一页读完全部 Content Quality 行。

真实性边界：

- 只使用已抓取/已审计证据。
- 不引用或冒充任何 SEO 专家本人。
- 低分只是 rewrite、merge 或 noindex review 候选，不是自动发布/删除决定。
- `Verified` 必须用后续页面审计、crawl 和可用时的 GSC/Search Analytics 复查。

### Keyword Structure Map

`构建结构词地图` 会从已经导入的 `Keyword Magic`、`Keyword Overview`、`Keyword Gap`、`Position Tracking` 行里生成结构化关键词地图。它回答：

- 哪些 modifier / pattern 反复出现，例如 `alternative`、`best/top`、`slow burn`、`story driven`、`roleplay`、`character/oc`。
- 哪些 topic cluster 有足够关键词和搜索量。
- 哪些结构里竞品有承接 URL，但我方导入数据里没有 owned landing page。
- 哪些结构应该做 hub page、spoke page、重写旧页或继续观察。

它不会实时抓 Google，也不会编搜索量、KD、排名或竞品 URL。所有数字和 URL 都来自你导入的 CSV。没有导入 `Keyword Gap` 时，竞品 URL 证据会为空；没有导入 `Position Tracking` 时，排名证据会为空。

Workbench UI 操作：

1. 先导入 `Keyword Magic` 或 `Keyword Overview`。
2. 如果要看“竞品承接了哪些词、在哪个位置”，再导入 `Keyword Gap`。
3. 如果要看“我已经 rank 哪些词、哪些掉了”，再导入 `Position Tracking`。
4. 点击 `构建结构词地图`。
5. 查看 `缺承接页结构`、`Top 长尾结构`、`Topic Clusters`。
6. 结构任务会进入任务队列，仍然需要后续页面审计、GSC 或 Position Tracking proof 才能 `Verified`。

接口：

```bash
curl -sS -X POST http://127.0.0.1:4312/api/keyword-structure-map/build \
  -H 'content-type: application/json' \
  -H 'x-seo-copilot-token: seo-copilot-local-dev-token' \
  --data '{"site":"alphane","host":"alphane.ai"}'
```

```bash
curl -sS 'http://127.0.0.1:4312/api/keyword-structure-map/latest?host=alphane.ai' \
  -H 'x-seo-copilot-token: seo-copilot-local-dev-token'
```

导入 API：

```bash
curl -sS -X POST http://127.0.0.1:4312/api/semrush/import \
  -H 'content-type: application/json' \
  -H 'x-seo-copilot-token: seo-copilot-local-dev-token' \
  --data '{"kind":"keyword_magic","site":"alphane","host":"alphane.ai","csv":"Keyword,Volume,KD,Intent,CPC\nsearch keyword,,,,\n"}'
```

上面的 API 示例只演示字段格式；空值不是 0。请把 `search keyword` 和空指标替换成你合法导出的 Semrush/Ahrefs CSV 内容。

查询导入：

```bash
curl -sS 'http://127.0.0.1:4312/api/semrush/imports?kind=keyword_magic&host=alphane.ai' \
  -H 'x-seo-copilot-token: seo-copilot-local-dev-token'
```

如果 CSV 缺少必需列，例如没有 `Keyword`，API 会返回 `422`，不会写入正式数据。

### Keyword Matrix / Brief / Page Ownership Review

导入 Keyword Magic / Position Tracking / Keyword Gap 后，可以构建关键词矩阵：

```bash
curl -sS -X POST http://127.0.0.1:4312/api/keyword-matrix/build \
  -H 'content-type: application/json' \
  -H 'x-seo-copilot-token: seo-copilot-local-dev-token' \
  --data '{"site":"alphane","host":"alphane.ai"}'
```

构建后会生成：

- `keywordMatrices`：关键词、volume、KD、intent、当前排名、竞品排名、我的承接页、竞品承接页、action。
- `contentBriefs`：证据复核壳；title、H1、大纲、FAQ、Schema 和内链默认为空，分别等待页面角色、用户意图、可见内容、官方资格、源句和 UI placement 证据，并仍需 UX Guard/批准。
- `tasks`：`page_ownership_review`、`review_existing_page`、`review_ranking_change`；只有站点明确允许新页且意图、SERP 形态、页面归属、重复覆盖和业务批准全部通过时，才可能产生 `new_page_proposal`，仍不会自动创建或发布页面。

插件里的 `关键词矩阵` 面板支持直接筛选：

- `Action`：只看 `page_ownership_review`、`review_existing_page`、`review_ranking_change`、完整 gate 后的 `new_page_proposal` 或 `keep`。
- `Intent`：按 informational / commercial / transactional 等搜索意图过滤。
- `Min Vol.`：只看搜索量达到阈值的词。
- `Max KD`：只看难度低于阈值的词。
- `Include / Exclude`：按关键词、modifier、group 包含或排除某个词根。
- `Sort / Dir`：按 priorityScore、volume、KD、当前排名、竞品排名或关键词排序。
- `Rows`：设置每页 10、25、50 或 100 行。
- 列开关：隐藏或显示 Keyword、Action、Intent、Volume、KD、Rank、竞品页等列。
- `复制矩阵 CSV`：复制当前筛选后的矩阵，空值保持为空，不会用 0 冒充未知。
- 行级 `Evidence`：展开该关键词的来源、搜索量、KD、当前排名、竞品排名、我的承接页和竞品承接页证据。

筛选后面板会显示命中数量和筛选后总搜索量，用于找 page-ownership review 候选；vendor volume/KD 和竞品 URL 不证明一定需要新页面。

`复制 Brief 报告` 会导出 Markdown 证据复核稿，包含：

- target URL、intent、page type 和页面归属状态。
- title、heading、FAQ、schema、内链各自的适用性 gate；未通过时保持 `not selected`，不会用固定模板补齐。
- 竞品 URL 证据，只有 CSV 里真实导入了 competitor URL 才显示。
- 批准与验证步骤：可见改动先过桌面/移动 UX Guard，应用和发布分别批准，后续 GSC/Position Tracking 只按证据输出 observed/uncertain 等结果。

查询最新矩阵：

```bash
curl -sS 'http://127.0.0.1:4312/api/keyword-matrix/latest?host=alphane.ai' \
  -H 'x-seo-copilot-token: seo-copilot-local-dev-token'
```

查询 brief：

```bash
curl -sS 'http://127.0.0.1:4312/api/content-briefs?host=alphane.ai' \
  -H 'x-seo-copilot-token: seo-copilot-local-dev-token'
```

这里的任务同样不会自动标记完成。发布页面或改写页面后，需要用页面审计、GSC、Position Tracking 复查。

## 本地工作台 API

启动：

```bash
cd /Users/mac/Documents/seo/seo-beginner-extension
SEO_COPILOT_PORT=4312 node workbench-api.mjs
```

主要接口：

```txt
GET  /api/health
GET  /api/capabilities
GET  /api/security/status
POST /api/privacy/site-data/delete-plan
POST /api/privacy/site-data/delete
GET  /api/data-sources
GET  /api/gsc/setup-guide
GET  /api/sites
POST /api/sites
POST /api/sites/match
GET  /api/alerts
POST /api/alerts/generate
PATCH /api/alerts/:id
GET  /api/traffic
POST /api/traffic
GET  /api/traffic-estimates
POST /api/traffic-estimates
GET  /api/site-audits
POST /api/site-audits
POST /api/site-crawl
GET  /api/javascript-render-snapshots
GET  /api/url-inspections
POST /api/url-inspections/import
POST /api/url-inventory/build
GET  /api/url-inventory/latest
POST /api/sitemap-diagnostics/build
GET  /api/sitemap-diagnostics/latest
GET  /api/reports/workbench
GET  /api/reports/workbench/export
GET  /api/reports/tasks
GET  /api/reports/content-briefs
GET  /api/external-issues/config
POST /api/external-issues/dry-run
GET  /api/tasks
POST /api/tasks/create-from-page
POST /api/tasks/create-from-traffic-insights
PATCH /api/tasks/:id
GET  /api/framework-patch-plan
POST /api/framework-patch-plan/build
GET  /api/semrush/imports
POST /api/semrush/import
POST /api/keyword-matrix/build
GET  /api/keyword-matrix/latest
GET  /api/content-briefs
GET  /api/authority-visibility
GET  /api/competitor-strategy
GET  /api/traffic-insights
POST /api/pages/capture
GET  /api/snapshots/page
GET  /api/page-audits
POST /api/page-audits
POST /api/page-audits/:id/screenshot
```

`/api/pages/capture` 是插件发送当前页 DOM/SEO 证据的正式入口；它会写入本地 DB 和 Change Log。`/api/snapshots/page` 按 `url`、`host`、`evidenceId` 读取本地历史快照。`/api/page-audits` 保留为兼容入口和列表读取，不会抓 Google，也不会推断点击、排名或索引。

`POST /api/site-crawl` 支持 `renderJavaScript=true`。启用后会用本机 Chrome/Chromium 对目标 URL 做真实 headless 导航并采集执行 JavaScript 后的 DOM；每页保存浏览器名称/版本/可执行路径、开始/结束时间、超时、raw HTML hash、rendered DOM hash、raw/rendered title/canonical/H1/正文/链接/Schema 数量、直接观察到的 console/page error、覆盖率和失败原因。`GET /api/javascript-render-snapshots` 可读取这些本地证据快照。

生产抓取只接受无 userinfo 的 HTTP(S) URL，并对入口、每个 HTTP 重定向和 sitemap 子节点执行网络目标策略；localhost、回环、私网、链路本地、云 metadata、保留和混合公私 DNS 目标默认阻断。私网例外只能来自后端精确 host allowlist，不能由请求 body 自行开启。策略拒绝或 DNS 证据不足会保存为 `blocked` / `needs_data`，不会把未请求的资源写成页面 SEO 缺陷。浏览器的 main document、redirect、iframe、script、stylesheet、XHR 和 fetch 通过 CDP request interception 逐请求复核；阻断或无法判定的关键资源会把 capture 降为 partial/unavailable。浏览器子资源隔离仍必须以本轮 CDP 网络策略 verifier 的实际结果为准，不能只凭入口 URL 校验宣称完整隔离。

当前仍有一个明确的网络安全限制：DNS 策略会检查本次解析得到的全部地址，但 raw fetch 和 Chrome 的实际 socket 尚未固定到刚验证过的 IP。检查与连接之间仍存在 DNS rebinding 的时间差，因此本版本不能宣称完整关闭 SSRF/DNS rebinding。用于不受信任 URL 的服务端部署应再加网络命名空间/防火墙隔离或实现 validated-IP connection pinning；在此之前，`blocked`、`needs_data` 和 allowlist 只代表已实现的策略边界。

`GET /api/site-audits`、`POST /api/site-crawl`、Workflow Tree、Workbench 报告和 `/api/capabilities` 共用逐页 `renderingEvidenceTruth` 校验。只有 request、capture state、raw/rendered SHA-256、浏览器名称/版本、有序时间、最终 URL、成功 main-document response、snapshot、comparison 和 aggregate 计数相互一致，才允许输出受限的 `candidate_pass` / `verified_by_saved_capture`。遗留记录、aggregate-only 标签、partial、失败或缺字段记录均保持 `needs_data` / `partial` / `unavailable`，不会成为零差异、健康或已验证。

渲染状态只有 `available`、`partial`、`unavailable`。Chrome 不存在、导航超时、DOM 不可用或范围不完整时，未测量字段保持 `null`，不会补零、不会生成健康结论，也不会创建自动修复任务。raw/rendered 差异只能叫 `observed_render_delta`；它不证明 Google 无法渲染、无法索引、排名受损或修复会增加流量。

### Site Profile / 竞品配置

点击 `保存当前站点` 会把当前域名保存成 Site Profile。Profile 用于多网站隔离，后续 CSV、任务、报告和框架模板都会按 host 过滤，避免不同网站串数据。

站点 Profile 面板会显示当前站点的竞品数量。PRD 建议每个站点配置 3-5 个核心竞品。

在 `核心竞品域名，逗号分隔` 输入框里填写竞品域名，然后点击 `设置竞品` 保存到当前站点 Profile，例如：

```txt
character.ai, janitorai.com, crushon.ai
```

这个输入框支持键盘和读屏操作，会自动去重，并排除当前站点自己的域名。它只更新当前站点 Profile，不会抓取竞品真实点击。竞品排名、承接 URL、外链和 AI mention 仍然必须来自合法导入的 CSV / SERP evidence。

站点 Profile 列表支持每页数量、上一页、下一页，可以完整翻完所有已保存网站。这个列表只证明站点配置存在；不代表对应站点已经有 GSC、Semrush、竞品或外链数据。

点击 `复制站点/竞品配置` 会复制：

- 当前站点 host、framework、locale、GSC property、sitemap。
- 已配置竞品列表和数量。
- 竞品追踪 checklist：Keyword Gap、SERP Evidence、Backlink、AI Visibility、刷新 Competitor Strategy。
- 真实性规则：没有竞品 GSC/GA4/log 权限时不能显示竞品真实点击；竞品排名和 URL 必须来自导入 CSV/SERP 证据。

默认 token：

```txt
seo-copilot-local-dev-token
```

当前版本是本机开发工具，API 只监听 `127.0.0.1`。如果要长期使用，建议后续改成随机 token 或 Chrome extension native messaging。

### Workbench 连接设置 / Pairing

Workbench 页顶部现在有 `Workbench 连接设置` 卡片。它用来配置插件连接本机 API 的地址和 token：

- `本机 API 地址`：必须是 `http://127.0.0.1:4312/api`、`http://localhost:4312/api` 或 `http://[::1]:4312/api` 这种 localhost 地址，并且必须以 `/api` 结尾。
- `API token`：留空表示不修改已保存 token；重新输入会覆盖本机保存的 token；点击 `恢复默认开发设置` 会回到 `seo-copilot-local-dev-token`。
- `测试连接`：会用当前保存的地址和 token POST `/api/pair`，再读取安全状态；服务端会在 Change Log 里记录一次 `local_pairing checked`。这只证明插件能用当前 token 访问本机 Workbench，不会导入数据、不会调用 Google、不会生成假点击。

长期使用建议先用随机 token 启动本地 API：

```bash
SEO_COPILOT_TOKEN='<long-random-local-token>' SEO_COPILOT_PORT=4312 node workbench-api.mjs
```

然后在插件的 `Workbench 连接设置` 里填同一个 token 并保存。保存后的 token 只放在 Chrome `storage.local`，不会回显到输入框，不会写进 Markdown/Excel/PDF/CSV 报告，不会进入 DB 备份，也不会出现在复制到剪贴板的 runbook 里。

安全边界：

- 插件会拒绝非 localhost API 地址，避免把页面审计数据发到远程服务器。
- token 不能为空；写入任务、导入 CSV、生成报告、恢复备份都必须带 `x-seo-copilot-token`。
- `/api/pair` 不返回 token 明文，只返回 `default_dev_token_in_use` 或 `custom_token_configured` 这种状态。
- 这只是本机 API 配对，不是 Google OAuth，不会执行 GSC Request Indexing，也不会凭空产生 clicks、impressions、CTR、rankings、traffic、revenue 或 competitor 数据。

### 本地安全状态

Workbench 会显示 `本地安全状态`，对应接口：

```txt
GET /api/security/status
```

它会检查：

- API 是否只监听 localhost。
- 请求是否需要 `x-seo-copilot-token`。
- 当前是否仍在使用默认开发 token。
- 外部 issue token 是否只显示 `tokenConfigured`，不回传真实 secret。
- Secret Vault 是否配置了 `SEO_COPILOT_SECRET_KEY`，是否可以加密保存 OAuth refresh token 或外部平台 token。
- 当前版本是否没有在未配置加密 vault 时存储 Google OAuth refresh token。

Secret Vault 是后端本机能力，不是浏览器小窗里的 token 表单。对应接口：

```txt
GET  /api/security/secret-vault/status
POST /api/security/secret-vault
POST /api/security/secret-vault/delete
```

保存 secret 前必须设置至少 32 字符的 `SEO_COPILOT_SECRET_KEY`。后端用 AES-256-GCM 写入 `data/secret-vault.json` 或 `SEO_COPILOT_SECRET_VAULT` 指定的文件；状态接口只返回 provider/name/type/createdAt/updatedAt 和 `[stored encrypted]`，不会返回明文 token。Workbench DB backup、报告、Excel、Change Log 和复制内容都不嵌入 vault 文件或解密值。Vault 存在只证明“本机有加密存储底座”，不代表 Google/GitHub/Jira/Linear/Semrush/Ahrefs 已授权，也不代表 SEO 数据已同步。

如果状态是 `dev_token_warning`，说明还在用默认开发 token。长期使用建议这样启动：

```bash
SEO_COPILOT_TOKEN='<long-random-local-token>' SEO_COPILOT_PORT=4312 node workbench-api.mjs
```

插件端默认 token 仍是开发值，但可以在 `Workbench 连接设置` 中换成随机 token。这个状态检查不会复制任何真实 secret。

### 清除某个站点的本地数据

Workbench 的 `本地安全状态` 卡片里有两个按钮：

- `预览清除当前站点数据`
- `确认清除当前站点数据`

对应 API：

```txt
POST /api/privacy/site-data/delete-plan
POST /api/privacy/site-data/delete
```

删除流程是两段式：

1. 先 dry-run，返回每个 collection 会删除多少条记录。
2. 点击 `确认清除当前站点数据` 只会展开网页内危险操作确认面板。
3. 真正删除时必须在面板里输入完全匹配的当前 host；API 仍然要求 `confirm=true` 和完全匹配的 `confirmHost`。

它只清除本地 workbench DB 中匹配该 host 的 records，例如 audits、tasks、imports、matrix、brief、alerts、jobs、reports snapshots 等。它不会删除外部文件，包括 GSC SQLite、CSV 导出、截图文件或源码仓库。

### 网页端提醒 Alerts

当前版本的提醒在 Workbench 页面内完成，不通过小七、OpenClaw 或系统通知。点击 `生成提醒` 后，工作台会只根据已入库证据生成提醒：

- Position Tracking：排名丢失、排名下跌。
- GSC Search Analytics：P1 CTR opportunity、ranking opportunity、cannibalization risk。
- Site Audit：P0/P1 技术问题。
- Task Queue：任务标记 done 但缺 proof。
- Backlink Audit：高/中风险外链。
- AI Visibility：mention gap、citation gap。

提醒状态：

```txt
open -> acknowledged -> resolved
open -> ignored
```

点击 `Resolved` 后，提醒卡会展开内联 resolved proof 表单。`resolved` 必须填写可追踪解决证据，例如重新导入的 Position Tracking/GSC/Site Audit import id、任务 proof id、截图 id、PR、job/run/evidence id 或发布 URL。空证据和纯文字“已处理/Fixed manually”都会被前端和后端拒绝；没有可追踪 proof 时不要把提醒当成完成。

### 网页端运行计划

`初始化计划` 会创建 daily / weekly 的网页端运行配置。它不会安装系统 cron，也不会通过小七/OpenClaw 发提醒。

运行计划面板里的 `复制运行清单` 会复制：

- 每个计划的状态、频率、下一次运行时间和模块。
- 人工执行动作：打开 Workbench，刷新/导入真实数据，生成任务或报告。
- 验证动作：刷新 Jobs 和 Change Log，确认有对应 job/snapshot 记录。
- 真实性规则：没有匹配 Job 历史就不算跑过，后续改善必须看 GSC、排名、审计、转化或 proof。

`Job / Snapshot 历史` 和 `Change Log 时间线` 都支持每页数量、上一页、下一页，可以完整翻完所有运行记录和事件。Job 失败会保留错误原因；Change Log 证明某个导入、构建或任务状态变化发生过，但不能单独证明排名、点击、收入或转化改善。

接口：

```bash
curl -sS -X POST http://127.0.0.1:4312/api/alerts/generate \
  -H 'content-type: application/json' \
  -H 'x-seo-copilot-token: seo-copilot-local-dev-token' \
  --data '{"host":"example.com"}'
```

```bash
curl -sS 'http://127.0.0.1:4312/api/alerts?host=example.com' \
  -H 'x-seo-copilot-token: seo-copilot-local-dev-token'
```

### Competitor Strategy

点击 Workbench 里的 `刷新竞品策略` 会基于已导入的 `Keyword Gap`、`Keyword Magic`、`Position Tracking` CSV 生成竞品策略面板。它回答：

- 竞品哪些词在 rank。
- 竞品排名多少。
- 竞品用哪个 URL 承接。
- 我方有没有承接页。
- 哪些关键词是 missing / weak / untapped。
- 竞品反复使用哪些长尾结构。
- 哪些主题适合做 hub-spoke。

这个面板不会抓取 Semrush 付费数据，也不会猜竞品 URL。CSV 里没有 `Competitor URL` 时，面板会明确显示缺证据。

面板里的四个证据表都支持每页数量、上一页、下一页：

- `长尾结构`：看竞品/市场反复出现的 modifier，比如 slow burn、character alternative、roleplay prompt，并显示 intent、总量和建议页面类型。
- `竞品承接页`：看某个竞品 URL 承接了多少关键词、最好排名、总搜索量。
- `Missing Landing Pages`：看哪些高意图词有竞品 URL 承接，但我方没有承接页；表格会显示 intent、volume、KD、竞品排名和竞品 URL。
- `Weak Landing Pages`：看我方已有页面但排名弱于竞品的词；表格会同时显示 my rank / my URL / competitor rank / competitor URL。

这些表可以完整翻完，不再只展示前几条。排名和 URL 仍然只来自导入 CSV；没有导入就显示空或缺证据。

点击 `复制竞品证据清单` 会复制当前竞品策略的证据状态和下一步导入要求：

- 是否已有 competitor URL evidence。
- 是否已有长尾结构 evidence。
- 是否已有 missing / weak landing page evidence。
- 下一步要导入的 Keyword Gap、Position Tracking、SERP Evidence、Backlink、AI Visibility 字段。
- 真实性规则：不编竞品 URL、排名、外链、AI mention、点击或流量。

接口：

```bash
curl -sS 'http://127.0.0.1:4312/api/competitor-strategy?host=example.com' \
  -H 'x-seo-copilot-token: seo-copilot-local-dev-token'
```

### Site Audit MVP

当前版本支持用 JSON/CSV 转换后的页面清单生成 Site Audit snapshot，也支持在抓取时启用目标页 JavaScript 渲染证据。它会识别：

- HTTP 4xx/3xx。
- noindex intent review；只有直接证据证明生产页明确获批索引却被意外阻断时才可升级 P0。
- missing/非自指 canonical。
- multiple canonical。
- missing title / description / H1 的 P2 上下文评审；不是抓取/收录阻断。
- duplicate title / duplicate description。
- multiple H1。
- word-count/content-depth review；不能脱离页面类型、语言、意图、需求和 corpus 直接判定 thin content。
- image missing alt / missing size。
- invalid JSON-LD structured data。
- HTTPS mixed content risk。
- indexable page missing from sitemap。
- orphan candidate；只有 crawl coverage 和 source-target edge 足够时才成立，任何可见加链建议需 UX Guard。

示例：

```bash
curl -sS -X POST http://127.0.0.1:4312/api/site-audits \
  -H 'content-type: application/json' \
  -H 'x-seo-copilot-token: seo-copilot-local-dev-token' \
  --data '{"site":"example.com","host":"example.com","pages":[{"url":"https://example.com/no-title","statusCode":200,"title":"","canonical":"https://example.com/no-title","h1":"","inSitemap":false,"inlinks":0},{"url":"https://example.com/404","statusCode":404,"title":"Missing","canonical":"https://example.com/404","h1":"Missing","inSitemap":true}]}'
```

它会返回 `pageCount`、`issueCount`、`taskCount`。直接 HTTP/生产阻断可进入 P0/P1 任务；metadata/H1/字数等上下文提示保持 P2。抓取失败返回 unavailable/unknown，不会生成“缺 title/H1”等假任务。任务仍要求 proof，不能因为生成了 audit 就自动算完成。

插件 UI 操作：

1. 打开任意属于目标站点的页面。
2. 打开 `SEO Copilot`，进入 `Workbench`。
3. 想直接抓当前站点时，点击 `抓取当前站点`。默认从当前 URL 开始、同域抓取、最多 25 页。
4. 想导入外部爬虫结果时，点击 `复制 Site Audit 模板` 查看字段格式，或准备 Screaming Frog/自有爬虫导出的 CSV。
5. 点击 `导入 Site Audit CSV`。
6. 导入或抓取完成后看 `Site Audit` 面板的 Pages / Issues / Tasks / P0 指标。
7. 用 `优先级` 和 `问题类型` 筛选器查看当前最该修的问题；面板会显示 P0/P1/P2/P3 数量、问题类型数量、筛选命中数和可执行问题列表。
8. 下方 `任务队列` 会出现由 Site Audit 生成的 P0/P1 技术任务。任务队列支持按状态、优先级、来源、proof 状态筛选，也支持搜索任务标题、URL、关键词、负责人或 proof，并会显示 open / P0 / missing proof / verified 汇总。
9. 任务不会自动变成 verified，必须补 proof。

### URL Inspection / Index Coverage 导入

Google 没有开放 `Request Indexing` API，所以插件不会假装能替你点击请求索引。当前版本支持导入 GSC URL Inspection / Index Coverage CSV：

1. 在 GSC 手动检查或整理 URL 状态。
2. 点击 `复制 URL Inspection 模板` 查看字段。
3. 准备 CSV，推荐字段包括 `URL`、`Coverage State`、`Verdict`、`Indexing Allowed`、`Crawl Allowed`、`Page Fetch`、`User Canonical`、`Google Canonical`、`Last Crawl`、`Sitemap`、`Notes`。
4. 点击 `导入 URL Inspection CSV`。

导入后会自动分类：

- `P0 noindex`：重要页面被 noindex 或 indexing not allowed。
- `P1 canonical`：Google 选择了不同 canonical，或 user/google canonical 冲突。
- `P1 indexing_quality`：Discovered/Crawled currently not indexed。
- `P1 not_found`：重要 URL 404/soft 404。
- `accepted`：聊天列表、用户进度、静态资源、旧 mock/已删除页面等不需要索引的 URL。它们会作为证据沉淀，但不会生成修复任务。

抓取 API：

```bash
curl -sS -X POST http://127.0.0.1:4312/api/site-crawl \
  -H 'content-type: application/json' \
  -H 'x-seo-copilot-token: seo-copilot-local-dev-token' \
  --data '{"startUrl":"https://example.com/","host":"example.com","maxPages":25,"sameHostOnly":true,"renderJavaScript":true,"renderMaxPages":10,"renderTimeoutMs":20000,"renderSettleTimeMs":3000}'
```

抓取不会绕过网络、登录、robots 或站点响应限制；失败会返回错误或空结果，不会伪造页面。`renderJavaScript=true` 使用本机 Chrome/Chromium 采集执行脚本后的目标页 DOM；`renderMaxPages` 独立限制浏览器渲染数量。渲染失败保留 `unavailable/partial` 和 `null`，不会把静态 HTML 当作 rendered DOM。差异只叫 `observed_render_delta`，不代表 Google 无法渲染、无法索引、排名受损或修复会带来流量。

### URL Inventory / Sitemap Coverage

`构建 URL Inventory` 会把最近一次 Site Audit / crawl、最近一次 URL Inspection CSV 和站点 profile 合并成 URL 台账。它回答：

- 哪些 URL 在 crawl 里出现。
- 哪些 URL 在 sitemap 里。
- 哪些 URL 有 GSC URL Inspection 导入证据。
- 哪些 indexable URL 没进 sitemap。
- 哪些 sitemap URL 实际是 404、noindex、redirect 或 canonical 到别处。
- 哪些 indexable URL 是孤儿页。
- 哪些聊天、journey、静态资源、旧 mock、已删除页面属于 accepted exclusion，不应该生成 P0/P1 任务。

它不会调用实时 Google URL Inspection API，不会自动 Request Indexing，也不会把未知收录状态编成已收录/未收录。没有证据的字段保持 unknown 或空值。

Workbench UI 操作：

1. 先点击 `抓取当前站点`，或点击 `导入 Site Audit CSV`。
2. 如果你手里有 GSC URL Inspection / Index Coverage 明细，点击 `导入 URL Inspection CSV`。
3. 点击 `构建 URL Inventory`。
4. 查看 `URL Inventory / Sitemap Coverage` 面板里的 `Missing Sitemap`、`Sitemap Bad`、`Orphans`、`Accepted`。
5. 生成的 `url_inventory` 任务会进入任务队列，仍然必须用新版 crawl、sitemap、URL Inspection 或 live response 证据才能标记 `Verified`。

接口：

```bash
curl -sS -X POST http://127.0.0.1:4312/api/url-inventory/build \
  -H 'content-type: application/json' \
  -H 'x-seo-copilot-token: seo-copilot-local-dev-token' \
  --data '{"site":"example.com","host":"example.com"}'
```

```bash
curl -sS 'http://127.0.0.1:4312/api/url-inventory/latest?host=example.com' \
  -H 'x-seo-copilot-token: seo-copilot-local-dev-token'
```

### Sitemap Diagnostics

`构建 Sitemap Diagnostics` 会读取公开 sitemap XML，并把 sitemap URL 与本地 Site Audit / URL Inventory 证据合并。它回答：

- sitemap.xml 是否能公开读取。
- sitemap index 里有哪些子 sitemap。
- sitemap 中有多少 URL，多少有 lastmod。
- sitemap 里是否混入 404、redirect、noindex、canonical 指向别处的 URL。
- 哪些 sitemap URL 还没有 crawl / URL Inventory 证据，不能直接判断好坏。

边界很重要：公开 XML 诊断本身不是 GSC Sitemaps API。它不会声称 Google 已提交、已发现、已索引多少 URL，也不会把公开 sitemap 可访问性当成 Google 收录证明。

如果 Workbench 已配置 service account key，并且该 service account 被加入 Search Console property，可以在 `Service Account Backend Sync` 里点 `只读列出 GSC Sitemap`。这个按钮使用 Google Search Console Sitemaps API 的只读结果补充 submitted/download/error/warning 摘要；网络、权限或 property 错误会以结构化诊断展示。它仍然不会写 Search Analytics SQLite，不会产生 clicks，也不会把 submitted/discovered 当成 indexed proof。

Workbench UI 操作：

1. 点击 `保存当前站点`，让 profile 记录 sitemap URL；或者让插件从 robots.txt/default `/sitemap.xml` 推导。
2. 可先点击 `抓取当前站点` 和 `构建 URL Inventory`，这样 sitemap 诊断能知道 URL 是否 404/noindex/canonical conflict。
3. 点击 `构建 Sitemap Diagnostics`。
4. 看 `Sitemap Diagnostics` 面板里的 `4xx`、`Noindex`、`Canonical`、`Tasks`。
5. 生成的 `sitemap_diagnostics` 任务进入任务队列，仍需新版 sitemap/crawl/live response 作为 proof 才能 verified。

接口：

```bash
curl -sS -X POST http://127.0.0.1:4312/api/sitemap-diagnostics/build \
  -H 'content-type: application/json' \
  -H 'x-seo-copilot-token: seo-copilot-local-dev-token' \
  --data '{"site":"example.com","host":"example.com","sitemapUrls":["https://example.com/sitemap.xml"]}'
```

```bash
curl -sS 'http://127.0.0.1:4312/api/sitemap-diagnostics/latest?host=example.com' \
  -H 'x-seo-copilot-token: seo-copilot-local-dev-token'
```

### Workbench Markdown Report

点击 Workbench 里的 `复制工作台报告` 可以生成一份 Markdown 报告并复制到剪贴板。报告会合并：

- `Screen Reader Action Summary`：报告第一节，给盲人/键盘用户先读当前主风险、真实数据状态和下一步。
- 页面审计数量。
- 最近一次 Site Audit 的 pages/issues/tasks/P0/P1。
- 最近一次 URL Inventory 的 sitemap coverage、accepted exclusions 和 URL 任务。
- 最近一次 Sitemap Diagnostics 的公开 sitemap XML 问题和任务。
- 最近一次 Keyword Matrix 的关键词、action、volume、intent、排名和承接页。
- 内容 brief。
- 任务队列和 proof 状态。
- 真实 GSC traffic snapshot。
- 第三方估算 traffic snapshot。
- AI Visibility observation。
- Evidence ledger。

接口：

```bash
curl -sS 'http://127.0.0.1:4312/api/reports/workbench?host=example.com' \
  -H 'x-seo-copilot-token: seo-copilot-local-dev-token'
```

报告里会明确区分 verified GSC clicks 和第三方 estimate。没有真实 GSC snapshot 时，会写 `no verified GSC traffic snapshot`，不会填假点击。

### Import Wizard / Parser Validation

Workbench 里的 Semrush 导入现在是两步：

1. 选择 CSV 类型，例如 `Keyword Magic`、`Keyword Gap`、`Position Tracking`、`On Page Ideas`、`Backlink Analytics`、`AI Visibility`。
2. 点击 `导入 Semrush CSV` 选择文件。
3. 先看 `Import Wizard` 面板：它会显示 required columns、detected headers、valid rows、bad rows 和样例行。
4. 只有预检通过后，`确认导入预检文件` 才能点击。
5. 确认后才会写入本地 workbench，并可继续构建关键词矩阵、brief 和任务。

缺必填列、文件类型不匹配、空文件不会静默入库。预检失败时只显示错误和样例，不产生任务、不产生矩阵、不伪造数据。

### Evidence Drawer

页面建议卡和任务卡都有 `Evidence` 按钮。点开后会在 Workbench 底部展开证据抽屉，显示：

- 当前 URL。
- 证据来源，例如 DOM、raw HTML、robots、sitemap、CSV import、GSC snapshot。
- 任务 evidenceId。
- proof 状态。
- 验证步骤。

注意：Evidence Drawer 展示证据和推理边界；它不会把 `agent_inference` 或普通建议当成 verified proof。任务要变成 `Verified`，仍然必须填 proof note、proof URL、evidenceId 或截图 ID。

### External Issue Payloads

任务队列支持先搜索/筛选状态、优先级、来源和 proof，然后点击 `复制 Issue 包`。它会复制当前筛选下 open tasks 的 GitHub/Jira/Linear 友好 payload：

- issue title。
- labels。
- URL / keyword。
- evidenceId。
- proof 状态。
- acceptance criteria。
- integrity rule。

此外，Workbench 现在提供 `Issue Dry Run`：

1. 在 `选择 Issue dry-run 平台` 下拉框里选择 `GitHub`、`Jira` 或 `Linear`。
2. 在 `外部 Issue 闭环` 面板里填写非敏感配置，例如 GitHub owner/repo、Jira base URL/project key/email、Linear team ID。
3. 点击 `保存配置并 Dry Run`，工作台会把非敏感配置写入本地配置文件，然后重新生成 dry-run。
4. 也可以直接点击 `Issue Dry Run`，工作台会检查本机配置、生成平台 payload、展示缺少哪些字段，并把 dry-run 结果复制出来。
5. Dry-run payload 表格支持 page size、上一页、下一页；任务超过首屏时可以在页面内读完整列表，不会只展示前几条样例。
6. 点击 `复制 Live Readiness` 可以复制 env token 状态、缺失配置、payload preview 和不含真实 token 的 curl preview；这仍然不会调用 GitHub/Jira/Linear。

Dry-run 会写入本地工作台记录和 Change Log，但不会调用外部 API，也不会假装“已经创建 Jira/GitHub/Linear 工单”。网页表单不会保存 GitHub/Jira/Linear token、cookie、password、client secret 或 authorization header。Live Create 已接成显式确认的网页端能力：必须先保存非敏感配置、在本机 Workbench API 进程环境变量里配置对应 token、确认 payload，然后在确认输入框输入 `CREATE EXTERNAL ISSUES` 才会调用外部 API。Live Create 只记录外部 issue id/url 和 Change Log，不返回 token；创建外部 issue 只是工作流证据，不等于代码已改、SEO 已修好或任务可 Verified。

配置文件默认路径：

```txt
data/external-issue-config.json
```

也可以用环境变量覆盖：

```bash
SEO_COPILOT_ISSUE_CONFIG=/path/to/external-issue-config.json node workbench-api.mjs
```

### Framework Fix Templates

先保存站点 profile，并在 profile 里设置 framework，例如：

- `next_app`
- `next_pages`
- `nuxt`
- `wordpress`
- `shopify`
- `static_html`
- `generic`

然后在 Workbench 里：

1. 点 `构建框架模板` 批量生成任务修复模板。
2. 点任务卡里的 `Template` 复制单个任务的开发模板。
3. 报告导出会包含 `Framework Templates` sheet / section。

模板只提供可复制的代码和配置方向，不会直接改线上代码。开发应用后，还需要重新审计或附上 PR/发布 URL 作为 proof。

框架模板列表支持每页数量、上一页、下一页，可以完整翻完所有 open tasks 对应的模板，不会只露出前几条任务。

### Framework Patch Plan

Workbench 现在还有 `生成 Patch Plan`。它会根据当前站点 profile、框架类型和 open tasks 生成：

- 需要开发检查的文件清单。
- 每个任务的框架级修复步骤。
- 可复制的 patch plan Markdown。
- 可复制的 PR body。
- 可复制的 Patch Handoff 包，包含 patch plan、PR body、工程执行 checklist、测试命令和 proof fields。
- 验收标准和 integrity rule。

`框架 Patch Plan` 面板里也可以填写 `本机 repo 路径`，点击 `保存路径并重新生成`。这个路径只会保存到当前站点 profile，方便 patch plan 里显示目标仓库和文件检查范围；它不会读取仓库、不会修改文件、不会执行 `git apply`、不会 commit/push，也不会创建 PR。

这个功能是 dry-run patch plan + Patch Handoff，不会修改任何仓库文件，不会创建分支，不会提交 PR，也不会把任务标成 `verified`。`复制 Patch Handoff` 会给工程同事一份可执行交付包，包含确认短语 `APPLY PATCH MANUALLY IN REPO`，但仍然只是人工应用材料；真正应用代码仍然需要开发在目标仓库里开分支、按实际路由/i18n 约定改代码、跑测试、上线后重新审计，再把 PR URL、发布 URL、re-audit evidenceId、GSC 或 Position Tracking proof 填回任务。

Patch Plan 的 `Files to review` 也支持分页读完。文件清单只是人工审查范围，不代表这些文件已经被读取、修改或提交。

接口：

```bash
curl -sS -X POST 'http://127.0.0.1:4312/api/framework-patch-plan/build' \
  -H 'content-type: application/json' \
  -H 'x-seo-copilot-token: seo-copilot-local-dev-token' \
  --data '{"host":"example.com"}'
```

### Excel / PDF Export

点击 Workbench 里的 `复制 Excel 报告` 会复制一份 Excel 可打开的 SpreadsheetML XML。保存为 `.xls` 后可以用 Excel、Numbers 或 LibreOffice 打开。它不是伪造的截图表格，而是按 sheet 输出：

- Sensitivity
- Summary
- Tasks
- Keyword Matrix
- Site Audit
- URL Inspection
- GSC Readiness
- PRD Coverage
- Traffic
- Backlinks
- AI Visibility

`GSC Readiness` sheet 只导出安全诊断：service account 状态、账号邮箱、项目、目标 property、推荐 SQLite、只读验证命令、同步命令、检查结果和边界规则。它不会包含 private key material、access token、refresh token、client secret、cookie 或 authorization header；也不会把 key 可解析当成真实 GSC clicks 已入库。

`PRD Coverage` sheet 会导出覆盖中心的行动项、capability evidence 和 external limits。这里的行动项只说明缺 verifier、verifier 失败、本机权限、未运行或外部依赖下一步；它不是真实 SEO 结果 proof，不会被当作排名、点击、收录、收入、外链或 AI visibility 证据。

点击 `复制 PDF 报告` 会复制真实二进制 PDF 的 base64 内容、文件名、MIME type 和 byteLength。这个 PDF 由本地 report builder 生成，验证时会检查 `%PDF` 文件头和 `%%EOF` 结尾。它是证据优先的简洁文本 PDF，不是假装成截图，也不是打印 HTML。

点击 `复制打印 HTML` 仍会复制一份打印友好的 HTML 报告。它适合人工排版或浏览器打印，但不再是唯一 PDF 路径。

导出前会先打开网页内的 `导出前确认` 面板，不再用浏览器原生弹窗打断流程。面板会列出可能包含的数据、明确不会主动包含的 secret、导出格式和字符数；只有点击 `确认复制到剪贴板` 后才会写入剪贴板，点击取消不会复制任何内容。为了不破坏 CSV、Excel XML、PDF base64 和 HTML 的机器可读格式，这些格式不会在剪贴板内容前硬塞一段提示文本；提示发生在复制前。Workbench export API 也会返回 `sensitivity` manifest，并在 Excel XML 里包含 `Sensitivity` sheet。Markdown 报告会把 `Export Sensitivity Notice` 放在正文开头。

接口：

```bash
curl -sS 'http://127.0.0.1:4312/api/reports/workbench/export?host=example.com' \
  -H 'x-seo-copilot-token: seo-copilot-local-dev-token'
```

返回内容包含：

- `sensitivity`：导出敏感数据 manifest，列出可能包含的数据和明确不会主动包含的 secret。
- `files.markdown`：Markdown 报告。
- `files.excel`：Excel XML `.xls` 报告。
- `files.html`：打印/PDF 友好的 HTML 报告。
- `files.pdf`：真实二进制 PDF 的 base64 内容。

### SQLite Mirror Export

Workbench 里的 `生成 SQLite 镜像` 会把当前 active workbench DB 导出成一个真实 `.sqlite` 文件。默认路径：

```txt
data/workbench-mirror.sqlite
```

镜像表包括：

- `meta`
- `records`
- `tasks`
- `keyword_matrix_rows`
- `semrush_imports`

按钮会复制生成路径、表名和行数。这个功能用于查询、备份和迁移验证。

默认状态库仍是 JSON，路径由 `SEO_COPILOT_DB` 或 `data/page-audits.json` 决定。需要把主状态库切到 SQLite 时，显式启动：

```bash
SEO_COPILOT_DB_DRIVER=sqlite \
SEO_COPILOT_SQLITE_DB=/Users/mac/Documents/seo/seo-beginner-extension/data/workbench-state.sqlite \
node workbench-api.mjs
```

`GET /api/health` 会返回当前 `dbDriver`、`dbPath`、`jsonDbPath` 和 `sqliteDbPath`。当前 SQLite state driver 使用 `workbench_state.payload_json` 保存完整状态对象；`生成 SQLite 镜像` 仍负责输出可查询的关系表。

接口：

```bash
curl -sS -X POST 'http://127.0.0.1:4312/api/db/sqlite-mirror' \
  -H 'content-type: application/json' \
  -H 'x-seo-copilot-token: seo-copilot-local-dev-token' \
  --data '{}'
```

### Workbench DB Backup / Restore

Workbench 里的 `复制 DB 备份` 会导出当前本地工作台 DB 的 JSON 备份，格式是：

```txt
seo_copilot_workbench_backup_v1
```

备份内容是本地 SEO 工作台的运营状态，例如 audits、tasks、Semrush imports、keyword matrices、briefs、jobs、alerts、change log。它可能包含 URL、关键词、竞品 URL、任务 proof、导入 CSV 行、job 错误和本机路径，所以复制前会先进入网页内敏感数据确认面板。

备份不会主动包含：

- 本地 API token。
- Google OAuth refresh token。
- GitHub/Jira/Linear secret token。
- 浏览器 cookie。
- 外部 GSC SQLite 数据库文件。
- 原始 CSV 文件、截图文件、源码仓库文件。

恢复必须先在 Workbench 里选择恢复模式，再点 `预检恢复备份` 选择 JSON 备份文件：

- `merge`：默认推荐。只追加当前 DB 没有的 collection/id 记录，重复记录不会重复写入。
- `replace`：覆盖当前本地工作台 DB。这个是破坏性操作，只在你明确要用备份替换当前状态时使用。

预检只生成计划，不写 DB。预检会在 `DB Restore Wizard` 面板列出每个 collection 的 current、incoming、duplicate、willAdd、after，并把确认短语显示在面板里。确认恢复时必须在 `输入 DB 恢复确认短语` 输入框里输入精确短语：

- merge 输入 `RESTORE MERGE`
- replace 输入 `RESTORE REPLACE`

恢复后会写入 change log，证明恢复动作发生过。恢复不会把任何任务自动标记成 `verified`，也不会伪造点击、排名、收入、索引、外链或 AI 提及证据。

接口：

```bash
curl -sS 'http://127.0.0.1:4312/api/db/backup' \
  -H 'x-seo-copilot-token: seo-copilot-local-dev-token'
```

```bash
curl -sS -X POST 'http://127.0.0.1:4312/api/db/restore-plan' \
  -H 'content-type: application/json' \
  -H 'x-seo-copilot-token: seo-copilot-local-dev-token' \
  --data '{"backup": {"format": "seo_copilot_workbench_backup_v1", "collections": {}}, "mode": "merge"}'
```

### Task Report / CSV

点击 Workbench 里的 `复制任务报告` 可以复制任务 Markdown 报告；点击 `复制任务 CSV` 可以复制适合粘到表格里的 CSV。

任务报告会包含：

- 总任务数。
- status 分布：todo / doing / done / verified / blocked。
- priority 分布：P0 / P1 / P2 / P3。
- missing proof 数量。
- Open Work。
- Verified Work。
- CSV 明细。

接口：

```bash
curl -sS 'http://127.0.0.1:4312/api/reports/tasks?host=example.com' \
  -H 'x-seo-copilot-token: seo-copilot-local-dev-token'
```

CSV 字段包括 `id, source, priority, status, category, title, url, keyword, owner, dueDate, proofStatus, proofNote, createdAt, updatedAt, why, how`。没有 owner/due date 的任务保持空，不会乱填。

### 任务状态和 proof

插件工作台的任务卡现在可以直接推进状态：

- `Assign`：展开内联表单，设置 owner 和 due date，用于运营排期。
- `Doing`：开始处理。
- `Done`：已经改完，但还没有验收。
- `Blocked`：被权限、数据、开发排期或外部平台阻塞。
- `Verified`：验收通过。

`Verified` 不能空点。点击 `Verified` 后，任务卡会展开一个内联 proof 表单；前端会要求填写可追踪 proof，后端也会拒绝没有 proof 或只有弱纯文本 proof 的 verified 请求。可以填写：

- Proof note：人工验收说明，但必须包含可复查引用，例如 `ev_...`、`import_...`、`job_...`、`run_...`、`PR #...` 或 URL。
- Proof URL：已发布页面、PR、GSC 截图或其他可复查链接。
- 重新审计后的 Evidence ID。
- GSC URL Inspection / Search Analytics 的验证说明。
- Screenshot ID：截图或其他本地证据编号。

这块故意不自动造证据。没有 proof，或只是“已修复/已检查”这种不可追踪 note 的任务最多只能到 `Done`，不能被当作闭环完成。

GSC 设置任务也走同一套 proof 规则。`gsc_readiness_setup` / `data_pipeline` 任务会进入 Verification Center；验证中心会读取最新 GSC readiness snapshot，提示你补 Google API 网络诊断、list-sites 结果、dry-run 结果、sync manifest、SQLite `data_source_runs` 或 Traffic snapshot id。只有卡点证据被附到任务 proof 后，才能标 `Verified`。

Proof 也不是一个可以随便塞敏感信息的备忘录。后端保存前会净化 `proof note`、`proof URL`、`Evidence ID`、`Screenshot ID`、`owner` 和 `dueDate`，会 redacted 私钥、key id 字段、access token、refresh token、authorization、cookie、client secret 等敏感片段；报告和任务 CSV 只能导出净化后的 proof。净化后的 proof 只能证明“有人提供过可复查材料”，不能单独证明排名、点击、收入、收录或转化已经改善。

外部边界 proof 会被单独标记为 `external_boundary`。Verification Center 和工作台报告会显示它只是 boundary-only：它证明“Google/Semrush/OAuth/live connector/repo patch 依赖已经被记录”，不证明依赖已经解决，也不证明 live automation 或 SEO 结果已经发生。

`Assign` 只更新排期，不会改变 proof，也不会把任务标记完成。保存后会刷新任务队列和 Change Log。任务报告和任务 CSV 会带上 `owner`、`dueDate` 和 `proofStatus`。没有设置负责人或日期时保持空/未设置，不会自动填默认人或默认日期。

### Position Tracking

用途：看关键词排名变化，不再只看单个关键词矩阵字段。

操作：

1. 在 Workbench 里选择 `Position Tracking`。
2. 点击 `导入 Semrush CSV`，导入包含 `Keyword, Position, Previous, Difference, URL` 的 CSV。
3. 导入后系统会自动生成 Position Tracking 快照；也可以点击 `构建 Position Tracking` 从已导入 CSV 重新生成。
4. 点击 `刷新 Position Tracking` 查看：
   - `Lost`：以前有排名，现在没有排名。
   - `Losers`：排名下降。
   - `Winners`：排名上升。
   - `Current / Previous / Change / URL`。

边界：

- 这个模块只使用导入的排名 CSV。
- 不实时抓 Google。
- 不编排名。
- 生成的 rank recovery 任务必须用后续 Position Tracking/SERP/GSC 证据才能 `Verified`。

### On Page SEO Ideas

用途：承接 Semrush On Page SEO Checker 的 ideas 明细，比如 `184 ideas / 29 pages`。

操作：

1. 在 Workbench 里选择 `On Page Ideas`。
2. 点击 `导入 Semrush CSV`，导入包含 `Page, Idea Type, Idea, Priority, Difficulty` 的 CSV。
3. 导入后系统会自动生成 On Page Ideas 快照；也可以点击 `构建 On Page Ideas` 手动重建。
4. 点击 `刷新 On Page Ideas` 查看：
   - 总 ideas 数。
   - 涉及页面数。
   - P1 ideas 数。
   - 每个页面的 top idea 和 idea types。

边界：

- 没有 CSV 时不会猜 `184 ideas / 29 pages`。
- Ideas 是建议，不是 proof。
- 生成任务后仍需要页面复查、内容 diff、GSC 或 ranking proof。

### Backlink Intelligence

Workbench 里的 `外链 / AI Visibility` 综合面板会先汇总已导入 CSV 的外链风险、外链机会和 AI prompt/citation gap。三个表都支持每页数量、上一页、下一页：

- `Backlink Risk`：风险等级、toxic score、建议 action、source、target。
- `Backlink Opportunity`：authority、anchor、source、target。
- `AI Prompt / Citation Gap`：gap type、platform/locale/region、prompt、competitors、citation count。

这些表可以完整翻完。风险只来自导入 Backlink Audit CSV，机会只来自导入 Backlink Analytics CSV，AI gap 只来自导入 prompt 观察；没有导入就不显示假外链、假 toxic score、假 AI mention。

用途：把 `Backlink Analytics` 和 `Backlink Audit` CSV 变成可操作的外链工作台，不再只显示一两条外链风险。

操作：

1. 在 Workbench 里选择 `Backlink Analytics` 或 `Backlink Audit`。
2. 点击 `导入 Semrush CSV`，导入外链明细。
3. 点击 `构建 Backlink Intelligence`。
4. 点击 `刷新 Backlink Intelligence` 查看：
   - referring domains。
   - risk / disavow review 队列。
   - competitor link outreach 机会。
   - lost link reclaim 任务。
   - anchor text patterns 和 money-anchor 风险。

边界：

- 这个模块只使用导入的 Backlink Analytics / Backlink Audit CSV。
- Authority、toxic score、new/lost、action 都是导入工具信号，不是 Google proof。
- `disavow`、remove request、outreach 都只生成待人工复核任务。
- 没有 CSV 时不会编外链数、竞品链接、toxic score 或已获得链接。
- 任务必须有人工复核和后续导入/实时链接证据才能 `Verified`。

### AI Visibility Intelligence

用途：把 `AI Visibility` prompt CSV 变成可操作的 AI 搜索/LLM 可见性工作台，不再只看一个 mention rate。

操作：

1. 在 Workbench 里选择 `AI Visibility`。
2. 点击 `导入 Semrush CSV`，导入包含 `Prompt, Platform, Model, Model Version, Locale, Region, Captured At, Sample ID, Answer Text, Answer Complete, Mentioned Brand, Competitors Mentioned, Citation URLs` 的 CSV。缺少显式 true/false mention 或完整模型/版本/日期/locale/样本/回答证据时只会显示 `needs_data`，不会生成内容或 Schema 任务。
3. 点击 `构建 AI Visibility Intelligence`。
4. 点击 `刷新 AI Visibility Intelligence` 查看：
   - prompt gap queue。
   - mention gaps。
   - citation gaps。
   - competitor mentions。
   - citation URLs / owned citations。
   - platform summary。
   - AI Overview/AIO 相关导入行。
5. `GEO` 面板里的 `AI Visibility` observation 表也支持 page size、上一页、下一页；导入的 prompt observation 可以在页面内翻完整，不只看前 8 条。

边界：

- 这个模块只使用导入的 AI Visibility prompt observation CSV。
- 不实时请求 ChatGPT、Gemini、Perplexity、Google AI Overview 或任何 AI 平台。
- 不编 prompt、mention、citation、competitor answer、brand position 或 AI Overview 数据。
- 生成任务后必须用后续 prompt observation、citation proof、内容 diff 或 SERP/AI evidence 才能 `Verified`。

### Decay / Freshness

用途：用真实 GSC 时间序列发现需要调查的页面级变化，并单独判断是否存在可验证的时间型内容需求；它不直接诊断衰退原因或规定更新。

操作：

1. 导入带 `date` 的 GSC Search Analytics CSV，或让本机 GSC SQLite 积累多个快照。
2. 点击 `构建 Decay/Freshness`。
3. 点击 `刷新 Decay/Freshness` 查看：
   - `Observed`：样本策略和混杂因素复核完整后的方向性变化，仍不是因果结论。
   - `Uncertain`：有下降候选，但样本、分层、季节性、算法更新或发布记录不完整。
   - `Freshness`：只有 temporal intent 与真实过时/到期证据支持时才进入人工评审；页面年龄本身不触发更新。
   - `Needs Data`：数据不足，不能判断。

Decay/Freshness 行支持每页数量、上一页、下一页，可以完整翻完全部页面级时间序列判断。数据不足的页面保留 `needs_data` 或 `statistically_uncertain`，不会被隐藏或改写成衰退。

边界：

- 至少需要两个可比时间点；还需审查 query、品牌/非品牌、设备、国家、locale、季节性、算法更新、发布与埋点变化。
- 单个 GSC 截面只会显示 `awaiting_followup/needs_data`。
- `180` 天、年份词或 lastmod 年龄不能单独成为 freshness 风险。
- 调查任务最高 P2、`propose` only；可见改动需 UX Guard 和独立 apply/publish 批准。
- 任务必须用后续可比 GSC/页面证据才能 `Verified`，且 Verified 不等于 SEO 改善。

## 验证

在插件目录运行：

```bash
node --check popup.js
node --check workbench-api.mjs
node verify-static.mjs
node verify-logic.mjs
node verify-workbench.mjs
```

也可以在插件的 Workbench 里点击：

- `运行 Quick Verifiers`：从网页端真实执行固定白名单 quick suite，结果写入本地工作台和 Change Log。
- `Verifier 运行中心` 里的 `选择验证套件`：可选择 `quick`、`ui`、`parsers`、`evidence`、`profiles`、`privileged` 或 `full`，再点 `运行选中 Verifiers`。
- `允许本机 Chrome / localhost 权限 verifier`：只在运行 `ui` 或 `privileged` 这类包含 privileged verifier 的 suite 时使用；没勾选会在页面内拒绝运行。即使勾选后失败，也只说明本机 Chrome/localhost 环境没有满足，不代表真实排名、点击、收录或收入失败。
- `刷新验证运行`：查看最近 verifier run 的 PASS/FAIL、耗时和失败日志尾部。
- `复制 Verifier 运行报告`：复制最新运行结果。这个报告只证明对应 verifier 覆盖的实现检查，不证明真实排名、点击、收录、收入或外部平台状态已经改善。

Verifier 运行中心不会接受任意 shell 命令或路径；唯一清单是 `verifier-manifest.mjs`，后端用当前 Node 的 `process.execPath` 执行已登记文件。CLI/CI 专用 `verify-prd-v2.mjs` 与 `verify-outcome-validation-v2.mjs` 不进入插件菜单，其中 Workbench 通过兼容入口 `verify-outcome-validation.mjs` 执行 Outcome V2 断言。默认 `quick` / `full` 不跑需要本机 Chrome 或 localhost 权限的 `verify-browser-render.mjs`、`verify-javascript-renderer.mjs`、`verify-workbench.mjs`，需要时只能由可信本机 API 显式传 `includeNetwork`。空选择、拼错 suite 和未登记文件会直接失败。`verify-chrome-cdp-lifecycle.mjs` 使用假进程和一个必然不存在的可执行文件验证启动/关闭故障边界，不启动真实 Chrome 或 localhost，因此属于非 privileged 的 `evidence` suite。复制出来的 verifier 报告会把本机权限类失败列到 `Local Permission Notes`，避免把环境问题误读成 SEO 结果问题。

例如 `verify-popup-runtime.mjs` 是 manifest 登记的预览运行时烟雾验证，`verify-ui-closure.mjs` 验证控件、读屏和交互闭环；它们与其他文件一样只能证明本机实现检查，不能证明外部 SEO 结果。

如果你在命令行已经跑了 verifier，但还没有打开网页端 Verifier Run Center，可以用同一个 allowlist runner 把真实运行结果写入本地 Workbench DB，避免 PRD Coverage 继续显示 `verifier_not_run`：

```bash
node scripts/record-verifier-run.mjs --suite full
node scripts/record-verifier-run.mjs --file verify-report-builder.mjs
```

这个脚本仍然只运行固定 allowlist verifier，不接受任意 shell 命令或路径；写入的 `verifierRuns` 只证明实现检查通过或失败，不证明真实排名、点击、收录、收入、外链或 AI visibility 已改善。

Verifier evidence 采用 fail-closed 的 V2 contract：退出码 0 还必须有至少一条可解析断言、零失败断言，并绑定当前 verifier/source-tree hash；旧版无 hash、零断言、已过期或源码变化后的历史 PASS 都显示为 `indeterminate` / `stale_run`。Proof attach 按每个 verifier 文件的最新证据匹配，只有当前可用 PASS 能写入 `proof.status=provided`；失败运行不会成为任务完成依据。`evidence` suite 明确包含 `verify-evidence-trust.mjs`。PRD Coverage 分开显示“声明已实现”和“当前已验证”，未执行 live-claim audit 时保留 `liveClaims=null`，不会写成 0。

完整闭环验证：

```bash
node scripts/run-verifiers.mjs --suite=all --include-privileged
```

当前文件系统的 CLI/CI 套件是 68 个 verifier，由 `verifier-manifest.mjs` 和 meta-verifier 校验磁盘漂移；其中 Workbench 产品运行时白名单为 66 个，`verify-prd-v2.mjs` 与 `verify-outcome-validation-v2.mjs` 是 CLI/CI 专用 verifier，不进入插件 suite。`verify-design-intelligence.mjs` 验证 GLOBAL-02-inspired 的来源策略、限量计划、hash-only 回执、去重与本地 UI/API 边界。这个计数只描述当前清单，是否通过必须以同一工作树的新鲜 manifest 与完整运行结果为准，不能沿用旧运行数字。`verify-browser-render.mjs` 会启动本机 Chrome headless 打开本地 `popup.html`；`verify-chrome-cdp-lifecycle.mjs` 只验证异步 spawn 失败、SIGTERM/SIGKILL、close receipt 和强杀不冒充 clean 的受控故障路径；`verify-javascript-renderer.mjs` 会启动 localhost fixture server，并用本机 Chrome 实际执行目标页 JavaScript，覆盖 CSR、无差异、浏览器缺失、超时、脚本错误、部分成功、JSON/SQLite 往返和重启回读；`verify-rendering-truth-gates.mjs` 拒绝 aggregate-only 或缺证据的伪通过；`verify-network-target-policy.mjs` 验证 URL 与 DNS 分类边界。它们都不声称真实排名、点击或收录改善。在受限沙箱里运行真实 Chrome 或 `verify-workbench.mjs` 监听 localhost 可能需要本机权限。

这些验证会检查：

- manifest 和基础扩展结构。
- UI 闭环：tab/panel 对齐、按钮可读名称、控件绑定、无重复 ID、Workbench 分组和危险操作确认。
- Popup runtime smoke：执行完整 `popup.js` 预览模式，验证弹窗启动、`renderAudit`、命令搜索、ARIA 初始化和关键面板不会启动即崩。
- Browser render smoke：用真实 Chrome headless 渲染本地插件页面，检查截图、运行时 DOM、ARIA tab/tabpanel、Workbench 控件和启动错误。
- Traffic 模块是否优先真实 GSC。
- 未配置 host 是否不会返回假 traffic。
- 当前页面 scope 和全站 scope 是否分开。
- `/api/data-sources` 是否能解释缺失数据源。
- robots parser 和基础评分逻辑。
- workbench API 的审计、截图、traffic、estimate 入库。

## 文件结构

```txt
seo-beginner-extension/
├── manifest.json
├── popup.html
├── popup.css
├── popup.js
├── content.js
├── workbench-api.mjs
├── position-tracking.mjs
├── on-page-ideas.mjs
├── decay-freshness.mjs
├── data/
│   ├── gsc-sources.json
│   └── page-audits.json
├── icons/
├── test-pages/
├── test-artifacts/
├── verify-static.mjs
├── verify-logic.mjs
└── verify-workbench.mjs
```

## 已知边界

- Google URL Inspection API 不提供 clicks、impressions、CTR 或 position。
- 任意竞品站如果没有 GSC / GA4 / 日志权限，不能显示真实点击。
- 当前 OAuth 授权流程没有在插件内直接执行；已提供 OAuth 安全接入包、readonly scope、SQLite 合约和 secret 边界。真实 Search Analytics 仍需外部安全同步进本机 SQLite/CSV。
- 当前新站点的数据源添加仍然需要配置 `gsc-sources.json`。
- 当前趋势主要依赖已同步的本机快照；如果 SQLite 只有一个最新快照，趋势也只有一个点。
- GitHub/Jira/Linear 当前支持配置检查、dry-run payload、live readiness、不含 secret 的 curl preview，以及带 `CREATE EXTERNAL ISSUES` 显式确认的 live create；真正调用外部平台仍需要对应 env token 和目标 repo/project/team 权限。创建 issue 后，SEO Copilot 任务仍需要实现证据、页面复查、GSC/ranking/conversion proof 才能 Verified。
- Framework Patch Plan 当前生成可复制计划、PR body、手动交付包和 Patch Handoff；真正修改代码、创建分支或 PR 仍需要目标 repo 和人工/CI 审查。Handoff 只让工程交接闭环，不会读取/修改仓库。

## 版本

```txt
1.1.0
```
