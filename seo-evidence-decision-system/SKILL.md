---
name: seo-evidence-decision-system
description: Evidence-led SEO audit, prioritization, change governance, and outcome interpretation. Use for full-site SEO reviews, SEO component-library audits, GSC/GA4/Semrush/crawl evidence synthesis, content or index-worthiness decisions, technical and on-page proposals, AI visibility or backlink interpretation, SEO Agent research ingestion, or any SEO change that must preserve the target site's UI, accessibility, approvals, and causal boundaries.
---

# SEO Evidence Decision System

Turn SEO observations into bounded, testable decisions. The page's job and user experience outrank checklist scores.

## 2026-12-20 · v2.6 本地版

先读 [搜索更新和复核清单](references/search-202612.md) 与 [运行方法](QUICKSTART.md)。2026 年 12 月核心更新实际推送为 12 月 2–18 日 PT，12 月 8–9 日反垃圾更新与其重叠。2027 年 1 月仅预告。处理跨期问题前重新核对官方事件总览和具体进度，公告时间不能当作推送起点。第一轮复核至少等到 12 月 26 日 PT 且报告完整。算法归因不得由单周涨跌推出。

- 处理 GSC AI 时使用 scripts/review-cli.mjs 生成请求或离线核对。Web、Web 多模态、Discover 及各自 overall / generativeAi 分开。不要把 AI 数值再加到总量上。API 的零、报表导出占位零和无数据必须区分。未知的站点控制、索引或摘要资格不能标成通过。
- 复杂任务按约束、实测、替代方案和适用边界组织。先确定页面用途，不能为问法变体大量造页，也不为 FAQ、字数或供应商分数发布修改。不要把第三方预测当作搜索事实。
- 对 Alphane 用本版 examples/december/alphane-review.json 和 alphane-briefs-v26.json 作为待审清单。旧资料只在 fixtures 留档。地址变更必须复核内容、授权和实际目标。保留既有站点约束。
- 下面的 Decision Record 2.3 治理流程保持有效。CLI 输出是辅助观测，不代替正式记录、审批或业务成效。未核验的旧版阈值和自动生成的任务只能作为调查线索，禁止据此发布。

## Mode Routing

Choose one primary mode and name omitted branches. Do not invent data to complete a nominal six-tree audit.

- `target_site`: declare site, locales, templates, conversion paths, evidence window, `allowNewPages`, UI-freeze state, and authorized scope.
- `tool_library`: declare repository, entrypoint, consumers, fixtures, and verification scope. Target-site facts and SEO outcome remain `not_measured`.
- `research_ingestion`: declare fixed revision, claim locators, license, privacy/egress, supported mechanism, forbidden extrapolations, and intended evaluator.
- `outcome_review`: declare intervention, primary metric, comparable windows, instrumentation, control/counterfactual, confounders, and guardrails.

## Core Workflow

1. Route the task and record its mode-specific scope.
2. For `target_site`, default to `allowNewPages=false` and record whether visible UI is frozen. Before visible work, capture audience, page job, primary task, first-viewport promise, primary CTA, navigation role, reading flow, visual density, mobile constraints, and screen-reader path.
3. Collect direct or imported evidence. Prefer a reachable `seo-evidence-collector.mjs`, named first-party connector, authorized browser session, or explicit import. Record collection as `available`, `partial`, or `unavailable`; missing and failed values stay unknown. Never use an undisclosed public proxy.
4. Record provenance, egress, evidence window, observed/expected/failed scope, and applicable page type/role. A source label, parser success, or user-set `verified=true` is not provider authentication.
5. Evaluate only applicable branches with real gates. Return a reasoned `not_applicable` when a branch has no evaluator; do not manufacture completeness.
6. Produce Decision Record `2.3` gates with `status`, `ruleIds`, `evidenceRefs`, `reason`, `nextAction`, `confidence`, and `automationPermission`. Validate material records before presenting them.
7. Keep all changes at proposal or preview until their UX guard, approval, rollback, and after-validation requirements are satisfied. Never silently apply or publish.
8. Separate collection, rule support, implementation proof, technical verification, later observed outcome, and causal inference.

### JavaScript rendering evidence

When target-page JavaScript rendering is in scope, require the reachable local Site Crawl path and per-page artifacts: raw/rendered hashes, browser identity, timestamps, final URL, main-document response, snapshots, and a same-document comparison. An aggregate `available` label or browser executable on disk is only readiness, not rendered evidence.

Treat not requested, browser missing, timeout, blocked requests, runtime/resource failures, missing raw/rendered evidence, final-URL mismatch, and aggregate/per-page drift as `needs_data`, `partial`, or `unavailable`. Preserve unknown counts as `null`; never create an automatic repair task from a single observed raw/rendered delta. A local Chrome capture is not Googlebot rendering, indexation, ranking, traffic, conversion, revenue, or causal evidence.

## Six Trees

