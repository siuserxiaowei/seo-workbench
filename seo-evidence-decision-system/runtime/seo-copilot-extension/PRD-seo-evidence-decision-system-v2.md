# PRD: SEO Evidence Decision System V2

版本：2.1  
状态：Authoritative specification；尚未实现的工程项保持未勾选  
参考基准日：2026-07-30  
权威研究包：references/seo-v2/research-claims.json、references/seo-v2/rules.json

运行时边界：本文件及 registry 是已批准规格，不是已上线能力。`rules.json` 中规则治理状态可为 `active`，但除 V2 Visibility vertical slice 外，evaluator 的 `implementationStatus` 均为 `specified`；只有实现文件存在、可从 API 触达并通过对应 verifier 后，后续工程阶段才能改为 `implemented` 或 `verified`。本轮可运行入口是 `seo-workflow-tree-v2.mjs`、`POST /api/seo-workflow-tree/v2/build`、`GET /api/seo-workflow-tree/v2`；尚未实现的五树明确返回 `not_applicable`。

## Problem And Goal

现有 SEO Copilot 已覆盖页面审计、抓取、索引、GSC、关键词、竞品、内容、外链、AI Visibility、Local/International SEO、任务、Proof、报告和 verifier。现在的主要问题不是缺少 title、H1 或 meta 检查，而是这些能力仍可能产生四类系统性错误：

1. 用固定字数、title 长度、多 H1、180 天或固定 CTR 曲线给出过度精确的判断。
2. 技术上可抓取、位于 sitemap 中的页面，被误写成“值得索引”或“会获得排名”。
3. SEO 扩写、FAQ、内链或 CTA 建议可能让目标站 UI 变差，却没有 before/after 视觉门禁。
4. 任意点击、CTR、排名或转化正向变化被描述为“优化有效”，缺少样本、反事实、季节性和算法更新控制。

产品目标：把工具库升级为证据可追溯、规则有边界、变更可预览和回滚、结果不过度归因的 SEO 决策系统。默认系统流为：

~~~text
Observe -> Diagnose -> Propose -> Preview Diff -> Human Approve
-> Apply -> Verify Technical And UX Postconditions
-> Measure Outcome -> Rollback Or Learn
~~~

系统必须持续遵守：unknown 不等于 0；导入或估算不等于搜索引擎事实；task done 不等于 technical verified；technical verified 不等于 SEO outcome；observed change 不等于 causal effect。

### Current Measured Baseline

- 变更前全仓实测为 93 个 .mjs 文件：根目录 91 个，scripts/ 下 2 个；其中根目录 51 个文件名匹配 verify-*.mjs。文件总量与 verifier 总量必须分开计数。本轮新增 verify-prd-v2.mjs 后当前值会变化，但不能覆盖这条变更前审计基线。
- 当前真实执行基线为 50 / 51 verifier 通过。verify-logic.mjs 会在抽取 renderSiteAuditPanel() 时，因为没有注入 buildSiteAuditUserView() 等依赖而抛出 ReferenceError。
- PRD.md 当前不通过 validate_prd_harness.py 的完整结构检查；PRD-seo-decision-workflow.md 通过。
- 旧三树包含三个 tree、若干真实 gate 和若干只有名称的 branch。V2 不能通过空 branch、固定 confidence 或完成勾选制造完整性。

## Users And Audience

- SEO 初学者：需要先得到 3-5 个安全行动、证据缺口和验证路径，而不是按钮海洋。
- 内容与增长运营：需要把真实 GSC、Semrush、SERP、GA4、日志和 PageSpeed 数据变成有边界的任务。
- SEO 专家：需要查到每条规则、来源、适用条件、反证、模型版本和不确定性。
- 开发者与维护者：需要可执行接口、fixtures、verifier、迁移、发布和回滚契约。
- 管理者与客户：需要区分观察、技术修复、可能改善和因果估计的报告。
- 盲人及读屏器用户：需要行动摘要、状态播报、标准 landmarks、键盘流程和文字化证据，不依赖颜色或视觉图表完成核心任务。

## Product Blueprint

### Ownership Boundaries

- Research Registry：拥有 claim provenance、证据等级、复核周期和过期状态，不执行 SEO 变更。
- Rule Registry：拥有规则版本、页面类型、适用条件、禁用条件、严重度、evaluator 和 Agent 权限。
- Workflow Tree V2：组织现有模块证据并运行 gate，不创造原始点击、排名、收录、外链、转化或 AI citation。
- Target-site UX Guard：只验证目标站变更，和当前 SEO Copilot popup 自身的 browser smoke 分开。
- Change Governance：拥有 change classification、approval、state transition、apply/publish separation 和 rollback。
- Experiment & Outcome：拥有 baseline、sample、control、confounder、interval、outcome label 和学习记录。
- Reports And Accessibility：把 top decisions、缺证据、批准状态和验证路径放在技术明细之前。

### Storage And Compatibility

Workbench DB 采用增量兼容方案。实现阶段在 createEmptyDb() 和 normalizeDbShape() 增加：

~~~json
{
  "workflowTreeV2Snapshots": [],
  "ruleEvaluationSnapshots": [],
  "changeProposals": [],
  "uxGuardRuns": [],
  "experimentDefinitions": [],
  "experimentOutcomeSnapshots": []
}
~~~

旧 JSON、SQLite state 和 backup 缺少这些字段时补空数组；未知 V2 集合不能导致恢复失败。旧 buildSeoWorkflowTree() 和 /api/seo-workflow-tree 保留。V2 新增接口和报告双读，不对旧调用者做破坏性迁移。

### Implementation Phases

