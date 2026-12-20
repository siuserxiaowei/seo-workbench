import { buildUrlInventorySnapshot, classifyInventoryRow, summarizeUrlInventory } from "./url-inventory.mjs";

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const db = {
  sites: [{
    id: "site_example",
    host: "example.com",
    acceptedNoindexPatterns: ["/private-journey"]
  }],
  siteAudits: [{
    id: "site_audit_inventory",
    createdAt: "2026-06-18T00:00:00Z",
    host: "example.com",
    site: "example.com",
    pages: [
      { url: "https://example.com/", statusCode: 200, title: "Home", h1: "Home", canonical: "https://example.com/", robots: "", inSitemap: true, inlinks: 8, depth: 0, indexable: true },
      { url: "https://example.com/orphan", statusCode: 200, title: "Orphan", h1: "Orphan", canonical: "https://example.com/orphan", robots: "", inSitemap: false, inlinks: 0, depth: 4, indexable: true },
      { url: "https://example.com/noindex-in-sitemap", statusCode: 200, title: "Noindex", h1: "Noindex", canonical: "https://example.com/noindex-in-sitemap", robots: "noindex", inSitemap: true, inlinks: 2, depth: 1, indexable: false },
      { url: "https://example.com/deleted", statusCode: 404, title: "", h1: "", canonical: "", robots: "", inSitemap: true, inlinks: 1, depth: 2, indexable: false },
      { url: "https://example.com/canonical-other", statusCode: 200, title: "Canonical", h1: "Canonical", canonical: "https://example.com/other", robots: "", inSitemap: true, inlinks: 3, depth: 1, indexable: false }
    ]
  }],
  urlInspections: [{
    id: "url_inspection_inventory",
    importedAt: "2026-06-18T00:10:00Z",
    host: "example.com",
    site: "example.com",
    rows: [
      { url: "https://example.com/not-indexed", coverageState: "Discovered - currently not indexed", verdict: "URL is not on Google", severity: "P1", category: "indexing_quality", sitemap: "https://example.com/sitemap.xml" },
      { url: "https://example.com/chats", coverageState: "Excluded by noindex tag", verdict: "URL is not on Google", severity: "accepted", category: "accepted_exclusion", indexingAllowed: "No", sitemap: "" },
      { url: "https://example.com/private-journey/season-1", coverageState: "Excluded by noindex tag", verdict: "URL is not on Google", severity: "P0", category: "indexability", indexingAllowed: "No", sitemap: "" }
    ]
  }]
};

const snapshot = buildUrlInventorySnapshot(db, { host: "example.com", site: "example.com", generatedAt: "2026-06-18T01:00:00Z" });

check("url inventory builds snapshot", snapshot.rowCount === 8 && snapshot.host === "example.com");
check("url inventory records sources", snapshot.sourceStatus.siteAudit === "available" && snapshot.sourceStatus.urlInspection === "available");
check("inventory separates sitemap exclusions from canonical review", snapshot.summary.sitemapNonIndexable === 2 && snapshot.summary.canonicalConflicts === 1);
check("url inventory finds indexable missing sitemap", snapshot.summary.indexableMissingSitemap === 1);
check("url inventory finds inspection not indexed", snapshot.summary.inspectionNotIndexed === 1);
check("url inventory accepts utility exclusions", snapshot.summary.acceptedExclusions === 2);
check("url inventory creates tasks for actionable rows", snapshot.taskCount === 5);
check("url inventory tasks require proof", snapshot.tasks.every((task) => task.proof.required && task.proof.status === "missing"));
check("accepted exclusions do not create tasks", snapshot.tasks.every((task) => !/chats|private-journey/.test(task.url)));
check("snapshot does not claim live Google API", snapshot.integrity.join(" ").includes("does not call the live Google URL Inspection API") && snapshot.integrity.join(" ").includes("does not automate Request Indexing"));

const acceptedRow = classifyInventoryRow({ url: "https://example.com/chats", inCrawl: false, inUrlInspection: true, inSitemap: "", statusCode: "", indexable: "", robots: "", acceptedExclusion: false }, []);
check("route names alone cannot authorize automatic exclusions", acceptedRow.inventoryState === "inspection_only" && !acceptedRow.acceptedExclusion);

const summary = summarizeUrlInventory(snapshot.rows, snapshot.tasks);
check("summary keeps row counts", summary.urls === snapshot.rowCount && summary.tasks === snapshot.taskCount);
check("inventory observations cannot trigger P0 or P1", summary.priorityCounts.P2 === 5 && summary.priorityCounts.accepted === 2 && snapshot.tasks.every(t => t.priority === "P2" && t.automationPermission === "propose" && t.applyApprovalRequired && t.publishApprovalRequired));


check("explicit owner pattern covers utility routes", classifyInventoryRow(acceptedRow, ["/chats"]).acceptedExclusion);
check("query strings and unrelated prefixes cannot match owner routes", ["https://example.com/?route=/chats", "https://example.com/chatsmith"].every(url => !classifyInventoryRow({ url }, ["/chats"]).acceptedExclusion));
check("inventory distinguishes incomplete coverage from measured totals", summary.indexable === null && summary.observedIndexable === 2 && summary.unknownIndexability === 4 && summary.orphanIndexable === null && summary.inSitemap === null);
const crawled = { url: "https://example.com/item", statusCode: 200, indexable: true, inCrawl: true, inSitemap: true, inlinks: 0 };
check("no orphan claim without graph evidence", classifyInventoryRow(crawled).inventoryState === "observed" && classifyInventoryRow({ ...crawled, graphEvidenceStatus: "available" }).inventoryState === "orphan_indexable");
check("crawl restrictions do not imply noindex", classifyInventoryRow({ ...crawled, crawlAllowed: false }).inventoryState === "crawl_restriction_review");
check("unknown indexability is never healthy", classifyInventoryRow({ ...crawled, indexable: null }).inventoryState === "indexability_unknown");
check("non-self canonical retains uncertainty", classifyInventoryRow({ ...crawled, canonical: "/other" }).indexable === "");

check("temporary responses remain unknown even in a sitemap", [429, 500, 503].every(statusCode => {
  const row = classifyInventoryRow({ ...crawled, statusCode });
  return row.inventoryState === "response_review" && row.indexable === "";
}));
check("explicit inspection flag is retained as a review", classifyInventoryRow({ ...crawled, indexingAllowed: false }).priority === "P2");
check("route exclusions respect path case", !classifyInventoryRow({ url: "https://example.com/Chats" }, ["/chats"]).acceptedExclusion);

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}
