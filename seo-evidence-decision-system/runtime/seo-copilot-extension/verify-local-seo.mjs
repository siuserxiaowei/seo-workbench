import { buildLocalSeoSnapshot } from "./local-seo.mjs";
import { buildAndStoreLocalSeo } from "./workbench-api.mjs";
import { buildWorkbenchReport, buildWorkbenchReportExports } from "./report-builder.mjs";

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const db = {
  sites: [
    {
      host: "example.com",
      name: "Example Local",
      locations: ["Austin", "Dallas"],
      serviceAreas: ["Texas"],
      nap: { name: "Example Local", address: "100 Main St, Austin, TX", phone: "+1 512 555 0100" },
      googleBusinessProfile: { url: "https://maps.google.com/?cid=123", status: "configured_by_owner" },
      reviews: { count: 18, rating: 4.7 }
    }
  ],
  audits: [
    {
      host: "example.com",
      url: "https://example.com/locations/austin",
      raw: {
        url: "https://example.com/locations/austin",
        title: "AI Consulting in Austin | Example Local",
        description: "Example Local helps Austin teams with AI consulting.",
        headings: [{ tag: "H1", text: "AI Consulting in Austin" }],
        schema: { types: ["LocalBusiness"] },
        visibleTextSample: "Austin AI consulting services with local case studies."
      }
    }
  ],
  siteAudits: [
    {
      host: "example.com",
      pages: [
        {
          url: "https://example.com/locations/dallas",
          title: "AI Consulting in Dallas",
          description: "Dallas AI consulting services.",
          h1: "AI Consulting in Dallas",
          schemaTypes: ["BreadcrumbList"]
        },
        {
          url: "https://example.com/locations/dallas-ai-consulting",
          title: "Dallas AI Consulting Services",
          description: "Dallas AI consulting services.",
          h1: "Dallas AI Consulting Services",
          schemaTypes: []
        }
      ]
    }
  ],
  keywordMatrices: [
    {
      host: "example.com",
      matrix: [
        { keyword: "ai consulting in austin", volume: 300, intent: "commercial", recommendedUrl: "https://example.com/locations/austin" },
        { keyword: "best ai agency near me", volume: 150, intent: "commercial", recommendedUrl: "https://example.com/locations/austin" }
      ]
    }
  ],
  serpEvidenceSnapshots: [
    {
      host: "example.com",
      rows: [
        { query: "ai consulting in austin", serpFeatures: ["Local pack", "People also ask"], competitorUrls: ["https://competitor.example/austin"] }
      ]
    }
  ],
  localSeoSnapshots: [],
  tasks: []
};

const snapshot = buildLocalSeoSnapshot(db, { host: "example.com", site: "example.com", generatedAt: "2026-06-18T00:00:00Z" });

check("snapshot ok", snapshot.ok === true);
check("creates local seo checks", snapshot.rowCount >= 8);
check("local profile passes", snapshot.rows.some((row) => row.checkId === "local_profile" && row.status === "pass"));
check("nap passes from profile evidence", snapshot.rows.some((row) => row.checkId === "nap_consistency" && row.status === "pass"));
check("local schema passes from page evidence", snapshot.rows.some((row) => row.checkId === "local_schema" && row.status === "pass"));
check("city pages found", snapshot.summary.cityPages >= 2 && snapshot.rows.some((row) => row.checkId === "city_service_pages" && row.status === "pass"));
check("map pack evidence is imported only", snapshot.rows.some((row) => row.checkId === "map_pack_keywords" && row.evidence.includes("local SERP evidence")));
check("duplicate city page creates cannibalization row", snapshot.rows.some((row) => row.checkId.includes("city_cannibalization") && row.status === "weak"));
check("tasks require proof", snapshot.tasks.length >= 1 && snapshot.tasks.every((task) => task.source === "local_seo" && task.proof.required === true && task.proof.status === "missing"));
check("integrity says no live maps query", snapshot.integrity.join(" ").includes("does not query Google Maps"));

const emptySnapshot = buildLocalSeoSnapshot({ sites: [], audits: [], siteAudits: [], keywordMatrices: [], serpEvidenceSnapshots: [] }, { host: "missing.com" });
check("missing local evidence stays missing unavailable", emptySnapshot.rows.some((row) => row.checkId === "google_business_profile" && row.status === "unavailable") && emptySnapshot.rows.some((row) => row.checkId === "nap_consistency" && row.status === "missing"));
check("missing evidence does not fake city pages", emptySnapshot.summary.cityPages === 0 && emptySnapshot.summary.localKeywords === 0);

check("no urgent fixes based on missing local evidence", emptySnapshot.rows.every(row => !["P0", "P1"].includes(row.priority)));
check("local checks require separate site change approval", snapshot.tasks.every(task => task.automationPermission === "propose" && task.implementationTemplateEligible === false));
check("city review avoids mandatory FAQ and new page creation", snapshot.rows.some(row => row.checkId === "city_service_pages" && row.recommendation.includes("existing") && !/FAQ|Create or map/.test(row.recommendation)));
const organizationOnly = structuredClone(db);
organizationOnly.audits[0].raw.schema.types = ["Organization"];
organizationOnly.siteAudits = [];
const organizationChecks = buildLocalSeoSnapshot(organizationOnly, { host: "example.com" });
check("Organization alone does not establish LocalBusiness evidence", organizationChecks.rows.some(row => row.checkId === "local_schema" && row.status !== "pass"));

const storeDb = JSON.parse(JSON.stringify(db));
const stored = buildAndStoreLocalSeo(storeDb, { host: "example.com", site: "example.com" });
check("workbench stores local seo snapshot", stored.id && storeDb.localSeoSnapshots.length === 1);
check("workbench stores local seo tasks", storeDb.tasks.length === stored.taskCount);

const report = buildWorkbenchReport(storeDb, { host: "example.com", generatedAt: "2026-06-18T00:00:00Z" });
check("report includes local seo section", report.markdown.includes("## Local SEO") && report.markdown.includes("AI Consulting in Austin") && report.summary.localSeoRows >= 8);

const exportsReport = buildWorkbenchReportExports(storeDb, { host: "example.com", generatedAt: "2026-06-18T00:00:00Z" });
check("exports include local seo sheet", exportsReport.files.excel.content.includes('ss:Name="Local SEO"') && exportsReport.files.excel.content.includes("nap_consistency") && exportsReport.summary.sheets.some((sheet) => sheet.name === "Local SEO"));

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}
