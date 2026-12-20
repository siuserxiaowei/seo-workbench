# SEO Evidence Decision System · v2.6 本地修订

版本复核日 2026-12-20。请先读 [本轮变更](CHANGELOG-2.6.md)、[使用说明](QUICKSTART.md) 和 [当前验收](TESTS-2.6.md)。下文为群内 v2.5 历史原文，原有日期、安装状态、测试数字和预期仅适用于当时版本。

---

# SEO Evidence Decision System V2.5 - Verification

验证日期：2026-08-04

验证范围：当前 Operation Stack Skill 工作树、本机安装副本，以及 SEO 工具库当前工作树；桌面压缩包在最终同步后重新生成并独立校验

## Packaged Skill

Decision Record 2.3 的验证面新增 `modeContext`、`reportSummary` 与 `not_measured`。四模式和读屏首段不再只由说明文字约束。

- `quick_validate.py`：通过。
- Operation Stack `node scripts/selftest.mjs`：108/108 通过；完整日志 SHA-256 为 `2a9de2d058124ef17745f0f8179671888cd097b6fb7efc427da6da8e8eb2c992`。
- `node scripts/verify-migration.mjs`：41/41 通过；2.2 到 2.3 迁移缺事实、遇到非法日历日期/不安全整数/无效 candidate 时 fail closed；拒绝源/facts alias、覆盖已有输出及重定位后失效的 evidence locator，不授予 apply/publish。日志 SHA-256 为 `44cbdebd93bd17a17cb9dfdb399d5026eee0b8cd8bfa913678f9539147be90e0`。
- 本机安装版 `node scripts/selftest.mjs`：105/105 通过；完整日志 SHA-256 为 `f4c25df0245a1e561ac86e92d8bfdfb41b5712823c1b5e81af2e0697d61ecb98`。与 Operation Stack 的三项差额仅是安装版不携带的 SUMMARY/DESCRIPTION/VERIFICATION 同步检查。
- `node scripts/validate-research-adoptions.mjs`：2/2 adoption records 通过 claim-ledger + ResearchClaim Schema、claim digest、evidence class、治理来源 URL/离线 source snapshot hash、reviewer registry 声明、maturity proof、结构、权限、隐私、许可状态字段与 outcome-boundary 校验。两条 adoption 固定含 39 条 `under_review` claim 的同一 ledger，但各自只直接引用其中 1 条；这不构成法律意见、真人身份认证或其余 37 条 claim 的采纳。
- `node scripts/capture-research-sources.mjs`：3/3 可再分发的原始 source snapshots 与 7/7 不打包远端正文的 observation receipts 通过本地文件、远端正文观察 hash 和回执 SHA-256 绑定校验。`partial` 表示正文未随 Skill 分发，不表示已离线复核正文语义。
- `node --check`：11 个 `.mjs` script 全部通过语法检查。

Operation Stack 的 108 项 selftest 包括确定性 summary projection、coverage/counts/material-decision completeness、安全整数与聚合溢出、renderer CLI 和公共 API full validation、modeContext change-authority、action approval registry/scope/expiry/rollback/single-use、研究来源 receipt、局部否定后的语义越权、成熟度 proof 和伪造 approver/非法日期反例。核心分组如下：

- 4 个 Decision 正例。
- 40 个静态 Decision/读屏负例，并另有动态 summary/renderer/authority 反例。
- 1 个 structurally valid bounded research-adoption 用例。
- 1 个 research escalation 负例。
- 1 个 packaged research-source hash 正例。
- report-summary renderer 的顺序、false-completeness、非法日期和完整 validator 路径。
- summary projection/coverage/count aggregate/material-decision omission/自由摘要越权反例。
- 1 个 modeContext apply/publish 越权反例。
- 12 个 research ledger/source/reviewer/maturity 反例：claim-ledger 路径逃逸、claim-ledger 符号链接逃逸、claim 交换、治理来源篡改、source hash 篡改、source 符号链接逃逸、self-review、未注册 reviewer、伪 production/evaluator、rejected/stale maturity、非法研究日期和篡改 Claim Schema。
- 1 个 unsupported Schema keyword 漂移反例。
- 2 个 evidence locator 路径/符号链接逃逸反例。
- 9 个 Skill/contract/research/ResearchClaim Schema/Decision Schema/summary/description/verification/agent surface 同步检查；不含运维文档的副本会跳过相应可选检查。
- 1 个 missing-fixture meta-test。

负例不只要非零退出，还必须命中预期错误语义。缺失 fixture 不能冒充“正确拒绝”。新增覆盖字段级 unknown-to-zero、公共代理出站、缺页面整体上下文、任意 inference adapter、包外 locator 路径逃逸，以及只有 hash 外观而缺少 keyboard/focus/name/landmark/live-region/reflow/text-spacing/读屏复核的伪 UX/a11y artifact。

## Competitor Collector

- `quick_validate.py`：通过。
- `node scripts/collect-competitor-pages.mjs --selftest`：16/16 通过。

