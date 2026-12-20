# PRD: SEO Decision Workflow

> **Superseded by V2:** 本文保留为早期小白决策工作流记录。新的权威六树、证据账本、UX Guard、Agent 权限和因果验收规范见 [PRD-seo-evidence-decision-system-v2.md](./PRD-seo-evidence-decision-system-v2.md)。

## Problem And Goal

The SEO tool library is functionally broad: it covers page audits, crawl/index gates, GSC evidence, keyword and content workflows, backlinks, competitors, AI visibility, local/international SEO, task proof, reports, and verifiers. The current weakness is not lack of modules. The weakness is that a beginner or business user can still be dropped into a module-and-button ocean before they understand what matters next.

Goal: turn the tool from a feature-complete SEO workbench into a decision-complete SEO workflow. The default user experience must answer:

1. Can this page or site be seen by search systems?
2. What are the top three actions now?
3. What data or proof is missing?
4. How will we know the work is truly verified?

## Users And Audience

- Beginner SEO user: wants a small set of safe next actions without understanding every module.
- SEO operator: imports GSC/Semrush/SERP/GA4/log/PageSpeed data and turns it into tasks.
- SEO expert: needs deeper modules, diagnostics, and exports.
- Developer or maintainer: uses verifiers, PRD coverage, DB restore, framework patch handoff, and debug views.
- Manager/client: reads action-oriented reports and proof requirements.

## Product Blueprint

### Product Modules And Boundaries

- Beginner Decision Surface
  - Owns first-screen action prioritization and simplified navigation.
  - Does not hide data integrity warnings.
  - Must not expose verifier/DB/PRD maintenance controls by default.

- Workbench Action Center
  - Owns ordered next actions, status labels, target controls, and proof requirements.
  - Control board remains available but collapsed by default for beginner mode.

- SEO Workflow Tree
  - Owns the organizing layer: Visibility, Growth, Proof.
  - Must output user-facing decisions before expert counts.
  - Must preserve no-fake-data and looper boundaries.

- Reports
  - Owns business-readable action report and technical appendices.
  - Must lead with top actions, blocked data, and verification requirements.

- Evidence And Proof Policy
  - Owns traceable proof, readiness proof, boundary proof, outcome proof, and redaction rules.
  - Existing implementation is distributed across `workbench-api.mjs`, `verification-center.mjs`, and report builders; future work should centralize it.

- Industry And Schema Layer
  - Future module family for ecommerce, publisher/media, SaaS, directory/marketplace, YMYL, local service, and UGC/community.

### Implementation Phases

Phase 1 P0: Decision workflow shell
- Beginner mode reduces visible tab noise.
- Workbench control board is collapsed by default.
- Action status labels are Chinese and action-oriented.
- SEO Workflow Tree report leads with user decisions.
- Add validation strings to static verifier.

Phase 2 P0/P1: Report and journey harness
- Add `verify-beginner-journey.mjs`.
- Report first page becomes action report.
- Preserve technical appendices for expert users.

Phase 3 P1: Professional depth
- Add industry template/schema vocabulary.
- Add GSC segmentation: brand/non-brand, country, device, page template, directory, query intent, time window.

Phase 4 P2: Research depth
- Deepen SERP/competitor analysis by SERP feature shape, entity coverage, content block comparison, and page type.

## Definition Of Best

1. User clarity
   - Beginner first screen exposes no more than 3-5 primary actions.
   - Workbench buttons are not the default experience.

2. Evidence correctness
   - No module may present estimates, readiness, imported observations, or boundary decisions as verified SEO outcomes.

3. Decision completeness
   - Every top action must include why it matters, where to act, and how to verify.

4. Maintainability
   - Navigation, verifier registry, proof policy, and report sections must not drift silently.

5. Professional depth
   - The tool must grow through industry templates and evidence contracts, not random new modules.

## Success Metrics

- Beginner mode static verifier confirms expert-only tabs/controls are hidden or secondary by default.
- Workbench Action Center appears before control board and the control board has an explicit expand/collapse affordance.
- SEO Workflow Tree section includes Visibility/Growth/Proof decisions and next actions before counts.
- Report and UI continue to pass existing no-fake-data verifiers.
- Future UX verifier proves the beginner journey from current page audit to task proof.

## Functional Requirements

### FR1 Beginner Navigation

- In beginner mode, primary navigation should emphasize Overview, Traffic, Issues, and Workbench.
- Expert/developer/utility tabs should be visually secondary or hidden until the user chooses expert/developer/manager mode.
- Existing tab panels remain available; this is a presentation/gating change, not feature deletion.

### FR2 Workbench Control Board

- Workbench must lead with Action Center.
- The large control board must be collapsible and collapsed by default.
- The disclosure label must make clear that it opens advanced controls.
- Action Center buttons should still focus the exact target controls.

