# SEO Evidence Decision System · v2.6 本地修订

版本复核日 2026-12-20。请先读 [本轮变更](CHANGELOG-2.6.md)、[使用说明](QUICKSTART.md) 和 [当前验收](TESTS-2.6.md)。下文为群内 v2.5 历史原文，原有日期、安装状态、测试数字和预期仅适用于当时版本。

---

# SEO Evidence Decision System V2.5 - Summary

版本：2.5

状态：Skill 决策契约与 fail-closed validator 已实现；完整六树产品 runtime 尚未实现
研究与审计基准日：2026-07-30

## 一句话结论

SEO skill 现在不再只靠文字提醒“未知不是 0”。P0/P1、runtime、可见/破坏性改动、技术验证和 Outcome 必须使用结构化 Decision Record，并通过随包 Schema 与语义 validator；证据角色被拆开，部分或不可用采集不能输出整站绿色结论。本包自检只证明相应 fixtures，不等于完整六树 V2 已上线，也不等于 SEO outcome 已改善。

## 本轮优化

1. 升级到 `Decision Record 2.3`：把目标站 observation、规则来源、实现证明、技术验证和结果指标分开，并分离 SEO impact、operational urgency、review priority 与 release policy。
2. 新增 fail-closed 真值表：`unavailable -> needs_data`；`partial` 只能描述观察子集，不能输出全范围 `0 / none / pass / healthy / blocked`。
3. 收紧 P0/P1：必须是当前 production 的直接观察、可复现、含受影响数与分母、验收和复测；vendor/heuristic/hypothesis 不能靠叠加升级。
4. 新增 runtime 证明阶梯：`specified -> source_present -> exported -> wired -> integration verified -> runtime verified -> production observed`，不可跳级。
5. 分离 technical PASS 与 SEO outcome：没有后续可比指标时始终是 `awaiting_followup`。
6. 可见/破坏性变更继续 proposal-only；新页面默认关闭，UX Guard、apply 和 publish 分别控制。
7. 保留 Alphane 约束：`alphane.ai` 不新增 blog，结构/不可见改动不改变 UI；`alphane.life` 可优化内容，但仍需 locale、ownership、duplicate 与 UX 证据。
8. 收紧外部研究：OKF 的五类 trust area 只进入证据治理；SEO ProCheck 的工具 inventory 只作为待复核产品模式样本，固定分数、公共代理、自动 301/noindex 和无控制因果判断均拒绝吸收。
9. Outcome Validation 升至 `2.1.0`：task 自填模型、变更前 outcome、缺 implementation proof、观察/推断方向冲突或缺 computation receipt 均不能得到 causal 标签；正确的 equivalence interval 可以跨 0，但必须完整落在预先声明 bounds 内。
10. Conversion Insights 的固定会话/参与率阈值降为 P2 investigation；Semrush On Page Ideas 的 vendor priority 只保留 provenance，运行任务统一封顶 P2。两者都不能直接加 CTA、重写首屏或应用厂商建议。
11. Decision validator 现在读取随包 Schema，遇到不支持的新关键字直接失败；负例覆盖 unknown-to-zero、假完整 coverage、vendor-only blocker、metadata 自授权 publish、checkbox-only causal、空 decision set 和 Schema drift。
12. 优先级拆成 SEO impact、operational、review 和 release policy 四条线；数据管道或 verifier 故障不再能伪装成目标站 SEO P0。
13. 强引用必须使用真实 SHA-256；P0/P1、policy blocker、technical PASS、UX Guard、rollback、建页批准与 inference artifacts 必须经本地 evidence ledger 做引用/文件完整性校验。因果证据还必须使用命令行外部固定的 trust root 与 attester registry；Decision 自建 registry、别名互证、虚构 ID、占位 hash、自签 `verified=true` 会失败。
14. 修复 selftest 假绿：负例不再只检查非零退出码，还必须存在于磁盘并命中预期错误语义；轻量子模式会探测一个确定不存在的 fixture，确认缺文件不能冒充“已正确拒绝”，且不会复制整棵 Skill 后递归运行全套测试。
15. 新增 Whole-Page Utility Gate：可见 SEO 提案必须先记录页面任务、受众、首屏承诺、主 CTA、阅读流、移动约束和读屏路径；score-only、CTA 竞争、移动/读屏退化或冻结 UI 都会被拒绝。
16. 新增 research-adoption registry，并绑定组件库 `39` 条 claim-level ledger 的固定快照：OKF 与 SEO ProCheck 的采纳项同时绑定 `claimIds`、claim 全文 digest、evidence class、治理来源 URL 与观察到的 body hash；可再分发的 `captured` 来源必须解析随包原始快照并离线复算 SHA-256，不随包分发远端正文的 `partial` 来源必须解析本地 observation receipt。交换 claim、偷换来源、64 位假 hash 或包外符号链接都会失败，vendor 只能保持 P2 `experiment_hypothesis + propose`。
17. 语义评审不再靠 `semanticReviewer` 字符串自报：accepted/rejected 必须绑定 reviewedAt、rationale、adoption/claim/source digest、随包 receipt，以及固定 registry 中 active、in-scope、independent reviewer。当前 reviewer registry 没有已授权 reviewer，所以两条研究采纳继续诚实保持 pending。
18. 新增 `ResearchClaim` Schema 和 maturity proof contract：39 条 pending claim 统一为 `under_review`；`active` 必须有 accepted accuracy review，`runtime_verified/production_observed` 必须解析真实 module/export/entrypoint/fixture/receipt/environment，伪 evaluator 或 64 位假 hash 不再能全绿。
19. 竞品采集覆盖不再把“碰到上限”伪装成“已截断”：分别输出 `limitReached`、`totalEligible`、`truncated` 和 `truncationStatus`，总量未知时截断也保持 `null`。
20. Decision Record 权限上限收紧到 `patch_preview`；apply/publish/rollback 改为独立、限时、single-use 且绑定 proposal hash 的 approval contract。即使省略 `change` 也不能自授权。
21. 页面敏感决策加入 `pageContext`，网络采集加入 `collectionProvenance`；页面角色、UI freeze、读屏路径、出站目标、同意和 request log 不再只存在于散文说明。
22. 混合指标加入字段级 `observedValues`：已知 sessions 与空白 conversions 可以并存，未知 conversions/CVR 保持 `null`，不能生成“零转化”结论。
23. 非因果推断状态也收紧：`likely_improvement`、`regressed`、`no_measurable_change` 只接受版本化 allowlisted adapter；任意模型名称不能升级观察差异。
24. Public proxy 明确机器阻断；任何网络证据必须带 connector、目的主机、数据类别、凭据状态、披露、同意和 ledger-backed request log。
25. 新增四模式路由：`target_site`、`tool_library`、`research_ingestion`、`outcome_review`。组件库审计与研究任务不再被迫虚构站点、locale 或六树全量结果。
26. 四模式不再只靠文字路由：顶层 `modeContext` 按 `target_site`、`tool_library`、`research_ingestion`、`outcome_review` 分别验证必需范围；组件库和研究使用 `not_measured`，不能伪造目标站 observation/outcome。
27. GSC、GA4、Semrush 等证据明确拆成 collection state、evidence tier、integrity 与 provider authentication；可用的用户导入仍是 `imported_export`，不能冒充 live/provider API。
28. GSC 明确区分“尚未取得 Search Analytics 证据”和“在已声明完整观察窗口内真实返回 0 行”：前者保持 `null / needs_data`，只有后者才可报告 observed zero；source label 不能冒充已验证的 GSC provenance。
29. PageSpeed 导入收紧分数和来源契约：避免 Lighthouse score 二次归一化，拒绝非法数值、source 子串冒充、显式 source 冲突以及 generic/typed 同层指标冲突；冲突数据不能生成 field/lab verdict 或任务。
30. Internal Link Graph 只有真实 orphan、weak 或 deep 图问题才能进入 P2 任务；keyword map、单个泛词或普通词面重合最多生成无优先级候选，不能把健康页面变成 SEO issue。
31. Evidence Trust 与 computation receipt 增加 anti-replay、严格日历日期和完整 binding：claim、payload、source revision、generation、artifact、verifier、scope、verdict、输入输出、ledger integrity 与独立 attester 任一不匹配即 fail closed。
32. 修复 PRD V2 registry 漂移：39 条 pending claim 的 lifecycle 统一为 `under_review`；42 条规则保留 active specification，但新增 `evidenceAcceptance=under_review` 与 `independentEvidenceAuthorized=false`，规格存在不再冒充独立证据授权。
33. Source verification fingerprint 与 claim lifecycle 同步重算；新增 lifecycle mismatch、rule evidence acceptance laundering 和 legacy status drift 三个对抗用例。
32. 新增结构化 `reportSummary`，机器校验 coverage/window、最强结论、风险缺口、下一步、独立 apply/publish 状态和全部 material decision IDs；状态与计数必须由完整决策集聚合，不能隐去风险 decision 或把 unknown 洗成 0。
33. `render-report-summary.mjs` CLI 先运行完整 Decision validator，再按固定顺序输出五类信息和绑定 decision IDs；`2.2 -> 2.3` migrator 验证最终 candidate、默认 no-clobber、拒绝源/facts alias、已有输出和不安全大整数。`strict-time.mjs` 拒绝不存在的日历日期和非法时区 offset。
34. 接通目标页 JavaScript 扫描：Popup 的站点抓取请求进入本机 Workbench Site Crawl API，由 Chrome/CDP 执行页面脚本；raw HTML 与 rendered DOM 使用同一字段解析契约，逐页保存 hash、浏览器、时间、final URL、主文档和 comparison，并写入 JSON/SQLite、Workflow Tree、报告、Popup 与读屏摘要。
35. JavaScript 证据 fail closed：未请求、浏览器缺失、超时、脚本/资源失败、逐页 artifact 缺失或 aggregate 不一致都不能变成 `0`、健康或 Googlebot 结论；单次 observed delta 只进入 P2 manual review，不自动创建修复任务。
36. 新增网络目标和进程真实性防线：入口、重定向、子 sitemap、最终 URL 与 Chrome 子资源拒绝非 HTTP(S)、userinfo、私网/回环/metadata 等目标；Chrome 与 verifier Workbench 必须确认新实例身份和进程 close。DNS 仍是预检查而非 socket IP pinning，因此不宣称完全关闭 DNS rebinding。

