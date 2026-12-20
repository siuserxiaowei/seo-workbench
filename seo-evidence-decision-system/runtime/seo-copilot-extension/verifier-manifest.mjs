import { existsSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));

// The only verifier inventory. UI/API consumers import this module; they must not copy counts.
const runtime = [
  "verify-evidence-202612.mjs",
  "verify-static.mjs", "verify-logic.mjs", "verify-workbench-logic.mjs", "verify-popup-runtime.mjs", "verify-ui-closure.mjs", "verify-beginner-journey.mjs", "verify-secret-vault.mjs", "verify-browser-render.mjs", "verify-capability-report-truth.mjs", "verify-chrome-cdp-lifecycle.mjs", "verify-javascript-renderer.mjs", "verify-render-truth.mjs", "verify-rendering-truth-gates.mjs", "verify-network-target-policy.mjs", "verify-framework-templates.mjs", "verify-prd-coverage.mjs", "verify-seo-workflow-tree.mjs", "verify-seo-workflow-tree-v2.mjs", "verify-seo-evidence-collector.mjs", "verify-semrush-parsers.mjs", "verify-keyword-matrix.mjs", "verify-report-builder.mjs", "verify-verification-center.mjs", "verify-traffic-insights.mjs", "verify-gsc-service-account-sync.mjs", "verify-site-audit.mjs", "verify-site-crawler.mjs", "verify-site-profiles.mjs", "verify-url-inventory.mjs", "verify-sitemap-diagnostics.mjs", "verify-keyword-intelligence.mjs", "verify-position-tracking.mjs", "verify-on-page-ideas.mjs", "verify-backlink-intelligence.mjs", "verify-ai-visibility-intelligence.mjs", "verify-decay-freshness.mjs", "verify-competitor-strategy.mjs", "verify-alerts.mjs", "verify-authority-visibility.mjs", "verify-ai-contract-boundaries.mjs", "verify-export-confirmation.mjs", "verify-url-inspection.mjs", "verify-job-center.mjs", "verify-content-quality.mjs", "verify-evidence-trust.mjs", "verify-serp-evidence.mjs", "verify-conversion-insights.mjs", "verify-business-impact-forecast.mjs", "verify-outcome-validation.mjs", "verify-log-analysis.mjs", "verify-internal-link-graph.mjs", "verify-pagespeed-insights.mjs", "verify-impact-effort.mjs", "verify-change-log.mjs", "verify-entity-brand-seo.mjs", "verify-local-seo.mjs", "verify-international-seo.mjs", "verify-schedule-config.mjs", "verify-agent-review.mjs", "verify-design-intelligence.mjs", "verify-workbench.mjs", "verify-verifier-manifest-v2.mjs", "verify-seo-agent-blind-eval.mjs", "verify-seo-mode-router.mjs", "verify-seo-data-connectors.mjs"
];
const cliOnly = ["verify-prd-v2.mjs", "verify-outcome-validation-v2.mjs"];
const privileged = ["verify-browser-render.mjs", "verify-javascript-renderer.mjs", "verify-workbench.mjs"];

