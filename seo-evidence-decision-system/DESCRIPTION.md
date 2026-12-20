# SEO Evidence Decision System · v2.6 本地修订

版本复核日 2026-12-20。请先读 [本轮变更](CHANGELOG-2.6.md)、[使用说明](QUICKSTART.md) 和 [当前验收](TESTS-2.6.md)。下文为群内 v2.5 历史原文，原有日期、安装状态、测试数字和预期仅适用于当时版本。

---

# SEO Evidence Decision System V2.5 - Description

版本：2.5

状态：Decision Record schema、validator 与对抗 fixtures 已实现；完整六树产品 runtime 尚未实现
更新日期：2026-07-31

## 1. 定位

本 skill 负责把 SEO 数据转成有边界、可验证、不会伤害用户体验的决策。它不是一个“SEO 分数优化器”，也不是完整产品 runtime 的替代品。

优先级固定为：证据正确性、目标站 UX、可执行性、因果严谨性、无障碍、可维护性、性能与兼容性。

## 2. 决策蓝图

任务先路由为 `target_site`、`tool_library`、`research_ingestion` 或 `outcome_review`。只有证据范围真正支持的完整站点审计才跑六树；组件库审计、研究采纳和结果复盘只跑适用树加 Governance，不虚构站点、locale、页面模板或 outcome。

```text
Visibility
Demand & Relevance
Experience & Conversion
Authority & Citation
Experiment & Outcome
Governance & Research
```

每个 branch 必须有真实 evaluator，或返回带原因的 `not_applicable`。分支名、PRD 条目、registry row 和 verifier 文件存在都不等于 evaluator runtime 已执行。

## 3. Decision Record

高风险或物质性判断使用 Decision Record 2.3 的 [decision-record.schema.json](references/decision-record.schema.json)，并通过 `scripts/validate-decisions.mjs`。顶层 `modeContext` 机器校验四模式边界；`reportSummary` 机器校验读屏首段的数据顺序和 decision 引用；`not_measured` 明确表示组件库/研究模式未测量目标站 Outcome。Validator 还拒绝未知 Schema 关键字、未知字段、空 Decision Set、unknown-to-zero、假完整 coverage、弱证据 blocker、自授权 apply/publish 和无可信 artifact 链的因果声明。

关键字段：

- `status`: `pass | action_required | needs_data | manual_review | blocked | not_applicable`
- `priorities.seoImpactPriority`: 目标站 production SEO/用户影响
- `priorities.operationalPriority`: connector/import/job/verifier 运维紧急度
- `priorities.reviewPriority`: 人工判断或批准的复核优先级
- `priorities.releaseBlocking`: 独立 policy blocker，必须带 policy ID 和 evidence
- `scope`: 站点、环境、观察时间、受影响数和分母
- `collection`: `available | partial | unavailable`、value state 和覆盖计数
- `collection.observedValues`: 每个混合指标的 `{state,value,unit,sourceRef,observedAt}`；unknown/not-applicable 强制 `value=null`
- `pageContext`: 页面类型/角色、locale、映射来源与批准、页面任务、主 CTA、读屏路径和 UI freeze
- `collectionProvenance`: connector/version、出站目标、数据类别、credential、披露/同意、request log 和公共代理判定
- 外部平台证据另行区分 collection state、evidence tier、integrity 与 provider authentication；用户导入可用但仍是 `imported_export`，来源名称或 `verified=true` 不能把它升级成 live/provider API 响应
- 五类 refs：observation、rule support、implementation proof、technical verification、outcome metrics
- `technicalVerification` 与 `outcomeEvaluation`
- 可选 `implementationClaim` 和 `change`

证据不可互换：Google/论文/厂商来源不能证明本站发生问题；源码存在不能证明入口可达；测试通过不能证明线上使用；技术修复不能证明搜索或业务 Outcome。

## 4. Unknown / Partial 真值表

| 采集状态 | 允许的值 | 允许的最强结论 |
|---|---|---|
| unavailable | unknown/null | needs_data |
| partial | observed_subset/unknown，必须带分母 | 子集观察或 manual_review |
| available 但范围不完整 | observed_subset | 子集观察 |
| available 且范围完整 | observed/not_applicable | 有界 pass 或 action |

禁止以 `x || 0`、`Boolean(undefined)`、失败后空数组、空白 CSV、缺列或截断 sitemap 生成确定零值。必须测试 transport failure、空 body、权限失败、失败 child sitemap、partial crawl、失败 locale pair 和 URL-only import。

