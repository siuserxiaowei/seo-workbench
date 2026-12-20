import { buildVerificationCenter } from "./verification-center.mjs";
import { gscImportedSnapshot } from "./test-helpers/gsc-fixtures.mjs";

const db = {
  audits: [
    {
      id: "audit_after",
      evidenceId: "ev_after",
      host: "example.com",
      url: "https://example.com/no-title",
      checkedAt: "2026-06-17T10:00:00.000Z",
      score: 90,
      fixes: []
    }
  ],
  siteAudits: [
    {
      id: "site_audit_latest",
      host: "example.com",
      pageCount: 2,
      issueCount: 1,
      taskCount: 1,
      issues: [
        { priority: "P1", category: "snippet", title: "Description too short", url: "https://example.com/done-proof" }
      ]
    }
  ],
  urlInspections: [
    {
      id: "url_inspection_latest",
      host: "example.com",
      rowCount: 1,
      taskCount: 0,
      rows: [
        { severity: "ok", category: "indexed", url: "https://example.com/no-title", coverageState: "URL is on Google" }
      ],
      summary: { acceptedExclusions: 0 }
    }
  ],
  trafficSnapshots: [
    gscImportedSnapshot({
      id: "traffic_latest",
      host: "example.com",
      source: "gsc_csv",
      capturedAt: "2026-06-17",
      totals: { clicks: 10, impressions: 100 },
      rows: [
        { query: "example keyword", page: "https://example.com/no-title", clicks: 2, impressions: 50, position: 8 }
      ]
    })
  ],
  semrushImports: [
    {
      id: "position_latest",
      kind: "position_tracking",
      host: "example.com",
      rowCount: 1,
      rows: [
        { keyword: "example keyword", position: 8, url: "https://example.com/no-title" }
      ]
    }
  ],
  gscReadinessSnapshots: [
    {
      id: "gsc_readiness_latest",
      host: "example.com",
      status: "needs_setup",
      mode: "service_account_readiness",
      createdAt: "2026-06-17T11:00:00.000Z",
      searchRows: 0,
      serviceAccount: { status: "valid_service_account_key" },
      lastNetworkCheck: { status: "google_api_unreachable" },
      lastRun: { mode: "dry_run", ok: false, diagnostic: { category: "network_unreachable" } }
    }
  ],
  verifierRuns: [
    {
      id: "verifier_run_latest",
      suite: "quick",
      startedAt: "2026-06-17T11:30:00.000Z",
      finishedAt: "2026-06-17T11:31:00.000Z",
      ok: true,
      passed: 1,
      failed: 0,
      results: [
        {
          file: "verify-static.mjs",
          ok: true,
          passCount: 300,
          failCount: 0,
          finishedAt: "2026-06-17T11:31:00.000Z"
        }
      ],
      summary: { status: "passed" }
    }
  ],
  tasks: [
    {
      id: "task_verified",
      host: "example.com",
      priority: "P1",
      priorityScore: 75,
      status: "verified",
      title: "Fix title",
      url: "https://example.com/no-title",
      createdAt: "2026-06-17T09:00:00.000Z",
      proof: { required: true, status: "provided", note: "ev_after" }
    },
    {
      id: "task_done_missing",
      host: "example.com",
      priority: "P1",
      priorityScore: 75,
      status: "done",
      title: "Fix missing proof",
      url: "https://example.com/missing-proof",
      createdAt: "2026-06-17T09:00:00.000Z",
      proof: { required: true, status: "missing" }
    },
    {
      id: "task_invalid_verified",
      host: "example.com",
      priority: "P0",
      priorityScore: 100,
      status: "verified",
      title: "Invalid verified",
      url: "https://example.com/invalid",
      createdAt: "2026-06-17T09:00:00.000Z",
      proof: { required: true, status: "missing" }
    },
    {
      id: "task_weak_note_verified",
      host: "example.com",
      priority: "P1",
      priorityScore: 75,
      status: "verified",
      title: "Weak proof note verified",
      url: "https://example.com/weak-note",
      createdAt: "2026-06-17T09:00:00.000Z",
      proof: { required: true, status: "provided", note: "Fixed and checked manually." }
    },
    {
      id: "task_recheck",
      host: "example.com",
      priority: "P1",
      priorityScore: 75,
      status: "done",
      title: "Done with proof but issue remains",
      url: "https://example.com/done-proof",
      createdAt: "2026-06-17T09:00:00.000Z",
      proof: { required: true, status: "provided", note: "published PR" }
    },
    {
      id: "task_gsc_setup",
      host: "example.com",
      priority: "P1",
      priorityScore: 75,
      status: "todo",
      source: "gsc_readiness_setup",
      category: "data_pipeline",
      title: "同步 GSC Search Analytics 到本机 SQLite",
      createdAt: "2026-06-17T09:00:00.000Z",
      proof: { required: true, status: "missing" }
    },
    {
      id: "task_data_readiness_setup",
      host: "example.com",
      priority: "P1",
      priorityScore: 75,
      status: "todo",
      source: "data_readiness_setup",
      category: "data_pipeline",
      title: "导入合法 Semrush/Ahrefs 关键词与竞品 CSV",
      createdAt: "2026-06-17T09:00:00.000Z",
      proof: { required: true, status: "missing" }
    },
    {
      id: "task_prd_coverage_setup",
      host: "example.com",
      priority: "P1",
      priorityScore: 75,
      status: "todo",
      source: "prd_coverage_setup",
      category: "verification",
      title: "运行 verifier 验证：verify-static.mjs",
      why: "PRD capability has verifier files but no latest local run proof.",
      how: "Run verify-static.mjs in Verifier Run Center.",
      impact: { prdCapability: "PRD Coverage Center" },
      createdAt: "2026-06-17T09:00:00.000Z",
      proof: { required: true, status: "missing" }
    },
    {
      id: "task_prd_external_boundary",
      host: "example.com",
      priority: "P2",
      priorityScore: 35,
      status: "todo",
      source: "prd_coverage_setup",
      category: "external_dependency",
      title: "外部依赖确认：Google Request Indexing",
      why: "Google does not expose a general Request Indexing API.",
      how: "Record the product boundary and manual owner decision.",
      impact: { prdCapability: "Indexing workflow boundary" },
      createdAt: "2026-06-17T09:00:00.000Z",
      proof: { required: true, status: "missing" }
    },
    {
      id: "task_prd_external_boundary_proof",
      host: "example.com",
      priority: "P2",
      priorityScore: 35,
      status: "todo",
      source: "prd_coverage_setup",
      category: "external_dependency",
      title: "外部依赖确认：Semrush paid exports",
      why: "Semrush export limits depend on account permissions.",
      how: "Record the platform boundary and owner decision.",
      impact: { prdCapability: "Semrush paid export boundary" },
      createdAt: "2026-06-17T09:00:00.000Z",
      proof: {
        required: true,
        status: "provided",
        note: "External boundary proof attached for Semrush paid export boundary. Boundary: this proof documents the dependency and does not prove the dependency is solved.",
        evidenceId: "external_boundary:semrush_paid_export"
      }
    },
    {
      id: "task_prd_external_boundary_invalid_verified",
      host: "example.com",
      priority: "P1",
      priorityScore: 70,
      status: "verified",
      source: "prd_coverage_setup",
      category: "external_dependency",
      title: "外部依赖确认：Live connector boundary",
      why: "Live connector depends on owner permission.",
      how: "Record the platform boundary and attach real connector proof later.",
      impact: { prdCapability: "Live connector boundary" },
      createdAt: "2026-06-17T09:00:00.000Z",
      proof: {
        required: true,
        status: "provided",
        note: "External boundary proof attached for live connector boundary. Boundary: this proof documents the dependency and does not prove the dependency is solved.",
        evidenceId: "external_boundary:live_connector"
      }
    }
  ]
};

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const snapshot = buildVerificationCenter(db, { host: "example.com", generatedAt: "2026-06-17T12:00:00.000Z" });