## 当前真实能力

| 能力 | 当前状态 | 边界 |
|---|---|---|
| Skill 工作流、六树、页面类型、优先级和研究边界 | 已写入 skill | 这是 Agent 决策政策，不代表所有 evaluator 已运行 |
| Decision Record 2.3 JSON Schema | 已加入 | 定义 modeContext、reportSummary、分离优先级、证据和 Outcome 字段；语义禁令由 validator 补充 |
| 摘要 renderer / 迁移器 / 严格时间 | `integration_fixture_verified` | Operation Stack selftest 108/108、安装版 105/105、迁移 41/41；三项差额仅为可选运维文档同步检查；没有迁移 production 记录，也没有生成目标站事实或 Outcome |
| `validate-decisions.mjs` | 已实现并覆盖 needs-data、页面上下文、出站、优先级、建页、UI、runtime、ledger、外部 trust root 与 Outcome 对抗用例 | 验证本地 artifact 完整性和配置的信任边界；不能证明上游来源内容本身为真，也不能自动修复采集器 |
| Research claim/adoption schema/validator | `integration_fixture_verified`：2 条 adoption 固定 39-claim ledger 与 ResearchClaim Schema，并各自直接引用其中 1 条 claim；另绑定 3 份可离线复算的原始快照、7 份不含远端正文的 observation receipt 和 reviewer registry | 39 条 claim 均为 `under_review + pending`，两条 adoption 均为 `review.status=pending + implementationState=specified`；receipt 只证明观察记录绑定，不提供远端正文离线语义复核；Schema/字段/许可状态和 registry 声明也不等于法律意见、真人身份认证、accepted rule support、独立语义评审或 runtime |
| OKF / SEO ProCheck 研究边界 | 已吸收 | 仅作为治理或产品模式，不是排名/citation 规则 |
| Outcome Validation V2.1 | focused runtime + adversarial tests 已实现 | 只校验已绑定 definition/outcome/proof/receipt 的输入；并不自动运行 BSTS/DiD 模型 |
| Conversion / On Page Ideas UI guard | focused runtime + tests 已实现 | 固定阈值和 vendor priority 只生成 P2 proposal；可见变更仍需真实 UX Guard 与审批 |
| 上游 Site Audit/Crawler/Collector | focused adversarial fixes 已落地并经全量 verifier 重跑 | sitemap child/partial/truncation、crawl/graph coverage、URL-only/空白 body、unknown status 与消费链保持 fail closed；PASS 只覆盖现有 fixtures |
| 目标页 JavaScript 渲染 | `integration_fixture_verified`：本机 Chrome/CDP、Site Crawl API、JSON/SQLite restart、Tree、报告、Popup、读屏摘要 | 只证明保存的 localhost fixture capture；不证明 Googlebot 渲染、收录、排名、流量、转化、收入或 production-wide coverage |
| 渲染网络/进程安全 | enumerated target-policy、CDP interception 与 child close fixtures 通过 | DNS 预检查未把 socket 固定到已验证 IP，不能宣称彻底关闭 DNS rebinding；外层进程被 SIGKILL 时也不能执行内部清理 |
| 页面/流量/性能/链接消费链 | focused runtime + adversarial tests 已重验 | GSC 使用 hash-bound provenance；PageSpeed source/score/metric conflict、健康图机械内链、proof/unknown 聚合已收紧；仍不构成目标站 Outcome |
| 六树 V2 API、DB governance、Target-site UX Guard 状态机 | specification-only | 不得称为已上线或 runtime verified；因果 receipt 的正向独立 attester 路径仍是 fixture 验证，生产 provisioning 未接通 |
| 目标站排名、收录、流量、citation、转化 | 未由本轮测量 | 本轮没有目标站修改或部署，不能声称改善 |