GSC readiness 还必须区分两种状态：尚未取得可验证的 Search Analytics artifact 时，`searchRows=null` 且结论为 `needs_data`；只有 provider、property、窗口、维度和完整响应均已绑定，且该响应真实返回空 rows 时，才是 observed zero。文件名、source 字符串、手工 `verified=true` 或 network-only 诊断都不能把 unknown 变成 0。

Crawler 需要分别表达 transport、inventory 和 graph coverage。页面成功不代表 sitemap 成功；一页成功不代表 partial crawl 干净；触发 `maxPages` 不证明零 orphan；失败的 hreflang target 不证明缺 return tag。Sitemap 结果必须保留 root/child status、error、URL count、truncated、expected/observed/failed child counts。布尔值使用严格三态，URL-only 行在没有 HTTP/body 或等价声明证据前保持 unavailable。

PageSpeed/CrUX/Lighthouse 也必须分开保存。PSI JSON score 使用 `[0,1]` 输入契约并只归一化一次；CSV 百分制走独立解析。source 使用精确、版本化枚举，不使用 `field`、`lab` 等子串推断；`primaryMetricSource` 与 `fieldSource` 的冲突、generic 与 typed 同层指标冲突均为 `needs_data/manual_review`，不得选择一侧生成 canonical verdict 或任务。当前修复覆盖这些 reviewed fixtures，但 URL ownership、所有多层 lab/origin consumer 以及完整 raw LHR 仍需要继续审计，不能称为 PageSpeed 全面覆盖。

## 5. Severity

P0 只用于当前生产、直接观察、可复现、影响关键路径且范围严重的问题。P1 用于重大但非系统性生产问题。二者都要求时间、受影响数/分母、直接 observation、影响链、验收和复测。

以下情况一律不能 P0/P1 或 blocker：

- `needs_data`、`manual_review`、未知范围或低置信度
- 未批准的 page type 推断
- title/meta/H1/schema/字数/年龄/密度/固定 CTR 单项
- vendor claim、local heuristic 或 experiment hypothesis，单独或组合
- collector timeout、网络权限问题或工具自身 DNS/TLS 错误

所有 consumer 都必须重新执行 severity gate。当前页 noindex、URL Inspection、URL Inventory、Sitemap Diagnostics、GSC readiness 和 Impact/Effort 不能直接继承上游 P0，也不能靠总分跨过 P0/P1 门槛。Data readiness 使用 `operationalPriority`；SEO impact 只来自 production evidence contract。Operations/governance/research/outcome 决策不能把 SEO impact 写成 P0/P1/P2。

发布 policy blocker 与 SEO impact priority 分开。

## 6. 页面与建页

首批模板为 `generic`、`saas_product`、`editorial_blog`、`ugc_detail`、`ecommerce`、`local_service`、`publisher_news`，再用 `pageRole` 细分。

默认 `allowNewPages=false`。缺失 owned URL 只产生 ownership review。新页 proposal 需要站点级 approval ID、locale、intent、SERP、existing-page no-fit、duplicate risk、business value 和 UX/rollback 证据。

FAQ、Schema、heading、内链和额外 copy 分别做 applicability 判断；不能作为统一 Brief 套餐。

Internal Link Graph 的语义候选与已观察图缺口必须分开。只有真实 orphan、weak-inlink 或 excessive-depth 问题可进入 SEO P2 task；keyword map、单个泛词、普通句子词面重合或 keyword stuffing 最多保留为低置信度 idea，不能单独制造问题或优先级。任何 visible link 仍要检查页面角色、意图、anchor diversity、放置成本与 UX Guard。

## 7. UX 与权限

```text
read -> propose -> patch_preview -> apply_local -> publish_external -> rollback
```

所有 Decision Record 的权限上限都是 `patch_preview`，不能通过省略 `change` 自授 `apply_local`、`publish_external` 或 `rollback`。Apply、publish 和 rollback 使用符合 [approval-record.schema.json](references/approval-record.schema.json) 的独立 action/approval record，绑定 proposal hash、scope、trusted approver、expiry、single-use 和 rollback。Metadata 与 structural-invisible 也必须有可在 evidence ledger 中解析的 DOM/首屏/CTA/a11y evidence，不能靠 hash 外观绕过 guard。

Metadata/structural invisible：验证可见 DOM、首屏、主 CTA、交互、键盘和读屏不变。

Visible：至少 `1440x900` 与 `390x844` before/after、landmark/heading/CTA、overlap/clipping、键盘/focus、人工审批和 rollback。

