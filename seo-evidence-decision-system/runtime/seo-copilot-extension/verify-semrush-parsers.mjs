import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseSemrushCsv, previewSemrushCsvImport } from "./semrush-parsers.mjs";

import { fileURLToPath as resolveTestURL } from "node:url";
const root = resolveTestURL(new URL(".", import.meta.url));
const fixtures = {
  keyword_overview: "keyword_overview.csv",
  keyword_magic: "keyword_magic.csv",
  position_tracking: "position_tracking.csv",
  keyword_gap: "keyword_gap.csv",
  on_page_ideas: "on_page_ideas.csv",
  backlink_analytics: "backlink_analytics.csv",
  backlink_audit: "backlink_audit.csv",
  ai_visibility: "ai_visibility.csv"
};

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const parsed = {};
for (const [kind, file] of Object.entries(fixtures)) {
  const text = readFileSync(resolve(root, "test-fixtures/semrush", file), "utf8");
  parsed[kind] = parseSemrushCsv(kind, text, { site: "alphane", host: "alphane.ai", brand: "Alphane" });
  check(`${kind} parses`, parsed[kind].ok);
  check(`${kind} has rows`, parsed[kind].rows.length > 0);
}

check("keyword overview keeps volume", parsed.keyword_overview.rows[0].volume === 36520);
check("keyword overview keeps KD", parsed.keyword_overview.rows[0].kd === 57);
check("keyword overview keeps intent", parsed.keyword_overview.rows[0].intent === "commercial");

check("keyword magic imports all rows", parsed.keyword_magic.rows.length === 3);
check("keyword magic total volume", parsed.keyword_magic.summary.totalVolume === 39140);
check("keyword magic extracts modifiers", parsed.keyword_magic.summary.modifiers.some((item) => item.modifier === "roleplay"));
check("keyword magic does not invent landing route", parsed.keyword_magic.rows[1].landingPageSuggestion === "" && parsed.keyword_magic.rows[1].pageOwnershipStatus === "manual_review" && parsed.keyword_magic.rows[1].allowNewPages === false);

check("position tracking detects down", parsed.position_tracking.summary.statusCounts.down === 1);
check("position tracking detects lost", parsed.position_tracking.summary.statusCounts.lost === 1);
check("position tracking keeps URL", parsed.position_tracking.rows[0].url.includes("/en/ai-roleplay-app"));

check("keyword gap detects missing", parsed.keyword_gap.summary.gapCounts.missing === 1);
check("keyword gap detects weak", parsed.keyword_gap.summary.gapCounts.weak === 1);
check("keyword gap detects strong", parsed.keyword_gap.summary.gapCounts.strong === 1);
check("keyword gap missing landing page count", parsed.keyword_gap.summary.missingLandingPages === 1);

check("on page ideas keeps pages", parsed.on_page_ideas.summary.pages === 2);
check("on page ideas keeps priority", parsed.on_page_ideas.summary.priorityCounts.P1 === 1);
check("on page ideas creates task title", parsed.on_page_ideas.rows[0].taskTitle.includes("Content Ideas"));
check("backlink analytics counts referring domains", parsed.backlink_analytics.summary.referringDomains === 2);
check("backlink analytics keeps non-owned target unconfirmed", parsed.backlink_analytics.summary.opportunityCounts.non_owned_target_candidate === 1 && parsed.backlink_analytics.rows[1].competitorStatus === "unknown");
check("backlink analytics keeps authority", parsed.backlink_analytics.rows[0].authority === 62);
check("backlink audit keeps heuristic review band separate", parsed.backlink_audit.summary.heuristicReviewBandCounts.elevated_review === 1);
check("backlink audit counts disavow candidates", parsed.backlink_audit.summary.disavowCandidates === 1);
check("backlink audit keeps toxic score", parsed.backlink_audit.rows[0].toxicScore === 88);
check("backlink audit keeps vendor action separate", parsed.backlink_audit.rows[0].vendorAction === "disavow" && parsed.backlink_audit.rows[0].rawToxicScore === 88);
const backlinkBoundary = parseSemrushCsv("backlink_audit", [
  "Source URL,Target URL,Toxic Score,Action",
  "https://blank.example/a,https://alphane.ai/,85,",
  "https://review.example/a,https://alphane.ai/,85,review",
  "https://keep.example/a,https://alphane.ai/,85,keep"
].join("\n"), { host: "alphane.ai" });
check("blank action is not inferred as disavow", backlinkBoundary.rows[0].vendorAction === null && backlinkBoundary.rows[0].recommendedAction === null && backlinkBoundary.rows[0].heuristicReviewBand === "elevated_review");
check("review action is never overwritten", backlinkBoundary.rows[1].vendorAction === "review" && backlinkBoundary.rows[1].recommendedAction === "review");
check("keep action is never overwritten", backlinkBoundary.rows[2].vendorAction === "keep" && backlinkBoundary.rows[2].recommendedAction === "keep");
const mixedAuthority = parseSemrushCsv("backlink_analytics", [
  "Source URL,Target URL,Authority Score,Domain Authority,Domain Rating",
  "https://as.example/a,https://alphane.ai/,20,,",
  "https://da.example/a,https://alphane.ai/,,80,",
  "https://dr.example/a,https://alphane.ai/,,,50"
].join("\n"), { host: "alphane.ai" });
check("authority metrics preserve provider identity", mixedAuthority.rows.map((row) => row.metricName).join(",") === "authority_score,domain_authority,domain_rating");
check("authority metrics are not averaged across providers", mixedAuthority.summary.averageAuthority === null && mixedAuthority.summary.authorityMetricGroups.length === 3 && mixedAuthority.summary.authorityComparisonStatus === "not_comparable_across_metric_families");
const declaredCompetitor = parseSemrushCsv("backlink_analytics", "Source URL,Target URL,Authority Score\nhttps://editorial.example/a,https://competitor.example/a,50\n", { host: "alphane.ai", competitorHosts: ["competitor.example"] });
check("declared competitor requires explicit site scope", declaredCompetitor.rows[0].opportunityType === "declared_competitor_link_candidate" && declaredCompetitor.rows[0].opportunityDerivationSource === "site_competitor_configuration");
check("ai visibility counts prompts", parsed.ai_visibility.summary.prompts === 2);
check("complete AI fixture counts one prompt-level mention gap", parsed.ai_visibility.summary.visibilityGaps === 1 && parsed.ai_visibility.summary.needsData === 0);
check("complete explicit AI states define mention-rate denominator", parsed.ai_visibility.summary.observedMentions === 2 && parsed.ai_visibility.summary.mentionRate === 0.5);
check("ai visibility counts citations", parsed.ai_visibility.summary.citations === 1);
check("ai visibility top competitors", parsed.ai_visibility.summary.topCompetitors.some((item) => item.name === "Character.AI"));