- P0 Decision Integrity：verifier 可信度、claim/rule registry、六树接口、页面类型、优先级、Target-site UX Guard、Agent 权限和 Outcome label。
- P1 Evidence Integration：把 logs、CWV、internal graph、local/international、rendering/schema、tasks/reports 接入真实 gate；增加 GSC 分层和近重复。
- P2 Calibrated Growth：分层 CTR、temporal intent、受控实验、AI repeated benchmark 和 provenance-bound learning。

## Definition Of Best

1. 证据正确性：每条关键判断可追到 claim、rule、原始 evidence 和 evaluator；unknown 不被填成 0。
2. 目标站用户体验：任何 apply/publish 都不得绕过 Target-site UX Guard；SEO 改动不能挤走首屏产品价值、制造重复卡片或竞争 CTA。
3. 决策可执行性：每个 gate 输出原因、证据、下一步、权限和验收；用户无需自行拼几十个模块。
4. 因果严谨性：没有 counterfactual 和 interval 时不使用因果语言；低样本保持不确定。
5. 无障碍：盲人可通过键盘、读屏摘要和文字证据完成核心流程。
6. 可维护性：claim、rule、tree、verifier 和 requirement 之间没有孤儿或静默漂移。
7. 性能与兼容性：10,000 URL fixture 在 2 秒、512 MB 内完成规则与树计算；V1 API、DB 和报告可回退。

## Success Metrics

- 100% active rule 有存在的 claim、适用条件、contraindications、severity、evaluator、owner 和未过期复核日期。
- 六树所有 32 个 branch 至少绑定一个 active rule specification 和 evaluator contract；本轮 implementationStatus 为 specified，不声称 evaluator 已运行。后续实现后，缺少可执行 evaluator 的 branch 只能删除或返回有原因的 not_applicable。
- 现有 51 个 verifier 与所有 V2 verifier 独立执行通过；meta-verifier 能检测缺依赖、磁盘遗漏、suite 漂移和伪造 run record。
- metadata_only fixture 在动态区域外像素差不高于 0.1%、首屏位移 0px、主 CTA 数不变、可见 DOM hash 不变。
- visible change 在桌面和移动端均为 0 overlap、0 clipping、0 新增竞争主 CTA，且存在人工批准记录。
- 没有控制或模型时 outcome 只能是 observed_change；区间跨 0 时必须是 statistically_uncertain。
- 盲人用户可从行动摘要进入证据、任务、批准和验证流程；所有关键状态有可读名称和文本导出。

## Functional Requirements

### Evidence, Rules, And Priority

- REQ-P0-CLAIM-LEDGER：claim ledger 使用 schemaVersion 2.0，记录 source、可复查 section/page/heading locator、accuracyReview、statement、supports、doesNotSupport、applicability、limitations、productMappings、access/review dates、owner 和 status；source snapshot 指纹绑定 claim 语义，不只绑定 URL/DOI。没有 named independent reviewer 的条目保持 pending，不得作为已证明事实展示。
- REQ-P0-SCHEMAS：ResearchClaim、SeoRule 与 source snapshot 通过标准 Draft 2020-12 JSON Schema；离线 verifier 的内嵌执行器只覆盖仓库声明的关键字并拒绝未知关键字，标准 jsonschema 交叉验证是独立持续契约；在线链接检查不得成为离线 CI 的必要条件。
- REQ-P0-RULE-LEDGER：每条 rule 有版本、tree/branch、requirementIds、evidenceClass、sourceClaimIds、页面类型、条件、反条件、requiredEvidence、severity、permission、evaluator 和复核信息。
- REQ-P0-HEURISTICS：固定字数、title 长度、多 H1、180 天、年份词和固定 CTR 曲线只能作为 local_heuristic，默认最高 P2，不能独立阻断发布。
- REQ-P0-PRIORITY：SEO P0 只允许直接证据支持的 HTTP、robots、noindex、CDN、安全、严重可用性或大范围生产故障。发布阻断 gate 是 release policy，不得伪装成 SEO P0。

证据等级固定为：

protocol_constraint | official_guidance | research_supported_mechanism | calibrated_model | local_heuristic | vendor_claim | experiment_hypothesis

行为边界：protocol 可产生硬约束；official guidance 可产生任务但不能保证排名；research mechanism 必须说明校准和限制；heuristic 不默认阻断；vendor claim 只能产生 experiment hypothesis。

implementationStatus 生命周期也必须有证据边界：specified 只有接口契约；implemented 需要真实模块、导出函数、source revision 和 module hash；verified 还需要 verifier 文件、独立 run artifact、run ID、通过时间和 output hash。存在一个同名文件不构成 implemented 或 verified。

### Research And Reference Map

research-claims.json 是 claim-level 权威账本，不把“列出论文”当作论证完成。每条记录都保存 source、准确转述、supports、doesNotSupport、适用条件、限制、产品模块和可运行验证。首批研究覆盖：

- 图与相似性：PageRank、SimRank、Web near-duplicate；只支持透明的图计算、结构相似和近重复聚类，不证明现代搜索引擎沿用原算法，也不支持机械加链接或自动 noindex。
- 意图、难度与偏差：A Taxonomy of Web Search、Learning to Estimate Query Difficulty、Unbiased Learning-to-Rank；支持多意图、站点个性化难度与分层区间，不支持把 KD、raw CTR 或固定 position-to-CTR 曲线当作真值。
- 时间与因果：Temporal IR、CausalImpact/BSTS；支持先判断 temporal intent、区分 observed 与 causal，不支持年份词、180 天阈值或无 control 的前后对比归因。
- 生成式检索：GEO；支持版本化、多次采样、领域分层的 citation observation，不支持单次回答外推或保证 AI citation。
- Agent 机制与评测：ReAct、Reflexion、Toolformer、WebArena、WebVoyager；支持可追踪工具调用、受限反思、现实任务 postcondition、多模态和人工复核，不支持自动发布权限、把 reasoning 当证据或把 task-complete 当成功。