任何 visible copy/component/heading/navigation/link 提案还要先通过 Whole-Page Utility Gate：记录页面任务、受众、主任务、搜索意图、首屏承诺、主 CTA、导航角色、阅读流、视觉密度、移动约束、读屏路径、用户收益和 UX 成本。仅仅提高 SEO/AI-readiness/vendor score 不构成用户收益；主 CTA 不能被替代或新增竞争 CTA，移动端和读屏路径不能退化。`uiFrozen=true` 时 visible change 直接禁止。

## 8. Outcome

技术验证与 Outcome 是两个对象。

- Technical PASS only -> `awaiting_followup`
- 可比后测、无推断 -> `observed_change`
- 区间跨中性或方向不足 -> `statistically_uncertain`，除非预先声明的 equivalence test 已通过且区间完整落在 materiality bounds 内
- `no_measurable_change` 只由上述合格 equivalence test 产生；缺数据、点差为 0 或阈值未触发都不够
- 有主指标、可比窗口、有效 instrumentation、区间/模型和 confounder review -> `likely_improvement`，仍非因果
- traceable implementation proof、source-bound definition/outcome、post-change timing、direction consistency、verified computation receipt、control/counterfactual、pretrend、diagnostics、interval、guardrails、confounders 全过 -> `causal_estimate_with_control`

当前 runtime verifier 已覆盖 task 自填模型、变更前 outcome、缺 proof、方向冲突、缺 receipt、跨 0 等效区间和伪造 causal Decision Record。它仍不是 BSTS/DiD 执行引擎；传入的模型结果必须由外部计算 artifact 与 receipt 提供。

`likely_improvement`、`regressed` 和 `no_measurable_change` 也只能使用版本化 allowlisted adapter；任意字符串或自报模型不得把 observed difference 升级为推断结论。

Decision Record 2.3 要求强引用使用真实 `sha256:<64 hex>`。P0/P1、blocked/release policy、technical PASS、UX Guard、rollback、建页批准和 inference artifacts 必须在 evidence ledger 中解析；强 inference 只允许 allowlisted adapter。因果 definition、implementation、control、diagnostics、confounder review、guardrail、outcome 和 receipt 还必须绑定 externally pinned trust root 与 attester registry；receipt 绑定所有 inputs/output，并由 active、独立的 `computation_verifier` 出具。Decision 自建 registry、两个别名、自写 `verified=true`、几个非空字符串或 hash 外观都不能升级因果语言。

Evidence verification 还必须绑定当前 `claimId`、canonical payload、source revision/snapshot、generation 和 artifact；旧 claim、旧 payload、旧 source 或重新生成后的 artifact 不得重放。日期必须通过严格日历与 timezone 校验。Computation attestation 的 hash 覆盖完整 executor receipt、verifier identity/hash、scope、checks 和 verdict；ledger 中任一输入/输出 hash、assertion、时间线或 active independent attester 不成立时 fail closed。这只能证明 artifact 与执行链一致，不能证明来源为真或因果设计正确。

Verifier、PR、task、deployment 和 screenshot receipt 禁止进入 Outcome metric refs，除非测量对象就是明确标注的技术 postcondition。

## 9. Runtime 证明

```text
specified
-> source_present
-> exported
-> wired_to_reachable_entrypoint
-> integration_fixture_verified
-> runtime_verified
-> production_observed
```

Runtime receipt 至少包含 entrypoint、target evaluator、acceptance IDs、输入/输出、source hash、verifier kind、assertions、failures 和时间。PASS 只关闭 receipt 明确覆盖的验收项。

### Target-page JavaScript capture

组件库当前已把 Popup 站点抓取接到本机 `POST /api/site-crawl`、Site Crawler、Chrome/CDP renderer、JSON/SQLite persistence、Workflow Tree、报告、Popup 状态和读屏摘要。逐页证据必须包括 raw/rendered hash、浏览器名称与版本、时间、final URL、成功主文档响应、snapshot 和 comparison；Site Audit 回读、抓取完成摘要、Workflow Tree、报告和 capability 复用同一个逐页 truth audit，汇总标签不能替代逐页 artifact。

未请求、Chrome 缺失、timeout、脚本/关键资源失败、网络策略阻断、raw 或 rendered 缺失、final URL 不一致与 aggregate 漂移均 fail closed。未知保持 `null / unknown / needs_data`；partial 只能陈述捕获子集；observed delta 最高为 P2 manual review 且不自动创建修复任务。本机 Chrome 不是 Googlebot 证据，也不证明收录、排名、流量、转化、收入或因果改善。

