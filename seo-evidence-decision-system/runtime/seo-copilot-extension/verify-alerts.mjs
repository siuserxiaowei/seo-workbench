import { buildAlerts, mergeAlertState, summarizeAlerts, updateAlertRecord, validateAlertProofRef } from "./alerts.mjs";
import { gscImportedSnapshot } from "./test-helpers/gsc-fixtures.mjs";

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const db = {
  semrushImports: [
    {
      id: "position_1",
      kind: "position_tracking",
      host: "example.com",
      rows: [
        { sourceType: "position_tracking", keyword: "ai roleplay app", position: "", previous: 8, difference: "", status: "lost", url: "https://example.com/ai-roleplay" },
        { sourceType: "position_tracking", keyword: "character ai alternative", position: 12, previous: 5, difference: -7, status: "down", url: "https://example.com/character-ai-alternative" }
      ]
    },
    {
      id: "backlink_1",
      kind: "backlink_audit",
      host: "example.com",
      rows: [
        { sourceType: "backlink_audit", sourceUrl: "https://spam.example/bad", targetUrl: "https://example.com/ai-roleplay", sourceHost: "spam.example", rawToxicScore: 82, toxicScore: 82, vendorAction: "disavow", recommendedAction: "disavow", heuristicReviewBand: "elevated_review", derivationSource: "vendor_export", evidenceClass: "vendor_claim", reviewStatus: "manual_review", automationPermission: "propose", priorityCeiling: "P2" }
      ]
    },
    {
      id: "ai_1",
      kind: "ai_visibility",
      host: "example.com",
      rows: [
        { sourceType: "ai_visibility", prompt: "best ai roleplay app", platform: "chatgpt", model: "gpt-5", modelVersion: "2026-07", locale: "en", region: "US", capturedAt: "2026-07-30", sampleId: "alert-sample-1", answerText: "Competitor", answerComplete: true, mentionedBrand: false, competitorsMentioned: ["Competitor"], citationUrls: [] }
      ]
    }
  ],
  trafficSnapshots: [
    gscImportedSnapshot({
      id: "traffic_1",
      host: "example.com",
      source: "gsc_csv",
      sourceLabel: "GSC CSV",
      rows: [
        { query: "best ai roleplay app", page: "https://example.com/ai-roleplay", clicks: 2, impressions: 6000, ctr: 0.0003, position: 4.2 }
      ]
    })
  ],
  siteAudits: [
    {
      id: "site_audit_1",
      host: "example.com",
      issues: [
        { priority: "P0", category: "indexability", title: "Noindex page", url: "https://example.com/noindex", reason: "meta robots noindex" }
      ]
    }
  ],
  tasks: [
    { id: "task_1", host: "example.com", priority: "P1", status: "done", title: "Rewrite title", url: "https://example.com/ai-roleplay", proof: { required: true, status: "missing" } }
  ]
};

const alerts = buildAlerts(db, { host: "example.com", generatedAt: "2026-06-17T00:00:00.000Z" });

check("alerts generated", alerts.length >= 6);
check("ranking lost alert", alerts.some((alert) => alert.type === "ranking_lost" && alert.source === "position_tracking"));
check("ranking drop alert", alerts.some((alert) => alert.type === "ranking_drop"));
check("P2 traffic heuristic does not become an alert", !alerts.some((alert) => alert.source === "gsc_traffic"));
check("site audit alert", alerts.some((alert) => alert.source === "site_audit" && alert.priority === "P0"));
check("missing proof alert", alerts.some((alert) => alert.type === "missing_proof"));
check("backlink alert", alerts.some((alert) => alert.type === "backlink_risk"));
check("backlink alert remains P2 propose-only", alerts.filter((alert) => alert.type === "backlink_risk").every((alert) => alert.priority === "P2" && alert.automationPermission === "propose" && alert.reviewStatus === "manual_review"));
check("ai visibility alert", alerts.some((alert) => alert.type === "mention_gap"));
check("AI alert stays P2 propose-only and preserves success boundary", alerts.filter((alert) => alert.type === "mention_gap").every((alert) => alert.priority === "P2" && alert.automationPermission === "propose" && alert.hypothesisStatus === "awaiting_followup" && alert.successBoundary.includes("does not prove")));
check("alerts carry verification", alerts.every((alert) => alert.verification));
check("alerts are open", alerts.every((alert) => alert.status === "open"));

const summary = summarizeAlerts(alerts);
check("summary counts open", summary.open === alerts.length);
check("summary counts source", summary.sourceCounts.position_tracking >= 2);