check("snapshot ok", snapshot.ok === true);
check("summary counts tasks", snapshot.summary.tasks === 11);
check("summary counts verified", snapshot.summary.verified === 1);
check("summary counts done missing proof", snapshot.summary.doneMissingProof === 1);
check("summary counts invalid verified", snapshot.summary.invalidVerified === 3);
check("summary counts needs recheck", snapshot.summary.needsRecheck === 1);
check("verified row has proof", snapshot.taskRows.some((row) => row.id === "task_verified" && row.closureState === "verified" && row.proofStatus === "provided"));
check("done missing proof row not closed", snapshot.taskRows.some((row) => row.id === "task_done_missing" && row.closureState === "done_missing_proof"));
check("invalid verified row blocked by proof rule", snapshot.taskRows.some((row) => row.id === "task_invalid_verified" && row.closureState === "invalid_verified"));
check("weak note-only verified row blocked by proof rule", snapshot.taskRows.some((row) => row.id === "task_weak_note_verified" && row.closureState === "invalid_verified" && row.proofStatus === "weak_note" && row.proofKind === "weak_note" && row.nextStep.includes("traceable proof")));
check("needs recheck detects latest site issue", snapshot.taskRows.some((row) => row.id === "task_recheck" && row.closureState === "needs_recheck" && row.evidence.some((item) => item.includes("site audit issue"))));
check("GSC setup task gets readiness evidence", snapshot.taskRows.some((row) => row.id === "task_gsc_setup" && row.closureState === "has_followup_evidence" && row.evidenceCounts.gscReadiness === 1 && row.nextStep.includes("GSC setup proof")));
check("data readiness setup task requires source-specific proof", snapshot.taskRows.some((row) => row.id === "task_data_readiness_setup" && row.closureState === "has_followup_evidence" && row.proofStatus === "missing" && row.nextStep.includes("CSV/API")));
check("PRD coverage task gets verifier run evidence", snapshot.taskRows.some((row) => row.id === "task_prd_coverage_setup" && row.closureState === "has_followup_evidence" && row.evidenceCounts.verifierRuns === 1 && row.nextStep.includes("verifier run id") && row.evidence.some((item) => item.includes("verify-static.mjs"))));
check("PRD external dependency task does not use verifier run evidence", snapshot.taskRows.some((row) => row.id === "task_prd_external_boundary" && row.closureState === "has_followup_evidence" && row.evidenceCounts.verifierRuns === 0 && row.nextStep.includes("external dependency decision")));
check("PRD external boundary proof is boundary-only", snapshot.taskRows.some((row) => row.id === "task_prd_external_boundary_proof" && row.proofStatus === "provided" && row.proofKind === "external_boundary" && row.verdict.includes("dependency is not solved") && row.nextStep.includes("external dependency is not solved")));
check("PRD external boundary proof cannot verify task", snapshot.taskRows.some((row) => row.id === "task_prd_external_boundary_invalid_verified" && row.closureState === "invalid_verified" && row.proofKind === "external_boundary" && row.verdict.includes("external dependency is not solved") && row.nextStep.includes("boundary-only")));
check("action items include proof problem", snapshot.actionItems.some((item) => item.title.includes("missing proof")));
check("action items do not invent traffic blocker when traffic exists", !snapshot.actionItems.some((item) => item.title === "No verified GSC traffic snapshot"));
check("evidence ledger includes page audit", snapshot.evidenceLedger.some((row) => row.type === "page_audit" && row.id === "ev_after"));
check("evidence ledger includes GSC readiness", snapshot.evidenceLedger.some((row) => row.type === "gsc_readiness" && row.id === "gsc_readiness_latest" && row.summary.includes("network=google_api_unreachable")));
check("evidence ledger includes verifier run", snapshot.evidenceLedger.some((row) => row.type === "verifier_run" && row.id === "verifier_run_latest" && row.summary.includes("suite=quick")));
check("evidence ledger includes position import", snapshot.evidenceLedger.some((row) => row.type === "semrush_position_tracking"));
check("integrity states no fake data", snapshot.integrity.join(" ").includes("does not invent clicks"));

const noTraffic = buildVerificationCenter({ ...db, trafficSnapshots: [], semrushImports: [] }, { host: "example.com" });
check("no traffic creates action item", noTraffic.actionItems.some((item) => item.category === "traffic"));
check("no position tracking creates action item", noTraffic.actionItems.some((item) => item.category === "ranking"));

const manualTrafficDb = JSON.parse(JSON.stringify(db));
manualTrafficDb.trafficSnapshots = [{ ...manualTrafficDb.trafficSnapshots[0], source: "manual", sourceLabel: "Manual traffic", verified: false, providerVerified: false, provenance: null }];
const manualTrafficVerification = buildVerificationCenter(manualTrafficDb, { host: "example.com", generatedAt: "2026-06-17T12:00:00.000Z" });
check("manual traffic does not satisfy verification traffic evidence", manualTrafficVerification.actionItems.some((item) => item.category === "traffic") && !manualTrafficVerification.taskRows.some((row) => row.evidence.some((item) => item.includes("GSC/Search Analytics row exists"))));

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}