网络策略覆盖入口、HTTP redirect、sitemap/child sitemap、最终 browser URL 和 CDP 观察到的浏览器请求；默认拒绝非 HTTP(S)、userinfo、localhost、回环、私网、link-local、cloud metadata、multicast、reserved 和混合公私 DNS。私网仅能由后端精确 host allowlist 授权。当前实现仍是 DNS 预检查和逐请求复核，没有把底层 raw-fetch/Chrome socket 固定到预验证 IP，因此 DNS rebinding 的完全关闭保持为未证明边界。

当前上游已经有若干真实的 crawl、site audit、content quality、internal links、PageSpeed、international、authority、outcome 等 evaluator，但完整六树 V2 routes、governance collections、持久化 Target-site UX Guard、change proposal 状态机和独立 approvals 仍需工程实现；V1 tree、模块文件或 PRD validator 都不能代替它们。

## 10. Research

OKF v0.2 借鉴 per-claim sources、generated/verified 分离、lifecycle、stale review 和 computation receipts。它不是正式 Google Search 产品、排名信号、Schema 替代或 citation 保证。当前包只绑定 pinned spec、repository disclaimer、license 和 SEJ discovery article；tag/release、package version、PR 与 checker maturity 等未捕获观察不能支持本包的规则或成熟度结论。

SEO ProCheck 只把已封存固定版本材料中的 bounded product hypotheses 纳入研究：corpus-relative comparison、近重复候选、source-led competitor headings、answer-extractability observations 和内链来源句。Field/lab、robots、logs、Schema、结构化 CLI 输出和 selftest 仍是未采纳研究笔记，除非其固定来源或独立 run receipt 随包闭合。工具数量与 selftest 结果不能写成已验证产品事实。拒绝固定阈值/统一分数、llms.txt/FAQ/Schema citation 承诺、未披露公共 CORS proxy、自动 merge/noindex/301 和无 control 因果判断。

本地运行时进一步执行两条治理：Conversion Insights 的固定 session/zero-conversion/engagement 阈值只触发 P2 调查，可见 CTA/copy/link 建议进入 UX Guard；Semrush On Page Ideas 的原始优先级只保留为 `sourcePriority`，任务统一为 P2 `experiment_hypothesis + propose`，不能直接 Apply。

论文支持机制，不证明 Google 当前使用同一算法。Vendor claim 只能生成 P2 experiment hypothesis。

采纳外部机制时，必须先进入固定的 claim-level ledger，再用 `references/research-adoptions.json` 的 `claimIds` 与 `claimDigests` 引用，并运行 `scripts/validate-research-adoptions.mjs`。Registry 用随包的受限 Draft 2020-12 解释器按 `research-claims.schema.json` 校验全部 39 条 claim，并校验 ledger/schema hash、claim 全文 digest、evidence class、治理来源 URL、随包 source snapshot 或不含远端正文的 observation receipt 的实算 SHA-256、支持与不支持、隐私出站、许可状态字段、权限、优先级上限、实现状态、负例和复核状态；交换 claim、偷换治理来源、伪造 hash 或 locator/symlink 逃逸都会失败。当前包保留 3 份许可边界明确的原始 snapshot 和 7 份远端观察回执；回执可绑定 URL、固定 revision、访问日期和观察到的正文 hash，但不能替代未打包正文的离线语义复核。当前两条 adoption 固定同一个 39-claim ledger，但各自仅直接引用其中 1 条 claim；其余 37 条不能借由 ledger 绑定被解释成已采纳。39 条 claim 当前均为 `under_review + pending`，不能被消费者当作 accepted。Accepted/rejected adoption 还必须有绑定 adoption/claim/source 的 review receipt，并从固定 reviewer registry 解析 active、in-scope、independent 声明；这验证 registry 内的授权声明，不认证真人身份，也不构成法律或许可意见。任何 `implementationState` 跳级还必须解析相应 module/export/entrypoint/fixture/runtime receipt。当前 reviewer registry 为空，OKF 与 SEO ProCheck 两条 adoption 均为 `review.status=pending`、`implementationState=specified`；这是可追溯研究包，不是独立专家背书或已连通 evaluator。

组件库 V2 registry 还把规则规格生命周期与证据接受状态分开：42 条规则可以保持 `specificationStatus=active`，表示 branch、适用条件和 evaluator contract 已写明；但只要任何来源 claim 仍为 pending，规则就必须是 `evidenceAcceptance=under_review` 且 `independentEvidenceAuthorized=false`。这类规则不得凭 registry 本身独立生成 blocker、授权 mutation 或声称 runtime 已实现。Legacy `status` 只镜像 `specificationStatus`，不能替代 evidence acceptance。

## 11. Alphane