## 对盲人用户最重要的变化

- 先读证据是否完整，再读风险或分数。
- 稀疏 CSV、失败 sitemap、截断 crawl、失败语言页不能先报“基础健康”；当前读屏摘要会先报 `needs_data` 页面数。
- `Verified` 必须说明验证了哪个技术 postcondition；不能等同 SEO 改善。
- 可见改动是否通过 UX Guard、apply/publish 是否批准，要在技术明细之前表达。
- 可见改动还必须先说明页面整体任务和用户收益；SEO 分数本身不能授权新增内容块或 CTA。

## 验证

```bash
python3 ~/.codex/skills/.system/skill-creator/scripts/quick_validate.py \
  skills/seo-evidence-decision-system

node skills/seo-evidence-decision-system/scripts/validate-decisions.mjs \
  decision-records.json

node skills/seo-evidence-decision-system/scripts/selftest.mjs

node skills/seo-evidence-decision-system/scripts/verify-migration.mjs

node skills/seo-evidence-decision-system/scripts/validate-research-adoptions.mjs \
  skills/seo-evidence-decision-system/references/research-adoptions.json
```

当前 Operation Stack selftest 共 `108/108`，安装副本为 `105/105`；三项差额仅是安装版不携带的 SUMMARY/DESCRIPTION/VERIFICATION 同步检查。完整包覆盖四模式、Decision/读屏、确定性 summary projection、权限、研究 claim/adoption/ledger/source receipt/reviewer、Schema drift、路径/符号链接和 missing-fixture 对抗路径；每项负例都必须命中预期错误语义，不能只靠非零退出码冒充通过。新增重点包括数组和不完整 observed-value 的 unknown-to-zero、摘要遗漏 material decision、计数归零与安全整数溢出、自由摘要越权、renderer 公共 API 绕过完整 validator、不可再分发远端正文的 receipt 边界，以及非法研究日期、自报或未注册 reviewer、伪造 maturity proof 和无 receipt verified mapping。