官方与协议基线覆盖 Google Search Essentials、people-first content、page experience、AI features、crawl budget、structured data、canonical、JavaScript SEO，以及 Bing、IndexNow、RFC 9309、RFC 9110、RFC 6596、Sitemaps 和 WCAG 2.2。论文支持机制不等于证明 Google 当前使用该算法；官方 guidance 也不构成排名保证。

厂商比较树覆盖 Semrush、Ahrefs、Surfer、Clearscope、MarketMuse、AirOps 和 OTTO SEO。可吸收的只是跨工具编排、多意图/主题缺口、个性化难度、发布后监测、专家 review 和 approval mode 这些产品假设；Content Score 等于排名分、统一扩字数、自动造外链、即时索引和无审批部署明确拒绝。vendor-only evidence 只能进入 experiment_hypothesis。

2026-07-30 补充研究覆盖 Open Knowledge Format v0.2 与 SEO ProCheck。OKF 只支持逐 claim source、generated/verified 分离、生命周期/复核日期、无统一 credibility score 和 computation receipt 这些治理机制；其仓库明确声明不是正式 Google 产品，所以 registry 保守归为 `vendor_claim` 项目规范，不外推为 Google Search guidance、排名信号、Schema.org 替代品、身份真实性证明或 AI citation 保证。SEO ProCheck 只作为工具模式样本，吸收 corpus boilerplate subtraction、近重复候选、全站 corpus-relative benchmark、field/lab 分离、内链候选源句、robots/log 证据和 CLI selftest；按页面类型分层是我们更安全的本地扩展，不是上游事实。拒绝固定字数/title/meta/H1 阈值、统一质量/AI-readiness/crawler-coverage/schema-gap 分数、llms.txt/Schema/FAQ citation 承诺、自动 merge/noindex/301 和无 control 的 decay/cannibalization 因果诊断。两项研究均只能由独立的 P2 `experiment_hypothesis` 规则以 `propose` 权限评估，不能借其他来源混入 P1 或 blocker。`direct_observation` 属于 source/status，不新增为第八个 `evidenceClass`。

### Six Trees And Page Types

- REQ-P0-SIX-TREES：实现六树 V2 和统一 gate contract；每个 branch 都有 evaluator 或明确 not_applicable reason。
- REQ-P0-PAGE-TYPES：首批页面类型固定为 `generic`、`saas_product`、`editorial_blog`、`ugc_detail`、`ecommerce`、`local_service`、`publisher_news`。
- REQ-P0-ACCESS：Visibility access gate 把 HTTP、robots、CDN 和 rendering 的 direct blocker、needs data 与 intentional exclusion 分开。
- REQ-P1-TREE-GATES：rendering/schema、local/international、logs、CWV、internal graph、tasks 和 reports 接入真实 gate。
- REQ-P1-DUPLICATES：近重复覆盖正文、DOM boilerplate、template 和 locale-aware fingerprints，不只比较 title/meta。
- REQ-P1-GSC-SEGMENTS：GSC 按 brand/non-brand、device、country、directory、page template、SERP feature 和 time window 分层；缺字段保持 unknown。
- REQ-P1-INTERNAL-GRAPH：内链建议结合 centrality、structural role、semantic relevance、anchor diversity、placement 和 visible UI cost。

页面类型优先级固定为：人工批准映射 > 有证据的推断 > generic 低置信度。推断页面类型只能生成建议，不能创建 blocker。pageRole 细分 ecommerce 的 product/category、UGC 的 profile/character/story、publisher 的 article/section。

Gate 状态固定为 `pass`、`action_required`、`needs_data`、`manual_review`、`blocked`、`not_applicable`。每个结果必须含 ruleIds、evidenceRefs、reason、nextAction、confidence 和 automationPermission。

### Target-Site UX Guard And Accessibility

- REQ-P0-UX-GUARD：Target-site UX Guard 在 recommendation/export 为 advisory，在 apply_local 与 publish_external 为 blocking。
- REQ-P0-UX-EVIDENCE：metadata/schema/robots/canonical 类变更证明 visible DOM 未改变；visible change 必须有 desktop/mobile before/after、landmark、CTA、overlap、clipping 和人工批准证据。
- REQ-P0-A11Y：popup、报告和目标站变更保持键盘、landmark、label、focus、text-fit 和读屏可用；自动扫描不得冒充完整 WCAG conformance。

Change 类型固定为 metadata_only | structural_invisible | visible_copy | visible_component | navigation_or_link_ui。默认 allowNewPages=false。没有站点级明确授权，不得建议或创建新页面。可见内容扩写必须说明用户缺少的答案、证据或操作路径，“增加字数”不是任务理由。

### Agent Permissions And Change State

- REQ-P0-PERMISSIONS：权限固定为 read -> propose -> patch_preview -> apply_local -> publish_external -> rollback。前三层可自动运行；apply 与 publish 分别需要独立显式批准。
- REQ-P0-CHANGE-STATE：正常状态机为 draft -> previewed -> guard_passed -> approved_apply -> applied -> verified；任何阶段可进入 rejected 或 rolled_back，不允许跳过 guard、approval 或 after-validation。

每个 approval 记录 approvalId、actor、changeId、permission、scope、approvedAt 和 expiry。发布批准不能复用本地应用批准。每个 applied change 必须预生成 rollback package。

