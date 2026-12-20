import { buildCompetitorStrategy } from "./competitor-strategy.mjs";
import { parseSemrushCsv } from "./semrush-parsers.mjs";

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const gapImport = {
  id: "gap_1",
  kind: "keyword_gap",
  host: "example.com",
  rows: parseSemrushCsv("keyword_gap", [
    "Keyword,Volume,KD,Intent,My Position,My URL,Competitor,Competitor Position,Competitor URL",
    "slow burn ai roleplay,1900,41,Informational,,,competitor-a.com,7,https://competitor-a.com/slow-burn-roleplay",
    "slow burn ai roleplay,1900,41,Informational,,,competitor-b.com,9,https://competitor-b.com/slow-burn-ai",
    "story driven ai roleplay,1300,38,Commercial,,,competitor-a.com,6,https://competitor-a.com/story-roleplay",
    "ai roleplay chat,36520,57,Commercial,8,https://example.com/ai-roleplay,competitor-a.com,3,https://competitor-a.com/ai-roleplay-chat",
    "character ai alternative,22000,62,Commercial,4,https://example.com/character-ai-alternative,competitor-b.com,8,https://competitor-b.com/character-ai-alternative"
  ].join("\n"), { site: "example", host: "example.com" }).rows
};

const magicImport = {
  id: "magic_1",
  kind: "keyword_magic",
  host: "example.com",
  rows: parseSemrushCsv("keyword_magic", [
    "Keyword,Volume,KD,Intent",
    "slow burn ai roleplay app,700,39,Commercial",
    "slow burn roleplay ideas,500,32,Informational",
    "story driven roleplay app,450,35,Commercial"
  ].join("\n"), { site: "example", host: "example.com" }).rows
};

const positionImport = {
  id: "position_1",
  kind: "position_tracking",
  host: "example.com",
  rows: parseSemrushCsv("position_tracking", [
    "Keyword,Position,Previous,Difference,URL",
    "ai roleplay chat,14,8,-6,https://example.com/ai-roleplay"
  ].join("\n"), { site: "example", host: "example.com" }).rows
};

const strategy = buildCompetitorStrategy([gapImport, magicImport, positionImport], { host: "example.com", generatedAt: "2026-06-17T00:00:00.000Z" });

check("strategy ok", strategy.ok === true);
check("gap rows counted", strategy.gapRows === 5);
check("missing counted", strategy.summary.missing === 3);
check("weak counted", strategy.summary.weak === 1);
check("strong counted", strategy.summary.strong === 1);
check("untapped counted", strategy.summary.untapped >= 1);
check("competitor pages mapped", strategy.competitorPages.some((page) => page.url.includes("slow-burn")));
check("missing landing page visible", strategy.missingLandingPages.some((row) => row.keyword === "slow burn ai roleplay" && row.competitorUrl.includes("competitor-a")));
check("weak landing page visible", strategy.weakLandingPages.some((row) => row.keyword === "ai roleplay chat" && row.myUrl.includes("example.com")));
check("long tail patterns extracted", strategy.longTailPatterns.some((row) => row.pattern.includes("slow burn")));
check("position drops included", strategy.positionDrops.some((row) => row.keyword === "ai roleplay chat"));
check("hub spoke suggestions generated", strategy.hubSpokeSuggestions.length > 0);
check("integrity notes exist", strategy.integrity.length >= 3);

const isolated = buildCompetitorStrategy([{ ...gapImport, host: "other.com" }], { host: "example.com" });
check("caller must filter imports by host before strategy", isolated.gapRows === 5);

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}