### FR3 Action Status Language

- Internal statuses may remain `ready`, `needs-data`, `blocked`, `done`.
- User-facing labels in Chinese beginner UI:
  - `ready`: 可以做
  - `needs-data`: 缺数据
  - `blocked`: 被卡住
  - `done`: 已完成

### FR4 SEO Workflow Tree User Output

- Report section must lead with:
  - Visibility decision
  - Growth decision
  - Proof decision
  - Next round actions
- Counts and best-practice fit may remain, but below the user decisions.
- It must preserve integrity text: tree organizes evidence and does not fabricate raw facts or authoritative acceptance.

### FR5 PRD And Validation

- PRD must include blueprint, feature/technical tree, implementation checklist, acceptance checklist, harness, rollout, rollback, assumptions.
- PRD validator must pass.

## Non-Functional Requirements

- Accessibility: disclosure, hidden tabs, action cards, and reports must remain screen-reader compatible.
- Safety: no new external calls for this P0 work.
- Compatibility: existing button IDs and event listeners must remain.
- Maintainability: P0 changes must be small and verifier-backed.
- Privacy: no new secret or token exposure.

## Non-Goals

- Do not remove advanced SEO modules.
- Do not add live scraping of Google, AI platforms, Maps, or Semrush.
- Do not claim AI visibility, local SEO, international SEO, or GSC readiness as verified outcomes without imported/verified evidence.
- Do not implement ecommerce/publisher modules in Phase 1.

## Edge Cases And Failure Modes

- Workbench offline: Action Center may show blocked state, but advanced controls remain collapsed and no local write is claimed.
- User switches to expert/developer/manager mode: secondary tabs must reappear without losing the current audit.
- User jumps from Action Center to a visually hidden beginner tab: `switchTab` still activates the requested panel; beginner gating is presentation, not route deletion.
- Browser or screen reader has limited custom behavior: native `<details>` remains keyboard-accessible.
- Empty SEO Workflow Tree evidence: report must show Needs data/Needs proof instead of accepted outcomes.
- Existing report consumers expect counts: expert counts remain below the decision layer.
- Static verifier drift: checks must fail if PRD, beginner gating, advanced disclosure, or tree decisions disappear.

## Core Flows

### Beginner First Visit

1. User opens popup.
2. User sees page verdict, screen-reader/action summary, workflow guide, and a small primary navigation set.
3. User clicks next action.
4. Tool opens the relevant tab/control.
5. User sees proof requirements before marking work verified.

### Workbench Workflow

1. User opens Workbench.
2. User sees Action Center.
3. User expands advanced controls only when needed.
4. User imports or refreshes evidence.
5. User generates tasks and later attaches proof.

### Report Workflow

1. User exports report.
2. First report section explains top actions and proof requirements.
3. SEO Workflow Tree translates evidence into Visibility/Growth/Proof decisions.
4. Technical module details remain available below.

## Interfaces And Data Contracts

### UI Contracts

- `body[data-mode]` and `.copilot-shell[data-mode]` expose the active display mode: `beginner`, `expert`, `developer`, or `manager`.
- `.secondary-tab` and `.secondary-tabs` mark navigation entries that are not part of the beginner primary path.
- `.advanced-workbench-controls` wraps the full Workbench control board in a native disclosure.
- Existing tab buttons keep their `data-tab` values and all existing panels keep their IDs.
- Existing Workbench buttons keep their IDs so Action Center focus targets and command finder entries do not break.

### Report Contracts

- `seoWorkflowTreeSection(tree)` accepts the existing `buildSeoWorkflowTree` output.
- The report must expose a `### Decisions` subsection before expert counts.
- Each tree decision contains label, state, reason, and next action.
- Expert counts and best-practice source cards remain available below the decision layer.

### State Contracts

- Internal statuses remain stable: `ready`, `needs-data`, `blocked`, `done`, `candidate_ready`, `needs_evidence`.
- User-facing beginner labels may be localized, but must not change stored status values.
- No readiness status may be treated as verified outcome proof.

## Feature And Technical Tree

