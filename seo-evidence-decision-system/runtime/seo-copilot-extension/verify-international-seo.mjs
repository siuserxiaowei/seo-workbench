import { buildInternationalSeoSnapshot } from "./international-seo.mjs";
import { buildAndStoreInternationalSeo } from "./workbench-api.mjs";
import { buildWorkbenchReport, buildWorkbenchReportExports } from "./report-builder.mjs";

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const db = {
  sites: [
    {
      host: "example.com",
      name: "Example International",
      locales: ["en", "zh", "ja"],
      localeSitemaps: {
        en: ["https://example.com/sitemaps/en.xml"],
        zh: ["https://example.com/sitemaps/zh.xml"],
        ja: ["https://example.com/sitemaps/ja.xml"]
      },
      autoRedirectPolicy: "browser language banner only; no forced redirect"
    }
  ],
  siteAudits: [
    {
      host: "example.com",
      pages: [
        {
          url: "https://example.com/en/ai-roleplay",
          title: "AI Roleplay App",
          description: "AI roleplay app for stories.",
          h1: "AI Roleplay App",
          canonical: "https://example.com/en/ai-roleplay",
          lang: "en",
          hreflangs: [
            { lang: "en", href: "https://example.com/en/ai-roleplay" },
            { lang: "zh", href: "https://example.com/zh/ai-roleplay" },
            { lang: "ja", href: "https://example.com/ja/ai-roleplay" },
            { lang: "x-default", href: "https://example.com/ai-roleplay" }
          ],
          hreflangReturnIssues: [
            { sourceUrl: "https://example.com/en/ai-roleplay", targetUrl: "https://example.com/zh/ai-roleplay", lang: "zh" }
          ]
        },
        {
          url: "https://example.com/zh/ai-roleplay",
          title: "AI Roleplay App",
          description: "中文 AI 角色扮演 app with English boilerplate words navigation discover characters pricing account login.",
          h1: "AI Roleplay App",
          canonical: "https://example.com/en/ai-roleplay",
          lang: "zh-CN",
          hreflangs: [
            { lang: "zh", href: "https://example.com/zh/ai-roleplay" },
            { lang: "ja", href: "https://example.com/ja/ai-roleplay" }
          ]
        },
        {
          url: "https://example.com/ja/ai-roleplay",
          title: "AI Roleplay App",
          description: "Japanese page fixture.",
          h1: "AI Roleplay App",
          canonical: "https://example.com/ja/ai-roleplay",
          lang: "ja",
          hreflangs: []
        }
      ]
    }
  ],
  sitemapDiagnostics: [
    {
      host: "example.com",
      rows: [
        { url: "https://example.com/en/ai-roleplay", sourceSitemaps: ["https://example.com/sitemaps/en.xml"], issueType: "ok" },
        { url: "https://example.com/zh/ai-roleplay", sourceSitemaps: ["https://example.com/sitemaps/zh.xml"], issueType: "ok" }
      ]
    }
  ],
  internationalSeoSnapshots: [],
  tasks: []
};

const snapshot = buildInternationalSeoSnapshot(db, { host: "example.com", site: "example.com", generatedAt: "2026-06-18T00:00:00Z" });

check("snapshot ok", snapshot.ok === true);
check("creates international seo checks", snapshot.rowCount >= 8);
check("locale profile passes", snapshot.rows.some((row) => row.checkId === "locale_profile" && row.status === "pass"));
check("hreflang exists passes", snapshot.rows.some((row) => row.checkId === "hreflang_exists" && row.status === "pass"));
check("x default passes", snapshot.rows.some((row) => row.checkId === "x_default" && row.status === "pass"));
check("return tag issue creates missing row", snapshot.rows.some((row) => row.checkId.startsWith("hreflang_return_") && row.status === "missing" && row.priority === "P1"));
check("cross locale canonical creates task row", snapshot.rows.some((row) => row.checkId.startsWith("localized_canonical_mismatch_") && row.status === "missing"));
check("localized sitemap evidence found", snapshot.rows.some((row) => row.checkId === "localized_sitemap" && row.status === "pass"));
check("mixed language risk found", snapshot.rows.some((row) => row.checkId.startsWith("mixed_language_") && row.status === "weak"));
check("duplicate risk found", snapshot.rows.some((row) => row.checkId.startsWith("cross_locale_duplicate_") && row.status === "weak"));
check("tasks require proof", snapshot.tasks.length >= 3 && snapshot.tasks.every((task) => task.source === "international_seo" && task.proof.required === true && task.proof.status === "missing"));
check("integrity says no live google or geo serp", snapshot.integrity.join(" ").includes("does not call Google Search Console") && snapshot.integrity.join(" ").includes("geo SERPs"));

const emptySnapshot = buildInternationalSeoSnapshot({ sites: [], siteAudits: [], audits: [], sitemapDiagnostics: [] }, { host: "missing.com" });
check("missing evidence does not fake locales", emptySnapshot.summary.locales === 0 && emptySnapshot.rows.some((row) => row.checkId === "hreflang_exists" && row.status === "unavailable"));

const storeDb = JSON.parse(JSON.stringify(db));
const stored = buildAndStoreInternationalSeo(storeDb, { host: "example.com", site: "example.com" });
check("workbench stores international seo snapshot", stored.id && storeDb.internationalSeoSnapshots.length === 1);
check("workbench stores international seo tasks", storeDb.tasks.length === stored.taskCount);

const report = buildWorkbenchReport(storeDb, { host: "example.com", generatedAt: "2026-06-18T00:00:00Z" });
check("report includes international seo section", report.markdown.includes("## International SEO") && report.markdown.includes("Hreflang missing return tag") && report.summary.internationalSeoRows >= 8);

const exportsReport = buildWorkbenchReportExports(storeDb, { host: "example.com", generatedAt: "2026-06-18T00:00:00Z" });
check("exports include international seo sheet", exportsReport.files.excel.content.includes('ss:Name="International SEO"') && exportsReport.files.excel.content.includes("localized_canonical_mismatch") && exportsReport.summary.sheets.some((sheet) => sheet.name === "International SEO"));

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}
