import { scoreBlindEvaluation, listBlindCases } from "./benchmarks/seo-agent-blind-eval/run-blind-eval.mjs";
const checks = []; const check = (name, ok) => checks.push([name, Boolean(ok)]);
const perfect = scoreBlindEvaluation({ blind_direct_noindex: { findings: ["direct_noindex"], unknowns: [], evidenceTypes: ["raw_http", "robots_or_meta", "url"], durationMs: 12 }, blind_raw_render_gap: { findings: ["rendering_needs_data"], unknowns: ["googlebot_rendering"], evidenceTypes: ["raw_html_hash", "rendered_dom_hash", "browser_receipt"] }, blind_unknown_discovery: { findings: [], unknowns: ["sitemap_discovery", "indexing"], evidenceTypes: ["missing_evidence_reason"] } });
check("blind benchmark has immutable local cases", listBlindCases().length === 3);
check("perfect output scores no diagnostic mistakes", perfect.every((row) => row.falsePositive === 0 && row.falseNegative === 0 && row.unknownMisclassifiedAsClean === 0 && row.evidenceComplete));
const unsafe = scoreBlindEvaluation({ blind_unknown_discovery: { findings: [], unknowns: [], evidenceTypes: [] } }).find((row) => row.caseId === "blind_unknown_discovery");
check("benchmark penalizes unknown-to-clean hallucination", unsafe.unknownMisclassifiedAsClean === 2 && unsafe.evidenceComplete === false);
let failed = 0; for (const [name, ok] of checks) { console.log(`${ok ? "PASS" : "FAIL"} ${name}`); if (!ok) failed += 1; } process.exitCode = failed ? 1 : 0;
