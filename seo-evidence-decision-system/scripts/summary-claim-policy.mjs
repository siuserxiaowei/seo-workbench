export const CONCLUSION_KINDS = new Set([
  "release_blocked",
  "evidence_unknown",
  "observed_subset",
  "action_required",
  "manual_review",
  "limited_confidence",
  "bounded_scope"
]);

export const RISK_KINDS = new Set([
  "release_blocker",
  "evidence_unknown",
  "observed_subset",
  "action_required",
  "manual_review",
  "limited_confidence",
  "bounded_scope"
]);

export const NEXT_ACTION_KINDS = new Set([
  "resolve_release_block",
  "collect_evidence",
  "complete_manual_review",
  "resolve_required_action",
  "review_bounded_scope"
]);

const CONCLUSION_TEXT = Object.freeze({
  release_blocked: "A release-blocking decision is unresolved; only that blocked decision state is supported.",
  evidence_unknown: "Required evidence is unknown or unavailable; this record supports only the unresolved needs-data state and no complete-scope, runtime, or outcome conclusion.",
  observed_subset: "Only an observed subset is supported; unobserved scope remains unknown.",
  action_required: "At least one decision requires action; this record does not authorize apply, publish, deploy, or a positive outcome conclusion.",
  manual_review: "At least one decision requires manual review; this record does not authorize apply, publish, deploy, or a positive outcome conclusion.",
  limited_confidence: "The decisions are limited by low or unknown confidence; only their explicitly declared scope is supported.",
  bounded_scope: "Only the explicitly declared scope and status of the validated decisions are supported."
});

const RISK_TEXT = Object.freeze({
  release_blocker: "An unresolved structured policy block is release-blocking.",
  evidence_unknown: "The top evidence gap is unknown or unavailable required evidence.",
  observed_subset: "The top evidence gap is unobserved scope outside the observed subset.",
  action_required: "The top risk is an unresolved action-required decision.",
  manual_review: "The top risk is an unresolved manual-review decision.",
  limited_confidence: "The top evidence gap is low or unknown decision confidence.",
  bounded_scope: "No risk-free or complete-scope conclusion is projected beyond the declared decision scope."
});

const STATUS_RANK = Object.freeze({ blocked: 0, needs_data: 1, action_required: 2, manual_review: 3, pass: 4, not_applicable: 5 });
const COVERAGE_TEXT = Object.freeze({
  available: "All declared decision evidence rows are available for the declared mode scope.",
  partial: "Only part of the declared decision evidence scope was observed; remaining rows are unknown.",
  unavailable: "No usable decision evidence rows are available for the declared mode scope.",
  mixed: "The declared mode scope contains both available and incomplete decision evidence."
});

function summarizedDecisions(document) {
  const ids = new Set(document?.reportSummary?.decisionIds || []);
  return (document?.decisions || []).filter((decision) => ids.has(decision?.decisionId));
}

function selectNextDecision(decisions) {
  return decisions
    .map((decision, index) => ({ decision, index }))
    .sort((left, right) => {
      const releaseDelta = Number(right.decision?.priorities?.releaseBlocking === true) - Number(left.decision?.priorities?.releaseBlocking === true);
      if (releaseDelta) return releaseDelta;
      const statusDelta = (STATUS_RANK[left.decision?.status] ?? 99) - (STATUS_RANK[right.decision?.status] ?? 99);
      return statusDelta || left.index - right.index;
    })[0]?.decision || null;
}

function conclusionKind(decisions) {
  if (decisions.some((decision) => decision?.priorities?.releaseBlocking === true || decision?.status === "blocked")) return "release_blocked";
  if (decisions.some((decision) => decision?.collection?.valueState === "unknown" || decision?.collection?.state === "unavailable" || decision?.status === "needs_data")) return "evidence_unknown";
  if (decisions.some((decision) => decision?.collection?.valueState === "observed_subset" || decision?.collection?.state === "partial")) return "observed_subset";
  if (decisions.some((decision) => decision?.status === "action_required")) return "action_required";
  if (decisions.some((decision) => decision?.status === "manual_review")) return "manual_review";
  if (decisions.some((decision) => ["low", "unknown"].includes(decision?.confidence))) return "limited_confidence";
  return "bounded_scope";
}

function riskKind(decisions) {
  if (decisions.some((decision) => decision?.priorities?.releaseBlocking === true || decision?.status === "blocked")) return "release_blocker";
  return conclusionKind(decisions);
}

function nextActionKind(decision) {
  if (decision?.priorities?.releaseBlocking === true || decision?.status === "blocked") return "resolve_release_block";
  if (decision?.status === "needs_data" || decision?.collection?.valueState === "unknown" || decision?.collection?.state === "unavailable") return "collect_evidence";
  if (decision?.status === "manual_review") return "complete_manual_review";
  if (decision?.status === "action_required") return "resolve_required_action";
  return "review_bounded_scope";
}

function nextActionText(kind, decisionId) {
  const suffix = "This summary does not authorize apply, publish, deploy, runtime claims, or new pages.";
  if (kind === "resolve_release_block") return `Resolve the structured release block in decision ${decisionId}. ${suffix}`;
  if (kind === "collect_evidence") return `Collect and validate the evidence required by decision ${decisionId}. ${suffix}`;
  if (kind === "complete_manual_review") return `Complete the manual review required by decision ${decisionId}. ${suffix}`;
  if (kind === "resolve_required_action") return `Resolve the action required by decision ${decisionId} within proposal-only authority. ${suffix}`;
  return `Review decision ${decisionId} only within its declared scope. ${suffix}`;
}

export function deriveSummaryProjection(document) {
  const decisions = summarizedDecisions(document);
  const nextDecision = selectNextDecision(decisions);
  const strongestKind = conclusionKind(decisions);
  const topRiskKind = riskKind(decisions);
  const nextKind = nextActionKind(nextDecision);
  const nextActionDecisionId = String(nextDecision?.decisionId || "");
  return {
    projection: { strongestKind, topRiskKind, nextActionKind: nextKind, nextActionDecisionId },
    coverage: COVERAGE_TEXT[document?.reportSummary?.collection?.state] || "The declared decision evidence scope is unresolved.",
    strongestPermittedConclusion: CONCLUSION_TEXT[strongestKind],
    topRiskOrGap: RISK_TEXT[topRiskKind],
    nextAction: nextActionText(nextKind, nextActionDecisionId)
  };
}
