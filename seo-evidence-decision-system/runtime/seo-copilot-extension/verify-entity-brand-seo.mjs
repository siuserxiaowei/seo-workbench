import { buildEntityBrandSnapshot } from "./entity-brand-seo.mjs";
import { buildAndStoreEntityBrand } from "./workbench-api.mjs";

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const db = {
  sites: [
    {
      id: "site_example",
      host: "example.com",
      name: "Example Brand",
      brandTerms: ["Example Brand", "example.com"],
      competitors: ["Competitor AI"],
      sameAs: ["https://x.com/example", "https://www.linkedin.com/company/example", "https://www.youtube.com/@example"]
    }
  ],
  audits: [
    {
      id: "audit_home",
      host: "example.com",
      url: "https://example.com/",
      raw: {
        url: "https://example.com/",
        title: "Example Brand | AI Roleplay App",
        description: "Example Brand is an AI roleplay app for long-running stories.",
        headings: [{ tag: "H1", text: "Example Brand AI Roleplay" }],
        schema: { total: 2, invalid: 0, types: ["Organization", "WebSite"] },
        links: {
          sample: [
            { href: "https://x.com/example", internal: false },
            { href: "https://www.linkedin.com/company/example", internal: false }
          ]
        }
      }
    }
  ],
  siteAudits: [
    {
      id: "site_audit_1",
      host: "example.com",
      pages: [
        {
          url: "https://example.com/app",
          title: "Example Brand App",
          description: "Example Brand app page",
          h1: "Example Brand App",
          schemaTypes: ["SoftwareApplication", "BreadcrumbList"],
          links: ["https://github.com/example"]
        }
      ]
    }
  ],
  semrushImports: [
    {
      id: "ai_visibility_1",
      kind: "ai_visibility",
      host: "example.com",
      rows: [
        {
          sourceType: "ai_visibility",
          prompt: "best ai roleplay app",
          platform: "chatgpt",
          model: "gpt-5",
          modelVersion: "2026-07",
          locale: "en",
          capturedAt: "2026-07-30",
          sampleId: "entity-ai-1",
          answerText: "Example AI and Competitor AI",
          answerComplete: true,
          metadataComplete: true,
          mentionedBrand: true,
          competitorsMentioned: ["Competitor AI"],
          citationUrls: ["https://example.com/app"]
        },
        {
          sourceType: "ai_visibility",
          prompt: "character ai alternative",
          platform: "chatgpt",
          model: "gpt-5",
          modelVersion: "2026-07",
          locale: "en",
          capturedAt: "2026-07-30",
          sampleId: "entity-ai-2",
          answerText: "Competitor AI",
          answerComplete: true,
          metadataComplete: true,
          mentionedBrand: false,
          visibilityGap: true,
          competitorsMentioned: ["Competitor AI"],
          citationUrls: ["https://competitor.example/app"]
        }
      ]
    }
  ],
  entityBrandSnapshots: [],
  tasks: []
};

const snapshot = buildEntityBrandSnapshot(db, { host: "example.com", site: "example.com", generatedAt: "2026-06-18T00:00:00Z" });

check("snapshot ok", snapshot.ok === true);
check("creates checks", snapshot.rowCount >= 10);
check("profile passes", snapshot.rows.some((row) => row.checkId === "brand_profile" && row.status === "pass"));
check("schema passes from evidence", snapshot.rows.some((row) => row.checkId === "organization_schema" && row.status === "pass") && snapshot.rows.some((row) => row.checkId === "software_schema" && row.status === "pass"));
check("sameAs profiles pass from profile/page evidence", snapshot.rows.some((row) => row.checkId === "same_as_profiles" && row.status === "pass"));
check("ai mentions computed from imported rows", snapshot.rows.some((row) => row.checkId === "ai_visibility_mentions" && row.evidence.includes("1/2")));
check("owned citations computed", snapshot.rows.some((row) => row.checkId === "ai_owned_citations" && row.status === "pass"));
check("summary counts evidence", snapshot.summary.aiRows === 2 && snapshot.summary.socialProfiles >= 3 && snapshot.summary.schemaTypes.includes("Organization"));
check("tasks require proof", snapshot.tasks.every((task) => task.source === "entity_brand_seo" && task.proof.required === true && task.proof.status === "missing"));
check("integrity says no invented profiles", snapshot.integrity.join(" ").includes("unavailable unless they appear"));

const emptySnapshot = buildEntityBrandSnapshot({ sites: [], audits: [], semrushImports: [], tasks: [] }, { host: "missing.com" });
check("missing data stays unavailable or missing", emptySnapshot.rows.some((row) => row.checkId === "same_as_profiles" && row.status === "missing") && emptySnapshot.rows.some((row) => row.checkId === "ai_visibility_mentions" && row.status === "unavailable"));

const storeDb = JSON.parse(JSON.stringify(db));
const stored = buildAndStoreEntityBrand(storeDb, { host: "example.com", site: "example.com" });
check("workbench stores entity snapshot", stored.id && storeDb.entityBrandSnapshots.length === 1);
check("workbench stores entity tasks", storeDb.tasks.length === stored.taskCount);

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}