const bad = parseSemrushCsv("keyword_magic", "Volume,KD\n100,20\n");
check("missing keyword column fails", !bad.ok && bad.errors.some((error) => error.includes("keyword")));
const badBacklink = parseSemrushCsv("backlink_audit", "Toxic Score\n90\n");
check("missing backlink source url fails", !badBacklink.ok && badBacklink.errors.some((error) => error.includes("sourceUrl")));
const preview = previewSemrushCsvImport("keyword_magic", readFileSync(resolve(root, "test-fixtures/semrush", fixtures.keyword_magic), "utf8"), { site: "alphane", host: "alphane.ai" });
check("import wizard preview ok", preview.ok && preview.nextStep === "confirm_import");
check("import wizard reports required columns", preview.fieldStatus.some((field) => field.field === "keyword" && field.present));
check("import wizard includes sample rows", preview.sampleRows.length > 0);
const badPreview = previewSemrushCsvImport("keyword_magic", "Volume,KD\n100,20\n");
check("import wizard blocks bad csv", !badPreview.ok && badPreview.nextStep === "fix_file" && badPreview.badRowCount === 1);
const placeholderMagic = parseSemrushCsv("keyword_magic", "Keyword,Volume,KD,Intent,CPC,Com.,Results,Trend,Group\nsearch keyword,,,,,,,\n");
check("placeholder keyword template fails", !placeholderMagic.ok && placeholderMagic.errors.some((error) => error.includes("template placeholder")));
const mixedPlaceholderMagic = parseSemrushCsv("keyword_magic", "Keyword,Volume,KD,Intent,CPC\nsearch keyword,,,,\nreal seo query,120,22,Commercial,1.00\n");
check("mixed placeholder keyword import skips template row", mixedPlaceholderMagic.ok && mixedPlaceholderMagic.rows.length === 1 && mixedPlaceholderMagic.rows[0].keyword === "real seo query" && mixedPlaceholderMagic.warnings.some((warning) => warning.includes("Skipped 1 placeholder row")));
const placeholderPreview = previewSemrushCsvImport("keyword_magic", "Keyword,Volume,KD,Intent,CPC\nsearch keyword,,,,\n");
check("import wizard blocks placeholder template", !placeholderPreview.ok && placeholderPreview.nextStep === "fix_file" && placeholderPreview.errors.some((error) => error.includes("template placeholder")));
const placeholderBacklink = parseSemrushCsv("backlink_analytics", "Source URL,Target URL,Anchor,Authority,First Seen,Last Seen,Action\nhttps://source.example/page,https://example.com/page,,,,,\n");
check("placeholder backlink template fails", !placeholderBacklink.ok && placeholderBacklink.errors.some((error) => error.includes("template placeholder")));
const placeholderAi = parseSemrushCsv("ai_visibility", "Prompt,Platform,Locale,Region,Captured At,Answer Text,Mentioned Brand,Brand Position,Competitors Mentioned,Citation URLs,Answer Accuracy,Notes\nyour prompt,,,,,,,,,,,\n");
check("placeholder ai visibility template fails", !placeholderAi.ok && placeholderAi.errors.some((error) => error.includes("template placeholder")));
const completeAi = parseSemrushCsv("ai_visibility", [
  "Prompt,Platform,Model,Model Version,Locale,Region,Captured At,Sample ID,Answer Text,Answer Complete,Mentioned Brand,Citation URLs",
  'best tools,chatgpt,gpt-5,2026-07,en,US,2026-07-30,sample-1,"Competitor only",true,false,'
].join("\n"), { host: "example.com" });
check("complete explicit false AI row becomes action-ready mention hypothesis input", completeAi.ok && completeAi.rows[0].actionReady === true && completeAi.rows[0].gapType === "mention_gap");
const unknownAi = parseSemrushCsv("ai_visibility", [
  "Prompt,Platform,Model,Model Version,Locale,Region,Captured At,Sample ID,Answer Text,Answer Complete,Mentioned Brand,Citation URLs",
  'best tools,chatgpt,gpt-5,2026-07,en,US,2026-07-30,sample-2,"Captured answer",true,unknown,'
].join("\n"), { host: "example.com" });
check("unknown AI mention stays unknown and outside rate denominator", unknownAi.rows[0].mentionedBrand === "unknown" && unknownAi.summary.observedMentions === 0 && unknownAi.summary.mentionRate === null && unknownAi.summary.visibilityGaps === 0);

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}