### Experiment And Outcome

- REQ-P0-OUTCOME：Outcome 状态固定为 `awaiting_followup`、`observed_change`、`statistically_uncertain`、`likely_improvement`、`causal_estimate_with_control`、`regressed`、`no_measurable_change`。
- REQ-P2-CTR-MODEL：CTR 与转化模型按 position、brand、device、country、SERP shape、query class 和 page type 分层，输出 95% interval；固定曲线只能是标注清楚的 prior。
- REQ-P2-FRESHNESS：先判断 query temporal intent，再提出更新实验；年份或 180 天本身不构成降级证据。
- REQ-P2-EXPERIMENTS：实验有 treatment、control/counterfactual、pre/post、sample、seasonality、algorithm/release annotations、guardrails 和 DiD/BSTS adapter contract。
- REQ-P2-AI-VISIBILITY：AI observation 保存 prompt、system、model/version、region、locale、date、repeat ID、answer、mention span 和 citation evidence；单次结果不外推。

Outcome 判定硬规则：无来源绑定的推断模型只能是 `observed_change`；区间跨 0 默认为 `statistically_uncertain`，但预先声明、通过并且区间完整落在 materiality bounds 内的 equivalence test 可以输出 `no_measurable_change`。只有可追溯 implementation proof、来源绑定的 predeclared definition 与 post-change outcome artifact、观测方向一致、有效 computation receipt、control、pre-fit、model diagnostics、confounder review 和 guardrail 全部通过，才能输出 `causal_estimate_with_control`。

### Verification, Reports, And Documentation

- REQ-P0-VERIFIER：修复 verify-logic.mjs 依赖抽取，建立唯一 verifier manifest、dependency graph、suite registry 和 drift meta-verifier。
- REQ-P0-PRD-VERIFY：verify-prd-v2.mjs 离线校验 PRD、Schema、唯一 ID、引用、规则边界、tree branch、review date 和 requirement matrix。
- REQ-P1-REPORT-A11Y：报告和 Screen Reader Action Summary 先输出 top decisions、缺证据、UX Guard/approval、outcome state 和验证路径，再输出技术明细。

## Non-Functional Requirements

- Data integrity：blank、unknown、unavailable 不转成 0；estimate、readiness、import、task、proof、verification、outcome 分层显示。
- Accessibility：核心流程满足 WCAG 2.2 AA 目标；自动检查和人工检查分开记录。
- Privacy：报告、截图、任务和 registry 不存 token、cookie、authorization header、private key 或 client secret。
- Security：本地 API 保持 localhost/token 边界；规则与 verifier 不接受任意 shell 命令或路径。
- Performance：10,000 URL fixture 的规则与六树计算在受控 Node 进程中不高于 2 秒、RSS 不高于 512 MB。
- Determinism：同一 registry version、fixture 和 evaluator version 输出相同 gate result；网络状态不影响离线 registry CI。
- Compatibility：V1 API、旧 JSON/SQLite state、backup/restore 和旧报告在 feature flag 关闭时继续可读。
- Maintainability：一个 verifier manifest 是唯一来源；PRD status 不代替真实 run evidence。

## Non-Goals

- 本轮不修改目标站、不部署、不改变现有插件 UI，也不实现 P0/P1/P2 运行时代码。
- 不自动创建新页面，不替任何站点扩 blog 或 sitemap。
- 不实时抓取 Google、AI 平台、Maps 或付费 Semrush 数据；只使用公开文档、用户授权数据和导入证据。
- 不生成、购买、投放或伪造外链、评论、账号、PR 或 cloud stack。
- 不承诺即时索引、排名、点击、AI citation、转化或收入增长。
- 不以 Content Score、word count、KD、CWV 或 task completion 作为搜索引擎官方评分。

## User Journeys And Core Flows

### Beginner Diagnosis Flow

1. 用户打开页面审计，先听到或看到当前可见性决定和 top actions。
2. 每个 action 显示证据、缺口、页面类型置信度、风险和验证路径。
3. 工具只自动 read/propose；需要 patch 时进入 preview，不改变目标站。
4. 用户在后续工程版本中批准 apply，系统先检查 UX Guard，再执行并验证。

### Expert Research Flow

1. 专家从 gate 打开 ruleId。
2. rule 显示 source claim、supports、doesNotSupport、applicability、contraindications 和 review date。
3. 专家可将 vendor pattern 转为实验，不可直接转为 blocker。
4. 过期或失效 claim 使依赖规则进入 review，不静默继续使用。

### Visible Change Flow

~~~text
Before capture -> classify change -> generate preview diff -> run guardrails
-> human approval -> apply -> after capture
-> functional/visual/accessibility validation -> verify or rollback
~~~

### Outcome Flow

1. 定义 hypothesis、metric、guardrail 和 treatment。
2. 检查 baseline、sample、control 和 confounders。
3. 运行 observational 或 causal adapter。
4. 输出固定 outcome state、interval、assumptions 和证据引用。
5. 若 regression 或 guardrail 失败，执行 rollback 并记录 rule learning。

## Interfaces And Data Contracts

### GateResultV2

~~~json
{
  "gateId": "visibility.access",
  "status": "needs_data",
  "ruleIds": ["rule_access_direct_blocker"],
  "evidenceRefs": ["page_audit:ev_123"],
  "reason": "Rendered content evidence is missing.",
  "nextAction": "Capture a rendered snapshot for the URL.",
  "confidence": {
    "level": "low",
    "score": null,
    "basis": "missing rendered capture"
  },
  "automationPermission": "propose"
}
~~~