- **Visibility**: HTTP/robots/rendering -> indexability/canonical -> discovery -> interpretation -> index worthiness.
- **Demand & Relevance**: multi-intent -> SERP shape -> personalized difficulty -> page ownership -> topic and near-duplicate coverage.
- **Experience & Conversion**: visual baseline -> first viewport/CTA -> mobile/a11y/CWV -> SEO block inflation -> conversion proof.
- **Authority & Citation**: internal graph -> editorial backlinks -> entity facts -> repeated AI mention/citation observations -> offsite evidence.
- **Experiment & Outcome**: hypothesis -> baseline -> control/counterfactual -> confounders -> observed or causal result -> rollback and learning.
- **Governance & Research**: claim ledger -> rule registry -> permissions -> diff/approval -> verifier integrity -> proof acceptance.

## Non-Negotiable Guards

- Unknown never becomes zero, false, pass, healthy, no demand, or no links. Partial evidence supports only observed-subset facts.
- Target-page JavaScript conclusions require a real browser attempt plus internally consistent per-page raw/rendered hashes, browser identity, timestamps, final URL, main-document response, snapshot, comparison, and aggregate reconciliation. Browser readiness, aggregate labels, static HTML, failed captures, or partial captures cannot become rendered-DOM pass/healthy; a local capture is never Googlebot, indexation, ranking, traffic, or outcome proof.
- SEO P0/P1 needs current direct production evidence, affected scope and denominator, a credible impact chain, and repeatable validation. Operational urgency, review urgency, and release blocking stay separate from SEO impact.
- Title, description, H1, canonical, alt, Schema, word count, age, year tokens, density, readability, and fixed CTR curves are contextual observations, not universal blockers or outcome proof.
- Resolve page type, role, intent, and approved owner before content, duplication, Schema, FAQ, heading, or internal-link advice. Unapproved inference cannot block or authorize a new route.
- The **Whole-Page Utility Gate** rejects score-only visible changes, competing CTAs, mobile or screen-reader regression, unknown user benefit, and all visible work while `uiFrozen=true`. Invisible work must preserve visible DOM, first viewport, CTA hierarchy, interaction, and accessibility.
- Permission order is `read -> propose -> patch_preview -> apply_local -> publish_external -> rollback`. Decision Records cannot grant apply, publish, or rollback. Apply and Publish require separate, scoped, proposal-bound approvals.
- Task completion, verifier PASS, repair, or deployment does not prove ranking, indexation, clicks, citation, conversion, revenue, or causality. Without valid inference use `observed_change`, `statistically_uncertain`, or `awaiting_followup`; causal language requires a credible control/counterfactual, diagnostics, interval, guardrails, and independently verified evidence.
- Vendor claims and local heuristics cannot independently create blockers. Research adoption remains proposal-only until its fixed sources, claim-level ledger, semantic review, evaluator, adversarial fixtures, and runtime proof all resolve.

## Read References When Needed

- Before P0/P1, visible/destructive changes, runtime claims, verification, or outcomes, read [references/decision-contract.md](references/decision-contract.md) and validate with `node scripts/validate-decisions.mjs <decision-file.json>`.
- Before adopting a paper, vendor pattern, OKF, SEO ProCheck, or another Agent, read [references/research-boundaries.md](references/research-boundaries.md), validate the ledger with [references/research-claims.schema.json](references/research-claims.schema.json), and run `node scripts/validate-research-adoptions.mjs references/research-adoptions.json`. `under_review` or pending is not accepted rule support. Use OKF v0.2 only for internal evidence-artifact governance; it is not a target-page SEO rule.
- Before implementation claims, read [references/runtime-capability-map.md](references/runtime-capability-map.md). Source presence is not runtime verification.
- The integrated Chrome extension and local Workbench runtime live at [runtime/seo-copilot-extension/](runtime/seo-copilot-extension/). Before loading or running it, read [runtime/INTEGRATION.md](runtime/INTEGRATION.md); it is a local implementation source, not an authorization to crawl broadly, connect GSC, modify a target site, or report SEO outcomes.
- For Alphane work, read [references/alphane-policy.md](references/alphane-policy.md): `alphane.ai` uses only existing Blog inventory, UI stays unchanged unless separately approved, and new pages remain disabled by default.

## Accessible Output

For a screen-reader user, populate `reportSummary` with collection state/window/coverage, strongest permitted conclusion, top risk or evidence gap, next action, separate Apply/Publish state, and every material decision ID. Render those fields in that order as the first paragraph with `node scripts/render-report-summary.mjs <decision-file.json> --locale=zh-CN`. Do not begin with a score, issue count, or dense table.

Then present production risks, unknowns, page ownership, UX/accessibility and approval state, proposals and rollback, research hypotheses, and outcome follow-up.

## Validate The Skill

Run:

```bash
node scripts/selftest.mjs
node scripts/verify-migration.mjs
node scripts/validate-research-adoptions.mjs references/research-adoptions.json
node scripts/capture-research-sources.mjs references/research-adoptions.json
```