export const VERIFIER_MANIFEST = Object.freeze({
  schemaVersion: "2.0",
  contract: "seo_verifier_manifest",
  runtime,
  cliOnly,
  privileged,
  suites: {
    quick: ["verify-static.mjs", "verify-logic.mjs", "verify-workbench-logic.mjs", "verify-popup-runtime.mjs", "verify-ui-closure.mjs", "verify-secret-vault.mjs", "verify-framework-templates.mjs", "verify-prd-coverage.mjs", "verify-design-intelligence.mjs", "verify-verifier-manifest-v2.mjs"],
    ui: ["verify-static.mjs", "verify-popup-runtime.mjs", "verify-ui-closure.mjs", "verify-browser-render.mjs", "verify-javascript-renderer.mjs", "verify-render-truth.mjs", "verify-rendering-truth-gates.mjs", "verify-capability-report-truth.mjs"],
    parsers: ["verify-semrush-parsers.mjs", "verify-keyword-matrix.mjs", "verify-keyword-intelligence.mjs", "verify-position-tracking.mjs", "verify-on-page-ideas.mjs"],
    evidence: ["verify-evidence-202612.mjs", "verify-evidence-trust.mjs", "verify-verification-center.mjs", "verify-traffic-insights.mjs", "verify-gsc-service-account-sync.mjs", "verify-report-builder.mjs", "verify-export-confirmation.mjs", "verify-design-intelligence.mjs", "verify-chrome-cdp-lifecycle.mjs", "verify-render-truth.mjs", "verify-rendering-truth-gates.mjs", "verify-capability-report-truth.mjs", "verify-network-target-policy.mjs", "verify-seo-workflow-tree-v2.mjs"],
    profiles: ["verify-site-profiles.mjs", "verify-prd-coverage.mjs"],
    privileged,
    full: runtime.filter((file) => !privileged.includes(file)),
    all: [...runtime, ...cliOnly]
  }
});

export const VERIFIER_ALLOWLIST = Object.freeze([...runtime, ...cliOnly]);
export const PRIVILEGED_VERIFIERS = new Set(privileged);

export function listManifestSuites() {
  return Object.entries(VERIFIER_MANIFEST.suites).map(([name, files]) => ({
    name,
    files: [...files],
    count: files.length,
    includesPrivilegedLocalVerifier: files.some((file) => PRIVILEGED_VERIFIERS.has(file)),
    privilegedFiles: files.filter((file) => PRIVILEGED_VERIFIERS.has(file)),
    notes: name === "all" ? "All registered verifiers, including CLI-only and local-permission verifiers." : files.some((file) => PRIVILEGED_VERIFIERS.has(file)) ? "Requires trusted local Chrome/localhost permission." : "Uses registered local verifier files only."
  }));
}

export function resolveManifestSelection(input = {}) {
  const suite = String(input.suite || "quick").trim().toLowerCase();
  if (input.files != null && !Array.isArray(input.files)) throw new Error("Verifier files must be an array.");
  const explicit = Array.isArray(input.files) ? input.files.map((file) => String(file || "").trim()).filter(Boolean) : null;
  if (Array.isArray(input.files) && explicit.length === 0) throw new Error("Verifier selection is empty.");
  if (!explicit && !Object.hasOwn(VERIFIER_MANIFEST.suites, suite)) throw new Error(`Unknown verifier suite: ${suite}`);
  const files = explicit || VERIFIER_MANIFEST.suites[suite];
  const unique = [...new Set(files)];
  const invalid = unique.filter((file) => !VERIFIER_ALLOWLIST.includes(file) || file.includes("/") || file.includes("\\"));
  if (invalid.length) throw new Error(`Unsupported verifier file(s): ${invalid.join(", ")}`);
  if (!unique.length) throw new Error("Verifier selection is empty.");
  return { suite: explicit ? "custom" : suite, files: unique, privileged: unique.filter((file) => PRIVILEGED_VERIFIERS.has(file)) };
}

export function validateVerifierManifest(directory = root) {
  const disk = readdirSync(directory).filter((file) => /^verify-[a-z0-9-]+\.mjs$/i.test(file)).sort();
  const rawRegistered = [...runtime, ...cliOnly];
  const registered = [...VERIFIER_ALLOWLIST].sort();
  const duplicate = rawRegistered.filter((file, index) => rawRegistered.indexOf(file) !== index);
  const missing = registered.filter((file) => !existsSync(resolve(directory, file)));
  const unregistered = disk.filter((file) => !registered.includes(file));
  const suiteProblems = Object.entries(VERIFIER_MANIFEST.suites).flatMap(([name, files]) => files.filter((file) => !registered.includes(file)).map((file) => `${name}:${file}`));
  return { ok: !duplicate.length && !missing.length && !unregistered.length && !suiteProblems.length, disk, registered, duplicate, missing, unregistered, suiteProblems };
}