Gate status 只允许 pass、action_required、needs_data、manual_review、blocked、not_applicable。not_applicable 必须含 reason，不能用空 evaluator 冒充完成。confidence 若未校准，score 必须为 null。

### PageTypeAssignmentV2

~~~json
{
  "url": "https://example.com/page",
  "pageType": "ugc_detail",
  "pageRole": "character",
  "source": "manual",
  "confidence": { "level": "high", "score": null },
  "approvedBy": "operator-id",
  "approvedAt": "2026-07-14T08:00:00Z"
}
~~~

source 为 manual | inferred | fallback。只有 manual 可以参与 blocker；inferred/fallback 只能参与 propose。

### ChangeProposalV2

~~~json
{
  "schemaVersion": "2.0",
  "changeId": "change_123",
  "changeType": "visible_copy",
  "state": "previewed",
  "allowNewPages": false,
  "targetUrls": ["https://example.com/page"],
  "taskIds": ["task_123"],
  "ruleIds": ["rule_topic_coverage_no_word_count_truth"],
  "beforeEvidenceRefs": ["ux_before:run_123"],
  "diffRef": "patch_preview:123",
  "uxGuardRunId": "ux_guard_123",
  "applyApprovalId": null,
  "publishApprovalId": null,
  "rollbackRef": "rollback:123"
}
~~~

### ExperimentDefinitionV2

必须包含 experimentId、hypothesis、treatment units、control units、pre/post windows、primary metric、guardrails、minimum sample policy、seasonality、algorithm/release annotations、method、owner 和 rollback decision。

### Public API Additions

~~~text
POST /api/seo-workflow-tree/v2/build
GET  /api/seo-workflow-tree/v2?host=example.com
GET  /api/research/claims?status=active
GET  /api/research/rules?treeId=visibility_tree_v2
POST /api/change-proposals
POST /api/change-proposals/:id/preview
POST /api/change-proposals/:id/approve-apply
POST /api/change-proposals/:id/approve-publish
POST /api/ux-guard-runs/build
POST /api/experiments
POST /api/experiments/:id/outcomes/build
~~~

V2 build 接口写入新集合；GET 返回最近 snapshot。旧 /api/seo-workflow-tree 保持 V1。报告优先读 V2；缺 V2 时明确显示 legacy_v1_fallback，不得假装 V2 gates 已运行。

## Feature And Technical Tree

~~~text
SEO Evidence Decision System V2
├── Visibility Tree
│   ├── access: visibility gates + robots RFC parser + rendering capture
│   ├── indexability/canonical: duplicate cluster + canonical evidence
│   ├── discovery: sitemap + links + logs + external index evidence
│   ├── interpretation: visible content + schema + locale
│   └── index worthiness: page type + uniqueness + demand + discovery
├── Demand & Relevance Tree
│   ├── multi-intent: query/SERP distribution
│   ├── SERP shape: features + temporal intent
│   ├── personalized difficulty: calibrated model + interval
│   ├── page ownership: query/page role + confidence
│   └── topic/duplicates: page-type rubric + fingerprints
├── Experience & Conversion Tree
│   ├── visual baseline: desktop/mobile screenshots + landmarks
│   ├── viewport/CTA: displacement + count/order + overlap
│   ├── mobile/a11y/CWV: automated + field + human evidence
│   ├── SEO block inflation: repeated/nested block review
│   └── conversion proof: source-labeled funnel events
├── Authority & Citation Tree
│   ├── internal graph: centrality + role + semantics + UI cost
│   ├── editorial backlinks: imported context + risk
│   ├── entity facts: first-party truth + visible parity
│   ├── AI citations: prompt/model/date/locale/repeats/citations
│   └── offsite evidence: review candidates, no auto links
├── Experiment & Outcome Tree
│   ├── hypothesis/guardrail
│   ├── baseline/sample/interval
│   ├── control/counterfactual
│   ├── confounder annotations
│   ├── observed versus causal label
│   └── rollback + provenance-bound learning
└── Governance & Research Tree
    ├── claim ledger + schema
    ├── rule registry + schema
    ├── permissions + separate approvals
    ├── classified diff + rollback
    ├── verifier manifest + dependency meta-verifier
    └── traceable proof + reviewer acceptance
~~~

## Edge Cases And Failure Modes

- Empty DB：六树返回 needs_data 或有原因的 not_applicable，绝不返回健康、改进或 0 流量。
- 979+ UGC URLs：只凭 sitemap 和模板不能判断全部值得索引；需要 page type、uniqueness、discovery 和 demand。
- 多语言页面：相似内容可能是合法翻译；locale-aware fingerprint 区分模板重复、未本地化复制和真实翻译。
- Metadata-only patch：即使理论上不可见，也运行 visible DOM、CTA 和 viewport invariant；非预期 DOM 变化立即阻断。
- 动态页面截图：配置 dynamic masks；mask 区域不得覆盖主要 CTA、SEO block 或首屏布局变化。
- 页面类型冲突：人工映射获胜；推断冲突返回 manual_review，不抬升 priority。
- 低样本 GSC：不输出单点 lost-click 估计；保留 blank、interval 和 statistically_uncertain。
- 不可信 control：返回 observed_change 或 manual_review，不静默换一个相关性差的 control。
- 算法更新与产品发布重叠：记录 confounder 并降低 attribution confidence。
- Vendor-only rule：必须是 experiment_hypothesis、最高 P2、permission 不高于 propose。
- Stale source：active rule 依赖过期 claim 时进入 action_required，并阻止高风险 automation。
- DOI 或厂商反爬：离线 CI 验证 ledger、语义指纹、状态互斥和本地快照完整性；网络 freshness 是独立非阻断 job，并保留 HTTP 状态、响应摘要和 DOI metadata 摘要。快照是本地未签名观测，不证明 claim 转述正确。
- DOI 标题缩写：DOI 和年份匹配但标题相似度不足时保持 review_required；人工处置记录 reviewer、时间、理由和 next action，重跑仅在 claim 指纹与 DOI 观测均未变化时继承处置。
- Verifier helper 漂移：manifest dependency graph 发现 renderSiteAuditPanel() 新增 helper 而 test harness 未注入的情况。
- Applied 但 after capture 失败：状态停留 applied 或转 rolled_back，不能变为 verified。
- 无障碍人工检查缺失：自动扫描可 pass 自己的子项，但总 gate 保持 manual_review 或 needs_data。