const acknowledged = updateAlertRecord(alerts[0], { status: "acknowledged", owner: "SEO", dueDate: "2026-06-30" });
check("alert can be acknowledged", acknowledged.status === "acknowledged" && acknowledged.owner === "SEO" && Boolean(acknowledged.acknowledgedAt));

let weakResolvedRejected = false;
try {
  updateAlertRecord(alerts[0], { status: "resolved", note: "Handled manually." });
} catch (error) {
  weakResolvedRejected = error.message.includes("structured proofRef");
}
check("alert resolved weak note rejected", weakResolvedRejected);

let arbitraryUrlRejected = false;
try {
  updateAlertRecord(alerts[0], { status: "resolved", note: "https://example.com/anything" });
} catch (error) {
  arbitraryUrlRejected = error.message.includes("structured proofRef");
}
check("arbitrary URL is not accepted as alert proof", arbitraryUrlRejected);

const resolved = updateAlertRecord(alerts[0], { status: "resolved", note: "Reviewed the later import.", proofRef: { type: "import", id: "import_position_123", observedAt: "2026-06-20" } });
check("alert can be resolved with structured proof", resolved.status === "resolved" && resolved.proofRef.id === "import_position_123" && Boolean(resolved.resolvedAt));

let invalidRejected = false;
try {
  updateAlertRecord(alerts[0], { status: "closed" });
} catch (error) {
  invalidRejected = error.message.includes("invalid alert status");
}
check("invalid alert status rejected", invalidRejected);

const merged = mergeAlertState(alerts, [acknowledged]);
check("merge keeps previous state", merged.some((alert) => alert.id === acknowledged.id && alert.status === "acknowledged"));
const changedEvidence = { ...alerts[0], evidence: { ...alerts[0].evidence, current: 99 }, evidenceFingerprint: "changed-fingerprint" };
const reopened = mergeAlertState([changedEvidence], [resolved]);
check("changed evidence reopens resolved alert", reopened[0].status === "open" && reopened[0].resolvedAt === "" && reopened[0].note.includes("Reopened"));

const otherHostAlerts = buildAlerts(db, { host: "other.com" });
check("host filter isolates alerts", otherHostAlerts.length === 0);
const unknownAiDb = JSON.parse(JSON.stringify(db));
unknownAiDb.semrushImports = [{ id: "ai_unknown", kind: "ai_visibility", host: "example.com", rows: [{ sourceType: "ai_visibility", prompt: "unknown", mentionedBrand: "unknown" }] }];
check("unknown AI mention never creates alert", !buildAlerts(unknownAiDb, { host: "example.com" }).some((alert) => alert.source === "ai_visibility"));

const manualTrafficDb = JSON.parse(JSON.stringify(db));
manualTrafficDb.trafficSnapshots = [{ id: "manual_traffic", host: "example.com", source: "manual", sourceLabel: "Manual traffic", verified: false, rows: db.trafficSnapshots[0].rows }];
const manualTrafficAlerts = buildAlerts(manualTrafficDb, { host: "example.com", generatedAt: "2026-06-17T00:00:00.000Z" });
check("manual traffic does not create traffic alerts", !manualTrafficAlerts.some((alert) => alert.source === "gsc_traffic"));

const twoSourceDb = JSON.parse(JSON.stringify(db));
twoSourceDb.semrushImports.find((item) => item.kind === "backlink_audit").rows.push({ ...twoSourceDb.semrushImports.find((item) => item.kind === "backlink_audit").rows[0], sourceUrl: "https://spam.example/other" });
const twoSourceAlerts = buildAlerts(twoSourceDb, { host: "example.com", generatedAt: "2026-06-17T00:00:00.000Z" }).filter((alert) => alert.type === "backlink_risk");
check("backlink alerts keep distinct source URLs", twoSourceAlerts.length === 2 && new Set(twoSourceAlerts.map((alert) => alert.key)).size === 2);

const validatedProof = validateAlertProofRef(db, alerts[0], { type: "import", id: "position_1" });
check("proof validator binds resolution to an existing applicable artifact", validatedProof && validatedProof.id === "position_1" && validatedProof.collection === "semrushImports");
let missingArtifactRejected = false;
try {
  validateAlertProofRef(db, alerts[0], { type: "import", id: "not_in_db" });
} catch (error) {
  missingArtifactRejected = error.message.includes("was not found");
}
check("well-shaped but nonexistent proof artifact is rejected", missingArtifactRejected);

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}