`alphane.ai`：只用现有 blog 页面，不新增；结构与不可见 SEO 不改变 UI。任何 copy/component/navigation/link/CTA/首屏变化单独提案和审批。

`alphane.life`：允许在明确范围内优化内容与 IA，但不因关键词存在就扩量；英文、中文、日文按各自搜索表达处理；跨域链接必须真实帮助读者。

## 12. 读屏输出顺序

首段由结构化 `reportSummary` 固定按顺序表达：采集状态和覆盖窗口、最强允许结论、最大风险或证据缺口、下一步、apply/publish approval 状态，最后列出绑定的全部 material decision IDs。摘要状态和计数必须从完整 Decision Set 聚合；CLI renderer 会先运行完整 validator。不得先说分数、issue count 或表格。

后续顺序为：当前 production 决策与直接风险；unknown/partial；页面角色与 ownership；UX Guard；验收/rollback；研究 hypothesis；Outcome strongest permitted language。

读屏摘要不得从分数或“基础健康”开始，也不得隐去 needs-data 页面数或采集覆盖。

## 13. 验收 Checklist

- [ ] 所有 unknown numeric/boolean/list 保持 null/unknown
- [ ] 混合行的每个指标使用 `observedValues`；已知 sessions 不把空 conversions/CVR 变成 0
- [ ] GSC unavailable 保持 `searchRows=null`；只有绑定窗口内的完整真实空响应才报告 observed zero
- [ ] PageSpeed source、score 与 metric layer 冲突不产生 canonical verdict 或任务
- [ ] keyword-only 或词面重合 internal-link candidate 不进入 SEO P2 task
- [ ] partial 输出观察数、预期数、失败数
- [ ] P0/P1 满足 production direct evidence contract
- [ ] vendor/heuristic/hypothesis 未升级 P0/P1
- [ ] `allowNewPages=false`，除非有 site approval ID
- [ ] page-sensitive 决策有完整 `pageContext`；网络采集有披露的 `collectionProvenance`，不使用公共代理
- [ ] 可见/破坏性变更 proposal-only，有 Whole-Page Utility Gate、ledger-backed rollback 和 UX/a11y 证据要求
- [ ] Decision Record 不授予 apply/publish/rollback；action approval 独立、限时、single-use 且绑定 proposal hash
- [ ] implementation claim 未跳级
- [ ] technical PASS 与 Outcome 分离；推断状态只用版本化 allowlisted adapter
- [ ] Evidence verification 与 computation receipt 通过 anti-replay、严格日期、ledger hash、完整 binding 和独立 attester 检查
- [ ] summary 只引用已验证 decision IDs
- [ ] summary 覆盖全部 material decisions，状态/计数与底层聚合一致，自由文案不能授予 approval、runtime、blocker、建页或 Outcome 权限
- [ ] renderer 在输出前运行完整 Decision validator；无效记录不能直接渲染
- [ ] migrator 验证最终 candidate，拒绝覆盖源/facts/已有输出和超出 lossless range 的整数
- [ ] validator 正例通过，unknown-to-zero、假完整/not-applicable、vendor blocker、无 change 发布、deployment-as-outcome、自填 technical PASS、未解析 P0/policy、未批准建页、伪 UX artifact、虚构 ledger/trust root、空集合和 Schema drift 反例被拒绝

运行 `node scripts/selftest.mjs`、`node scripts/verify-migration.mjs`、`node scripts/validate-research-adoptions.mjs references/research-adoptions.json` 与 `node scripts/capture-research-sources.mjs references/research-adoptions.json`。Operation Stack selftest 为 `108/108`，安装副本为 `105/105`；三项差额仅是安装版不携带的 SUMMARY/DESCRIPTION/VERIFICATION 同步检查。自测覆盖 Decision/读屏、确定性 summary projection、公共 renderer API、权限、研究 claim/adoption/ledger/source receipt/reviewer、Schema drift、路径/符号链接和 missing-fixture 对抗路径；两个副本的迁移器均为当前实跑的 `41/41` 断言，并在目标输出目录重验相对 locator。每个负例必须命中预期错误语义，非零退出码本身不算验证成功。Fixture、claim ledger、reviewer registry、source snapshot、source receipt 与 evidence ledger locator 必须在解析 symlink 后仍位于当前包目录内；所有时间窗使用严格 ISO 日历和 offset 校验。

## 14. Release Boundary

本 skill 包可以独立安装和验证，但它不会自动修复上游运行时，也不会修改、发布或部署目标站。上线六树、UX Guard 或 apply/publish 能力前，必须实现并验证实际 API、DB、状态机和目标站 before/after evidence。