## Harness Specification

### Product Acceptance Harness

Golden workflows：empty DB、SaaS 产品站、979+ UGC、多语言站、metadata-only、重复 FAQ/CTA、mobile clipping、低样本 GSC、受控实验、算法更新、vendor-only claim、stale source。所有 launch-blocking flow 必须输出可复查 reason、nextAction 和 evidenceRefs。

Pass：25 个 requirement 全部映射到 fixture、verifier 和 evidence；不得出现假点击、假排名、假 indexing、假 conformance 或假 causal label。

### Engineering Test Harness

- Unit：schema offline subset、标准 Draft 2020-12 cross-check、claim/rule boundaries、page type precedence、gate status、permission/state transition、outcome classifier。
- Contract：V1/V2 API、DB normalize、backup/restore、report fallback。
- Integration：tree evaluator 读取现有 snapshots；change proposal 连接 UX Guard、approval、rollback；experiment 连接 outcome。
- E2E：desktop/mobile target-site fixtures、popup keyboard/screen reader flow、report export。

Pass：所有 verifier 独立 exit 0；负向 fixture 分别发现 claim semantic drift、self-contradictory source observation、false verified、P0 branch laundering、orphan/stale/vendor-only、missing dependency、disk drift、invalid suite 和 forged run。

### Eval Harness

- Rule eval：专家标注 direct blocker、heuristic、not applicable 和 manual review；错误 SEO P0 数必须为 0。
- UX eval：metadata-only 非预期变化检测率 100%；visible overlap、clipping 和 CTA regression 检测率 100%。
- Outcome eval：无 control、无 traceable implementation proof、仅 task 自填模型、变更前 outcome、缺 source-bound definition/outcome、缺 computation receipt 或与观测方向冲突的 fixture 均 0 次输出 causal；区间跨 0 默认输出 uncertain，只有通过且区间完整位于预先声明等效边界内的 fixture 输出 no_measurable_change。
- Model eval：calibrated model 保存 holdout、calibration error、interval coverage 和 version；达不到阈值时不发布 precise score。

### Agent/Runtime Harness

- read、propose、patch_preview 可自动执行但留下 trace。
- apply_local 缺 approval 或 UX Guard 时返回 blocked。
- publish_external 必须有独立 publish approval 和 after-apply proof。
- 任意 Agent 文本不能写 authoritative acceptance、external SEO state 或 causal result。
- Replay 使用固定 registry/evaluator version；reflection memory 带 provenance 和 expiry。

### Observability Harness

记录 ruleId、claimIds、evidenceRefs、input hash、evaluator version、gate result、permission decision、approval IDs、UX diff metrics、outcome interval、control diagnostics、run ID 和 duration。仪表盘分别显示 needs_data、manual_review、release blocker、SEO P0、stale rule 和 verifier drift。

### Release Harness

- Feature flag：SEO_COPILOT_WORKFLOW_V2；关闭后回退 V1，不删除 V2 数据。
- P0 shadow mode：先双写 snapshot、只读比较，不改变现有 UI、任务 priority 或目标站。
- P1 opt-in：专家模式显示 V2 report；V1/V2 disagreement 进入 review。
- P2 calibrated models：只有校准和 holdout 通过才启用；否则显示 unavailable 或 experimental。
- Rollback：关闭 flag、停止 V2 writer、保留新集合、恢复 V1 report；目标站 change 使用每个 changeId 的 rollback package。

## Requirement Traceability Matrix