覆盖 robots user-agent/longest-match/query 规则、robots 不可用时保持 unknown、稳定 source ID/content hash、网络失败不伪造 HTTP status、失败页不伪造测量值、coverage/truncation 边界以及 `alphane.ai` existing-blog-only policy handoff。

## Focused Runtime Evidence

### 2026-08-04 Runtime Source Integration

桌面 `/Users/mac/Desktop/seo-evidence-decision-system-bade386.zip`（SHA-256 `8d0f1ef69627228c682c4640bf34bc7583eb0700fe8f79da625d57f720fc6028`）的 174 个 Chrome Extension / local Workbench 源文件已导入 `runtime/seo-copilot-extension/`，并保留为嵌套的 implementation source；V2.5 的 Decision Record、research ledger、approval 与 outcome 契约仍是包根的权威治理层。导入后在该嵌套目录完成以下离线验证：

- 174 个 `.mjs` / `.js` 文件均通过 `node --check`。
- `verify-static.mjs` 与 `verify-logic.mjs` 通过。
- `verify-workbench.mjs` 通过：以隔离的 localhost Workbench、临时 token 和 fixture key 测试 token、离线网络、secret redaction、JSON/SQLite 持久化和 task/proof 边界；没有向外部服务请求。
- `verify-javascript-renderer.mjs`、`verify-network-target-policy.mjs`、`verify-chrome-cdp-lifecycle.mjs` 与 `verify-popup-runtime.mjs` 均通过，全部为本机 Chrome 与 localhost fixture 范围。
- 包根的 `selftest.mjs`（108 项）、迁移验证（41 项）、research adoption validator 与 source capture verifier 在导入后再次通过。

导入后的具体权限、凭据与结果边界见 `runtime/INTEGRATION.md`。这些验证不表示 extension 已加载、Workbench 已启动、GSC 已授权、外部网络已访问，或任何目标站已被抓取、修改或获得 SEO 结果。

当前源树在 2026-07-30 两轮完整修复和后续收口后，继续完成目标页 JavaScript 渲染链与真实性门禁修复。旧的 suite 数字只保留为其绑定源码快照；本轮当前证据如下：

- Verifier suites：`55/55` 独立逐文件通过；每个文件都产生至少一条 PASS，零断言会失败而不是算通过。
- 第一轮 verifier assertions：`4155 PASS / 0 FAIL`；日志 `/tmp/seo-verifiers-round1.log`，SHA-256 `a9ee7d3b14beb40a42608acd64b9c8e869aa1bc153e825993a8ff45002fb25e8`。
- 第二轮 verifier assertions：`4247 PASS / 0 FAIL`；日志 `/tmp/seo-verifiers-round2-final.log`，SHA-256 `58758aa83d471db7dd26dbc47137f0a72ca5d99b83827d8732dffb0ea10324d8`。
- 发现并修复旧 frozen evidence 漂移：claim Schema 要求 pending claim 使用 `under_review`，但旧 ledger 仍为 `active`；rule Schema 已要求 lifecycle/evidence acceptance 字段，旧 registry 未迁移，source fingerprint 因而失配。没有放宽 verifier，而是迁移 registry、重算 source binding 并新增 3 个对抗测试。
- 历史 V2.5 工作树 verifier assertions：`4486 PASS / 0 FAIL`，55 个 suite；完整日志 SHA-256 `77737cae387dc70ac4f94019c97c89668bb83badf8136bd012864ead5146f825`。该结果不再描述当前源码。
- 当前核心 JavaScript 运行链逐项重验：`verify-javascript-renderer.mjs` 56/56、`verify-rendering-truth-gates.mjs` 20/20、`verify-network-target-policy.mjs` 41/41、`verify-chrome-cdp-lifecycle.mjs` 6/6、`verify-popup-runtime.mjs` 45/45、`verify-logic.mjs` 99/99，均为 exit 0 与 0 FAIL。
- `verify-javascript-renderer.mjs` 使用真实本机 Chrome、localhost CSR/redirect/subresource fixtures、Workbench API、JSON/SQLite 重启回读，并在结束后检查 fixture profile 移除；该证据只绑定当次本地 fixture。
- 本轮曾有并发 verifier/编辑进程启动，导致一次全量 harness 运行期间源码发生变化；该运行不满足 frozen-source 条件，已明确作废，不能作为 `59/59` 或当前全量 PASS 证据。发布级全量计数、TSV、source manifest 与 hash 等待一次无并发写入的顺序重跑。
- PRD V2：`2029/2029` 通过；adversarial verifier：`37/37` 通过；PRD harness 通过。
- 组件库 Draft 2020-12 Schema：`3/3` 通过，当时隔离环境使用 `jsonschema 4.25.1`。本 Skill 的 ResearchClaim Schema 另用已有隔离环境的 `jsonschema 4.26.0` 和 `FormatChecker` 对 39 条 claim 交叉验证，Schema 自校验与实例验证均为 0 errors，未安装全局依赖。
- Source checker unit tests：通过；PRD V2 adversarial verifier tests：`37/37` 通过。