```text
SEO Decision Workflow
├── Beginner Decision Surface
│   ├── Simplified navigation
│   │   ├── UI: hide secondary tabs in beginner mode
│   │   ├── State: `currentMode`
│   │   └── Validation: static strings and UI closure still pass
│   ├── Today's actions
│   │   ├── UI: workflow guide and action center
│   │   ├── Data: current audit fixes, GSC readiness, Workbench health
│   │   └── Validation: top actions include why/where/proof
├── Workbench Action Center
│   ├── Ordered action list
│   │   ├── Implementation: `buildWorkbenchActionItems`
│   │   ├── Status mapping: Chinese labels
│   │   └── Validation: no fake data copy remains
│   └── Advanced control disclosure
│       ├── UI: `<details>` around control board
│       ├── CSS: disclosure styling
│       └── Validation: button IDs preserved
├── SEO Workflow Tree
│   ├── Visibility decision
│   │   ├── Data: crawl/index, sitemap/canonical, rendering/schema
│   │   └── Validation: P0 blocker creates open line
│   ├── Growth decision
│   │   ├── Data: keyword, content, competitor, backlink, AI, conversion
│   │   └── Validation: missing GSC/keyword evidence stays needs-data
│   └── Proof decision
│       ├── Data: tasks, proof, outcomes, reports
│       └── Validation: looper cannot mark authoritative acceptance
└── Harness And Release
    ├── Static verifier
    ├── Report builder verifier
    ├── Workflow tree verifier
    └── Future beginner journey verifier
```

## Harness Specification

### Product Acceptance Harness

- Check beginner mode first screen: primary actions are visible before advanced controls.
- Check Workbench: Action Center precedes collapsed advanced controls.
- Check report: SEO Workflow Tree starts with Visibility/Growth/Proof decisions.

Pass threshold: all launch-blocking flows can be completed without exposing fake outcomes.

### Engineering Test Harness

- `node verify-static.mjs`
- `node verify-report-builder.mjs`
- `node verify-seo-workflow-tree.mjs`
- `node verify-popup-runtime.mjs` when UI changes touch runtime rendering.

Pass threshold: all relevant verifier checks pass.

### Eval Harness

Golden cases:
- P0 blocker present -> Visibility is blocked.
- Missing GSC/keyword evidence -> Growth is needs data.
- Done task missing proof -> Proof is needs proof.
- Empty DB -> no accepted outcome.

Pass threshold: no golden case may be reported as verified.

### Agent/Runtime Harness

- Looper can write evidence, candidates, logs, backlog.
- Looper cannot write authoritative acceptance or verified outcome.
- All generated recommendations must carry missing evidence and repair route.

### Observability Harness

- Action Center copy includes status, target, proof requirement.
- Reports include integrity boundaries.
- Verification center flags missing/weak proof.

### Release Harness

- P0 changes are reversible CSS/HTML/report changes.
- Rollback by removing beginner tab gating and details wrapper.
- Post-release run static, report, workflow tree, PRD validator.

## Checklist 1: Feature And Technical Implementation

- [x] PRD created with blueprint, tree, harness, checklists.
- [x] Beginner mode hides or de-emphasizes secondary expert tabs.
- [x] Workbench control board is collapsed by default behind advanced controls disclosure.
- [x] Action status labels are Chinese and action-oriented.
- [x] SEO Workflow Tree report starts with user decisions.
- [x] Static verifier checks beginner gating and advanced controls disclosure.
- [x] Report verifier checks user-facing tree decisions.
- [x] Existing button IDs and event listeners remain intact.
- [x] No fake outcome wording introduced.

## Checklist 2: Acceptance And Validation

- [x] `python3 ~/.codex/skills/prd-skills/scripts/validate_prd_harness.py PRD-seo-decision-workflow.md` passes.
- [x] `node verify-static.mjs` passes.
- [x] `node verify-report-builder.mjs` passes.
- [x] `node verify-seo-workflow-tree.mjs` passes.
- [x] `node verify-popup-runtime.mjs` passes or failure is unrelated and documented.
- [x] `node verify-beginner-journey.mjs` passes.
- [x] Beginner UX still has access to advanced modules through mode switch or disclosure.
- [x] Report still includes technical details below action summary.
- [x] Data integrity language still blocks fabricated clicks, rankings, AI mentions, revenue, and outcomes.

## Acceptance Criteria

- A beginner user can open the popup and see a small primary path without reading the full tool library.
- Workbench no longer starts as a wall of buttons.
- SEO Workflow Tree explains decisions before counts.
- All new user-facing status labels are clear in Chinese.
- Existing verifiers pass.

## Rollout, Monitoring, Rollback

Rollout:
- Ship Phase 1 behind existing `currentMode = "beginner"` behavior.
- Expert/developer/manager modes retain access to full navigation.

Monitoring:
- Watch verifier failures, UI closure checks, and user reports about missing controls.
- Inspect generated reports for action-first ordering.

Rollback:
- Remove beginner tab gating CSS.
- Remove `<details>` wrapper around control board.
- Restore previous `seoWorkflowTreeSection` output.

## Assumptions

- The target user language for beginner UI is Chinese with English expert terms allowed in parentheses.
- No external API behavior changes are required for Phase 1.
- Existing untracked worktree state is intentional and must not be reverted.

## Open Questions

- Should expert/developer mode be persisted across popup sessions?
- Should industry templates become one module or a profile-driven rules engine?