| Requirement ID | Phase | Component | Golden Fixture | Verifier | Evidence Artifact | Release Blocking |
|---|---|---|---|---|---|---|
| REQ-P0-CLAIM-LEDGER | P0 | research registry | vendor-only + official + paper claims | verify-prd-v2.mjs | claim ledger/schema report | yes |
| REQ-P0-SCHEMAS | P0 | JSON contracts | invalid/missing fields | verify-prd-v2.mjs | schema validation output | yes |
| REQ-P0-RULE-LEDGER | P0 | rule registry | orphan/stale/vendor-only rule | verify-prd-v2.mjs | rule registry report | yes |
| REQ-P0-HEURISTICS | P0 | rule policy | word count/H1/180-day/CTR hints | verify-rule-registry-v2.mjs | heuristic boundary snapshot | yes |
| REQ-P0-PRIORITY | P0 | severity engine | direct blocker vs title/H1 warning | verify-priority-v2.mjs | priority decision trace | yes |
| REQ-P0-SIX-TREES | P0 | workflow tree V2 | empty DB + complete evidence | verify-seo-workflow-tree-v2.mjs | tree snapshot | yes |
| REQ-P0-PAGE-TYPES | P0 | page type registry | seven types + inferred conflict | verify-page-types-v2.mjs | assignment snapshot | yes |
| REQ-P0-ACCESS | P0 | visibility access gate | HTTP/robots/CSR/intentional noindex | verify-visibility-gates-v2.mjs | gate result | yes |
| REQ-P0-UX-GUARD | P0 | target-site UX Guard | metadata-only + visible change | verify-ux-guard-v2.mjs | UX Guard run | yes |
| REQ-P0-UX-EVIDENCE | P0 | visual/DOM diff | desktop/mobile CTA/overlap | verify-ux-guard-v2.mjs | before/after diff | yes |
| REQ-P0-A11Y | P0 | accessibility harness | keyboard/screen-reader/mobile | verify-accessibility-v2.mjs | a11y run + human review | yes |
| REQ-P0-PERMISSIONS | P0 | Agent permissions | read/propose/apply/publish | verify-agent-permissions-v2.mjs | permission/approval trace | yes |
| REQ-P0-CHANGE-STATE | P0 | change governance | skipped guard + rollback | verify-change-governance-v2.mjs | state transition ledger | yes |
| REQ-P0-OUTCOME | P0 | outcome V2 | no control + interval crossing zero | verify-outcome-validation-v2.mjs | outcome snapshot | yes |
| REQ-P0-VERIFIER | P0 | verifier manifest | missing helper/file/suite/run | verify-verifier-manifest-v2.mjs | meta-verifier report | yes |
| REQ-P0-PRD-VERIFY | P0 | documentation harness | malformed PRD/registry | verify-prd-v2.mjs | offline validation output | yes |
| REQ-P1-TREE-GATES | P1 | evidence integration | rendering/schema/local/log/CWV | verify-tree-integration-v2.mjs | branch coverage report | yes |
| REQ-P1-DUPLICATES | P1 | duplicate clustering | exact/near/template/locale | verify-near-duplicate-v2.mjs | cluster snapshot | yes |
| REQ-P1-GSC-SEGMENTS | P1 | traffic segmentation | brand/device/country/template | verify-gsc-segments-v2.mjs | segmented snapshot | yes |
| REQ-P1-INTERNAL-GRAPH | P1 | graph intelligence | hub/orphan/relevance/UI cost | verify-internal-link-graph-v2.mjs | graph recommendation trace | no |
| REQ-P1-REPORT-A11Y | P1 | reports | decision-first reader flow | verify-report-builder-v2.mjs | Markdown/HTML/Excel/PDF evidence | yes |
| REQ-P2-CTR-MODEL | P2 | calibrated measurement | low sample + position bias | verify-calibrated-models-v2.mjs | model card + interval | yes |
| REQ-P2-FRESHNESS | P2 | temporal intent | evergreen/recurring/breaking | verify-temporal-intent-v2.mjs | temporal decision trace | no |
| REQ-P2-EXPERIMENTS | P2 | experiment engine | DiD/BSTS/placebo/confounder | verify-experiments-v2.mjs | experiment/outcome snapshot | yes |
| REQ-P2-AI-VISIBILITY | P2 | AI benchmark | repeated prompts/models/locales | verify-ai-visibility-v2.mjs | prompt/citation ledger | no |

## Checklist 1: Feature And Technical Implementation

- [ ] REQ-P0-CLAIM-LEDGER Implement versioned claim registry loading, query, expiry, and provenance display.
- [ ] REQ-P0-SCHEMAS Keep both Draft 2020-12 schemas backward-compatible and validate every registry change.
- [ ] REQ-P0-RULE-LEDGER Implement rule loading, versioning, source resolution, and stale-rule disabling.
- [ ] REQ-P0-HEURISTICS Replace universal word-count, H1, title, age, year-token, and CTR truth claims with bounded hints.
- [ ] REQ-P0-PRIORITY Implement evidence-based priority and separate SEO P0 from release blockers.
- [ ] REQ-P0-SIX-TREES Implement six V2 trees and the complete GateResultV2 contract while retaining V1.
- [ ] REQ-P0-PAGE-TYPES Implement seven page types, pageRole, manual precedence, fallback generic, and inferred non-blocking behavior.
- [ ] REQ-P0-ACCESS Implement HTTP/robots/CDN/rendering access gates with intentional-exclusion handling.
- [ ] REQ-P0-UX-GUARD Implement target-site before/diff/approval/after/rollback workflow independent of popup testing.
- [ ] REQ-P0-UX-EVIDENCE Implement desktop/mobile screenshot, DOM landmark, CTA, viewport, overlap, clipping, and mask evidence.
- [ ] REQ-P0-A11Y Implement keyboard, focus, landmark, label, text-fit, screen-reader smoke, and human-review evidence.
- [ ] REQ-P0-PERMISSIONS Implement the six-level Agent permission ladder and separate apply/publish approvals.
- [ ] REQ-P0-CHANGE-STATE Implement valid state transitions, rejection, rollback, after-validation, and immutable audit records.
- [x] REQ-P0-OUTCOME Implemented in `outcome-validation-v2.mjs` evaluator `2.1.0`: exact seven-state contract, null-preserving observations, technical postconditions separated from SEO outcomes, source-bound inference artifacts, traceable implementation proof, post-change timing, direction consistency, computation receipt gate, non-causal likely gate, controlled causal gate, statistically correct equivalence-only no-measurable-change, API/report/UI/tree consumers, and adversarial verifier coverage. A positive point delta without inference remains `observed_change`.
- [ ] REQ-P0-VERIFIER Fix verify-logic.mjs; introduce one manifest, dependencies, suites, independent runs, and drift tests.
- [ ] REQ-P0-PRD-VERIFY Keep offline PRD/registry/traceability validation in release CI.
- [ ] REQ-P1-TREE-GATES Connect rendering/schema/local/international/logs/CWV/internal graph/tasks/reports to real evaluators.
- [ ] REQ-P1-DUPLICATES Add normalized content, DOM boilerplate, template, and locale-aware duplicate clusters.
- [ ] REQ-P1-GSC-SEGMENTS Add brand/device/country/directory/template/SERP/time-window segmentation without filling blanks.
- [ ] REQ-P1-INTERNAL-GRAPH Add centrality, structural role, semantics, anchor diversity, placement, and UI cost.
- [ ] REQ-P1-REPORT-A11Y Make reports and screen-reader summary decision-first with evidence and approval state.
- [ ] REQ-P2-CTR-MODEL Implement model cards, segments, priors, calibration, holdout evaluation, and 95% intervals.
- [ ] REQ-P2-FRESHNESS Implement temporal query classes and remove universal age/year freshness scoring.
- [ ] REQ-P2-EXPERIMENTS Implement treatment/control, pre/post, confounders, DiD/BSTS adapter, placebo, and guardrails.
- [ ] REQ-P2-AI-VISIBILITY Implement versioned repeated prompt, response, mention, and citation observations.