组件库第一轮完整修复日志为 `55/55 suites、4155 PASS / 0 FAIL`，第二轮为 `55/55 suites、4247 PASS / 0 FAIL`，后续 V2.5 打包快照为 `55/55 suites、4486 PASS / 0 FAIL`；这些都只属于各自绑定的历史源码。JavaScript 渲染与真实性修复后，当前工作树已单独重验核心链：真实 Chrome/API/JSON/SQLite verifier `56/56`、逐页 artifact gate `20/20`、网络目标策略 `41/41`、Chrome 生命周期 `6/6`、Popup runtime `45/45`、Popup/读屏逻辑 `99/99`，均为 `0 FAIL`。本轮并发运行曾使一次全量 harness 的源码快照失去冻结性，因此不沿用或伪造新的 `59/59` 全量数字；发布级全量计数保持待一次真正冻结、无并发写入的顺序重跑。Decision Record 2.2 到 2.3 的 fail-closed 迁移器已有 `41/41` 历史绑定断言通过，并在实际输出目录再次解析相对 evidence locator。

任何 verifier PASS 都只证明当前 Skill 快照上的相应 fixtures，不证明完整六树 V2、目标站部署、排名、收录、流量、citation、转化或收入结果。Causal state 额外要求可读取且 hash 匹配的 evidence ledger、外部固定 trust root 与独立 attester registry；这些机制证明 artifact/授权链完整性，不证明数据内容本身真实或因果模型正确。

详细契约见 [DESCRIPTION.md](DESCRIPTION.md)，Agent 执行规则见 [SKILL.md](SKILL.md)。