断言数字由各自运行输出中的 `PASS ` / `FAIL ` 行重新计数。`4155`、`4247`、`4278` 与 `4486` 都只保留为历史修复证据；当前工作树只声明上面的 focused verifier 结果，不把失去冻结性的并发全量运行冒充发布证据。最终桌面包的包级 manifest 不包含自身；ZIP 文件的 SHA-256 必须在每次重打包后于包外重新计算。这些证据仍只证明所绑定的源码快照与 fixtures。

59 个 suite 包含以下重点 runtime verifier：

- `verify-outcome-validation-v2.mjs`
- `verify-evidence-trust.mjs`
- `verify-content-quality.mjs`
- `verify-pagespeed-insights.mjs`
- `verify-internal-link-graph.mjs`
- `verify-seo-workflow-tree.mjs`
- `verify-prd-v2.mjs` (`2029/2029`)
- `verify-javascript-renderer.mjs` (`56/56`)
- `verify-rendering-truth-gates.mjs` (`20/20`)
- `verify-network-target-policy.mjs` (`41/41`)
- `verify-chrome-cdp-lifecycle.mjs` (`6/6`)

第二轮新增或加严的重点反例包括：GSC unknown 与 observed zero 分离；PageSpeed score/source/metric conflicts；健康图上的 keyword-only internal-link task 禁止；Evidence Trust 的 claim/payload/source/generation anti-replay 与严格日期；computation receipt 的完整 ledger、hash、assertion、timeline 和独立 attester binding。

## Proof Boundary

### 2026-08-04 GLOBAL-02 Design Intelligence Adaptation

桌面 `/Users/mac/Desktop/GLOBAL-02-design-skills-backup-2026-07-23.zip` 仅作为设计参考采集与许可治理工作流来源；其中没有可复用的网站实现、视觉资产或组件包，因此本次没有复制 Global 02 专有 UI 或素材。运行时新增本地 `Design Intelligence` 注册表、受限计划和 hash-only 回执：仅 `public_no_login` 的元数据/深链来源可以进入最多 50 条的计划；登录、付费、robots 禁止和条款待审来源保持 policy hold。任何计划都不会执行网络请求，也不保存页面正文、截图、媒体、设计文件、凭据或 Cookie。

- `node verify-design-intelligence.mjs`：通过，包括 public/paid policy gate、名称派生稳定 source key、限量计划、hash-only receipt、去重，以及 UI/API 本地边界。
- `node scripts/run-verifiers.mjs --suite=quick`：通过；清单包含该 verifier，避免 runtime allowlist 与磁盘漂移。
- `node verify-workbench-logic.mjs`、`node verify-verifier-manifest-v2.mjs`、`node --check design-intelligence.mjs`、`node --check popup.js`、`node --check workbench-api.mjs`：通过。
- 在 `SEO_COPILOT_DISABLE_EXTERNAL_NETWORK=true` 下使用隔离 localhost Workbench API 实测：popup 风格的来源登记自动生成稳定 key，限量计划只选择公开来源，回执只保存 SHA-256 且 `mediaStored=false`。没有发起远程采集。
- 包根 `node scripts/selftest.mjs`（108 项）、`node scripts/verify-migration.mjs`（41 项）、research adoption validator 和 source capture verifier：通过。

浏览器视觉预览在本轮环境中不可用，故没有将其表述为已完成的视觉验证；上述证据只绑定本地源码、离线 verifier 和 localhost API 行为。

这些 PASS 只证明当前源码和 fixtures 的指定行为。读屏 `reportSummary` verifier 证明结构与边界，不证明任意自由文本都正确。它们不证明：

- 完整六树 V2 API、DB governance 或持久化 Target-site UX Guard 已上线。
- PageSpeed URL ownership、所有多层 lab/origin consumer 或完整 raw LHR 已全面审计。
- `alphane.ai` 或 `alphane.life` 已被修改或部署。
- 排名、收录、流量、AI citation、转化或收入已改善。
- OKF 或 SEO ProCheck 的机制是 Google Search 排名信号。
- 本机 Chrome fixture 等同 Googlebot 渲染、生产全站覆盖、收录或排名证据。
- DNS rebinding 已被完全关闭；当前没有 raw-fetch/Chrome socket 到预验证 IP 的连接绑定 receipt。

Claim ledger 的 39 条记录仍是 `status=under_review` 与 `accuracyReview.status=pending`；Adoption registry 中两条记录仍是 `implementationState=specified` 与 `review.status=pending`。它们是有边界的研究输入，不是 accepted 规则支持、blocker、部署授权或 SEO outcome 证明。

组件库 Rule Registry 的 42 条记录仍是 active specifications，但全部为 `evidenceAcceptance=under_review`、`independentEvidenceAuthorized=false`。Active specification 只表示规则设计可评审，不表示证据已独立接受、evaluator 已运行或规则可独立阻断/改站。