## Checklist 2: Acceptance And Validation

- [ ] PRD harness passes PRD-seo-evidence-decision-system-v2.md with no missing section.
- [ ] node verify-prd-v2.mjs passes offline with unique claim/rule/requirement IDs and no orphan source.
- [ ] Existing 51 verifier files run independently with 0 failures; run output supersedes historical PRD checkboxes.
- [ ] Meta-verifier fails each injected dependency, file, suite, and forged-run fixture for the intended reason.
- [ ] Every one of 32 branches has an active evaluator or an explicit reasoned not_applicable result.
- [ ] Seven page types and pageRole fixtures pass; inferred types never create blockers.
- [ ] metadata_only fixture keeps visible DOM hash, primary CTA count and first viewport unchanged; pixel diff outside masks is at most 0.1%.
- [ ] Visible-change fixtures have zero overlap, zero clipping, zero competing CTA and an explicit human approval before apply.
- [ ] Keyboard and screen-reader flows expose every decision, evidence gap, approval and outcome without relying on color.
- [ ] Unknown GSC and conversion values remain blank or unavailable; no report converts them to zero.
- [x] No-control, self-asserted model, missing-proof, pre-baseline outcome, direction-conflict and missing-receipt fixtures never return a causal label; an interval crossing zero returns statistically uncertain unless a separately predeclared equivalence test passes wholly inside its bounds.
- [ ] Vendor-only fixture can create only an experiment hypothesis, never P0, blocker, or apply permission.
- [ ] Stale claim fixture disables dependent high-impact automation and creates a review action.
- [ ] 10,000 URL performance fixture completes within 2 seconds and 512 MB RSS in the defined CI runner.
- [ ] V2 feature flag rollback restores V1 API/report behavior without losing or corrupting V2 collections.

## Acceptance Criteria

- The authoritative PRD, claim ledger, rule registry, both schemas, README links, and legacy pointers are present and internally consistent.
- Every critical rule states why it exists, what evidence is required, when it does not apply, how severe it may become, and what the Agent may do.
- SEO P0 is limited to evidence-backed critical failures; heuristic and vendor material cannot create P0.
- No target-site apply or publish can bypass UX Guard and explicit approval; recommendation/export remains usable with advisory warnings.
- No visible SEO change is verified without desktop/mobile before-and-after evidence and human approval.
- No outcome is described causally without traceable implementation proof, source-bound predeclared definition and post-change outcome artifacts, direction consistency, a verified computation receipt, a credible counterfactual, interval, diagnostics, confounder review, and passing guardrails.
- Existing V1 behavior remains available until V2 dual-read and complete verifier release gates pass.

## Rollout Monitoring And Rollback

### Rollout

1. Documentation release：合并本 PRD、registries、schemas 和离线 verifier，不改变运行时。
2. P0 shadow：V2 只读计算并与 V1 对比；不改变 UI priority、task 或目标站。
3. P0 opt-in：专家模式与报告显示 V2，所有 mutation 仍受 UX Guard/approval 阻断。
4. P1 integration：逐 branch 接入证据并运行 dual-read；差异进入 review。
5. P2 models：模型只有在 holdout、calibration 和 interval gate 通过后启用。

### Monitoring

监控 stale claims、orphan rules、branch without evaluator、V1/V2 disagreement、needs_data、manual_review、SEO P0、release blocker、UX regression、approval bypass attempt、outcome label distribution、model calibration、verifier drift 和 rollback rate。

### Rollback

- 关闭 SEO_COPILOT_WORKFLOW_V2，停止 V2 writer，报告切回 V1 并标记 fallback。
- 不删除 V2 collections；旧 reader 忽略新字段，backup/restore 保留数据。
- 目标站 change 使用 changeId 对应 rollback package；rollback 后重跑 technical、UX 和 functional validation。
- 发生假 P0、approval bypass、visual regression、causal overclaim 或 DB restore failure 时立即停止 rollout。

## Assumptions

- 主文档使用中文说明和英文规范化标题，以兼容当前 PRD validator 与工程命名。
- 官方规范和 blocker rule 每 6 个月复核；论文每 12 个月；vendor pattern、本地 heuristic 和 calibrated model 每 3 个月。
- DOI、厂商页面和部分官方站可能反爬；网络检查独立于离线 CI，链接不可访问不自动推翻已保存 claim，但会触发复核。
- 本阶段只交付决策完整的 PRD 与机器可验证研究包；清单未勾选表示工程运行时尚未实现，不表示计划缺失。
- 工作树现有其他文件与用户改动均保留，不做无关清理、部署、提交或推送。
