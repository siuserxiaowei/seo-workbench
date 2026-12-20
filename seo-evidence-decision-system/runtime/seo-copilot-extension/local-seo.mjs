function buildLocalSeoSnapshot(db = {}, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const generatedAt = input.generatedAt || new Date().toISOString();
  const profile = findProfile(db, host);
  const evidence = collectEvidence(db, host, profile);
  const rows = buildRows(evidence, { host, profile });
  const tasks = buildLocalSeoTasks(rows, { host, site: input.site || host });
  return {
    ok: true,
    id: input.id || `local_seo_${Date.now()}`,
    createdAt: generatedAt,
    site: String(input.site || host || ""),
    host,
    locations: evidence.locations,
    serviceAreas: evidence.serviceAreas,
    rowCount: rows.length,
    taskCount: tasks.length,
    rows,
    tasks,
    summary: summarizeRows(rows, evidence),
    integrity: [
      "Local SEO uses only site profile, page/crawl evidence, keyword matrix rows, Semrush imports, SERP evidence and first-party page audit data.",
      "Google Business Profile status, map-pack rankings, reviews and NAP consistency are marked unavailable unless imported or configured as evidence.",
      "Local SEO tasks require later page/crawl/profile/SERP proof before they can be marked verified.",
      "The module does not query Google Maps, Google Business Profile, live SERPs, review platforms or local rank trackers."
    ]
  };
}

function collectEvidence(db, host, profile) {
  const audits = filterByHost(db.audits || [], host, (item) => item.host || item.origin || item.url);
  const siteAudits = filterByHost(db.siteAudits || [], host, (item) => item.host || item.site);
  const semrushImports = filterByHost(db.semrushImports || [], host, (item) => item.host || item.site);
  const matrices = filterByHost(db.keywordMatrices || [], host, (item) => item.host || item.site);
  const serpEvidence = filterByHost(db.serpEvidenceSnapshots || [], host, (item) => item.host || item.site);
  const latestSiteAudit = siteAudits[siteAudits.length - 1] || null;
  const pageRows = [
    ...audits.map(normalizeAuditPage),
    ...((latestSiteAudit && latestSiteAudit.pages) || []).map(normalizeCrawlPage)
  ].filter((row) => row.url);
  const keywordRows = [
    ...semrushImports.flatMap((item) => Array.isArray(item.rows) ? item.rows.map((row) => ({ ...row, importKind: item.kind, importId: item.id })) : []),
    ...matrices.flatMap((item) => Array.isArray(item.matrix) ? item.matrix.map((row) => ({ ...row, importKind: "keyword_matrix", importId: item.id })) : [])
  ];
  return {
    profile,
    latestSiteAudit,
    pageRows,
    keywordRows,
    serpRows: serpEvidence.flatMap((item) => Array.isArray(item.rows) ? item.rows.map((row) => ({ ...row, snapshotId: item.id })) : []),
    locations: normalizeStringList(profile.locations || profile.cities || profile.serviceCities || profile.localMarkets),
    serviceAreas: normalizeStringList(profile.serviceAreas || profile.regions || profile.markets),
    nap: normalizeNap(profile.nap || profile.businessInfo || profile.localBusiness),
    gbp: profile.googleBusinessProfile || profile.gbp || null,
    reviews: profile.reviews || profile.reviewSignals || null
  };
}

function buildRows(evidence) {
  const rows = [];
  const hasLocalIntent = localKeywordRows(evidence.keywordRows).length > 0;
  const cityPages = cityPageRows(evidence.pageRows, evidence.locations);
  const schemaTypes = unique(evidence.pageRows.flatMap((row) => row.schemaTypes || []));
  const hasLocalBusinessSchema = schemaTypes.some((type) => /^(?:localbusiness|restaurant|store|dentist|hotel|professionalservice|foodestablishment)$/i.test(String(type).split("/").pop()));
  const mapPackKeywords = localKeywordRows(evidence.keywordRows).filter((row) => /map|near me|nearby|local|city|location/i.test(`${row.keyword || row.query || ""} ${row.serpFeatures || ""}`));
  const localSerpRows = evidence.serpRows.filter((row) => /map pack|local pack|places|near me|nearby/i.test(`${row.serpFeatures || ""} ${row.query || ""}`));

  rows.push(row({
    checkId: "local_profile",
    status: evidence.locations.length || evidence.serviceAreas.length ? "pass" : "missing",
    priority: evidence.locations.length || evidence.serviceAreas.length ? "P3" : "P2",
    title: "Local profile defines cities or service areas",
    evidence: evidence.locations.length || evidence.serviceAreas.length ? `Locations=${evidence.locations.join(", ") || "—"}; service areas=${evidence.serviceAreas.join(", ") || "—"}.` : "No local cities, regions, or service areas were configured in the site profile.",
    recommendation: "Add real target cities/regions/service areas to the site profile before planning city/service pages."
  }));

  rows.push(row({
    checkId: "google_business_profile",
    status: evidence.gbp ? "weak" : "unavailable",
    priority: evidence.gbp ? "P2" : "P3",
    title: "Google Business Profile evidence is configured",
    evidence: evidence.gbp ? `Configured GBP evidence: ${display(evidence.gbp.url || evidence.gbp.name || evidence.gbp.status || "profile evidence present")}.` : "No Google Business Profile evidence was imported or configured.",
    recommendation: "Add real GBP URL/status/categories/photos/services evidence to the site profile. Do not claim GBP optimization without owned account proof."
  }));

  rows.push(row({
    checkId: "nap_consistency",
    status: hasCompleteNap(evidence.nap) ? "pass" : hasAnyNap(evidence.nap) ? "weak" : "missing",
    priority: hasCompleteNap(evidence.nap) ? "P3" : "P2",
    title: "NAP evidence is complete and consistent",
    evidence: hasAnyNap(evidence.nap) ? `Name=${display(evidence.nap.name)}, address=${display(evidence.nap.address)}, phone=${display(evidence.nap.phone)}.` : "No business name/address/phone evidence was configured.",
    recommendation: "Compare verified public business details across the site, eligible structured data and GBP. Keep non-public addresses private."
  }));

  rows.push(row({
    checkId: "local_schema",
    status: hasLocalBusinessSchema ? "pass" : "missing",
    priority: hasLocalBusinessSchema ? "P3" : "P2",
    title: "Observed a local business type in sampled markup",
    evidence: hasLocalBusinessSchema ? `Schema types found: ${schemaTypes.join(", ")}.` : "No recognized local business type in this sample. Confirm subtype and applicability separately.",
    recommendation: "Review the most specific applicable local business type and its required fields. Only use verified public information. Do not expose a private address to satisfy a markup check."
  }));

  rows.push(row({
    checkId: "city_service_pages",
    status: cityPages.length ? "pass" : hasLocalIntent ? "weak" : "unavailable",
    priority: cityPages.length ? "P3" : "P2",
    title: "City/service landing pages exist for local intent",
    evidence: cityPages.length ? `${cityPages.length} local page(s): ${cityPages.slice(0, 5).map((item) => item.url).join(", ")}` : hasLocalIntent ? "Imported local-intent keywords exist, but no city/service page evidence matched them." : "No imported local-intent keywords or city page evidence was found.",
    recommendation: "Match existing pages to verified service areas and distinct local user needs. Include visible answers only for genuine questions. Avoid mass-produced location pages."
  }));

  rows.push(row({
    checkId: "review_signals",
    status: reviewCount(evidence.reviews) > 0 ? "pass" : "unavailable",
    priority: reviewCount(evidence.reviews) > 0 ? "P3" : "P2",
    title: "Review signal evidence is available",
    evidence: reviewCount(evidence.reviews) > 0 ? `${reviewCount(evidence.reviews)} review signal(s) configured/imported.` : "No review count/rating/source evidence was imported or configured.",
    recommendation: "Import or configure real review source/count/rating evidence. Never create fake review schema or aggregateRating."
  }));

  rows.push(row({
    checkId: "map_pack_keywords",
    status: mapPackKeywords.length || localSerpRows.length ? "weak" : "unavailable",
    priority: mapPackKeywords.length || localSerpRows.length ? "P2" : "P3",
    title: "Map-pack/local SERP keyword evidence",
    evidence: mapPackKeywords.length || localSerpRows.length ? `${mapPackKeywords.length} imported local keyword row(s), ${localSerpRows.length} local SERP evidence row(s).` : "No map-pack/local SERP evidence was imported.",
    recommendation: "Import SERP/local rank evidence for near-me/city keywords before claiming map-pack visibility."
  }));

  rows.push(...duplicateCityRows(cityPages));
  return rows;
}

function duplicateCityRows(cityPages) {
  const grouped = new Map();
  cityPages.forEach((page) => {
    const key = normalizeCityKey(page.localCity || page.url);
    if (!key) return;
    const list = grouped.get(key) || [];
    list.push(page);
    grouped.set(key, list);
  });
  return Array.from(grouped.entries()).filter(([, pages]) => pages.length > 1).map(([city, pages]) => row({
    checkId: `city_cannibalization_${city}`,
    status: "weak",
    priority: "P2",
    title: `Possible local landing page cannibalization: ${city}`,
    url: pages[0].url,
    evidence: `${pages.length} pages appear to target ${city}: ${pages.map((page) => page.url).join(", ")}`,
    recommendation: "Check actual intent, coverage and the preferred URL before proposing changes. Keep distinct service pages and intentional exclusions. Shared city terms alone cannot justify consolidation."
  }));
}

function buildLocalSeoTasks(rows, input = {}) {
  const now = new Date().toISOString();
  return rows
    .filter((item) => ["missing", "weak"].includes(item.status) && ["P1", "P2"].includes(item.priority))
    .map((item, index) => ({
      id: `local_seo_task_${Date.now()}_${index}`,
      createdAt: now,
      updatedAt: now,
      source: "local_seo",
      automationPermission: "propose",
      implementationTemplateEligible: false,
      outcomeEligible: false,
      site: input.site || "",
      host: input.host || "",
      url: item.url || "",
      keyword: item.checkId || "",
      evidenceId: item.id || "",
      status: "todo",
      priority: item.priority,
      priorityScore: priorityScore(item.priority),
      category: "local_seo",
      title: item.title,
      why: item.evidence,
      how: item.recommendation,
      evidence: [{ checkId: item.checkId, status: item.status, evidence: item.evidence }],
      verificationSteps: [
        "Confirm the actual service area, public profile and user need. Changes require separate review and approval.",
        "Re-run Site Audit/page audit or import updated SERP/local evidence.",
        "Confirm NAP/schema/city page evidence appears in the later snapshot.",
        "Attach proof before marking verified."
      ],
      proof: { required: true, status: "missing", note: "Verified requires later page/crawl/profile/SERP evidence; local visibility is not assumed." }
    }));
}

function summarizeRows(rows, evidence) {
  return {
    rows: rows.length,
    pass: rows.filter((row) => row.status === "pass").length,
    weak: rows.filter((row) => row.status === "weak").length,
    missing: rows.filter((row) => row.status === "missing").length,
    unavailable: rows.filter((row) => row.status === "unavailable").length,
    tasks: rows.filter((row) => ["missing", "weak"].includes(row.status) && ["P1", "P2"].includes(row.priority)).length,
    locations: evidence.locations.length,
    serviceAreas: evidence.serviceAreas.length,
    cityPages: cityPageRows(evidence.pageRows, evidence.locations).length,
    localKeywords: localKeywordRows(evidence.keywordRows).length,
    localSerpRows: evidence.serpRows.filter((row) => /map pack|local pack|places|near me|nearby/i.test(`${row.serpFeatures || ""} ${row.query || ""}`)).length
  };
}

function row(input) {
  return {
    id: `local_${hashText(input.checkId)}`,
    checkId: input.checkId || "",
    status: input.status || "unavailable",
    priority: input.priority || "P3",
    title: input.title || input.checkId || "Local SEO check",
    url: input.url || "",
    evidence: input.evidence || "",
    recommendation: input.recommendation || ""
  };
}

function normalizeAuditPage(audit) {
  const raw = audit.raw || {};
  return {
    url: audit.url || raw.url || "",
    title: raw.title || audit.title || "",
    description: raw.description || "",
    h1: raw.headings && raw.headings.find((item) => item.tag === "H1")?.text || "",
    text: [raw.title, raw.description, raw.visibleTextSample, audit.summary && audit.summary.text].filter(Boolean).join(" "),
    schemaTypes: raw.schema && Array.isArray(raw.schema.types) ? raw.schema.types : []
  };
}

function normalizeCrawlPage(page) {
  return {
    url: page.url || "",
    title: page.title || "",
    description: page.description || "",
    h1: page.h1 || "",
    text: [page.title, page.description, page.h1, page.bodyText, page.visibleTextSample].filter(Boolean).join(" "),
    schemaTypes: Array.isArray(page.schemaTypes) ? page.schemaTypes : []
  };
}

function cityPageRows(pages, locations) {
  const locationList = normalizeStringList(locations);
  return (Array.isArray(pages) ? pages : []).map((page) => {
    const text = `${page.url || ""} ${page.title || ""} ${page.description || ""} ${page.h1 || ""} ${page.text || ""}`;
    const city = locationList.find((item) => textIncludes(text, item)) || inferCityFromUrl(page.url);
    return city ? { ...page, localCity: city } : null;
  }).filter(Boolean);
}

function localKeywordRows(rows) {
  return (Array.isArray(rows) ? rows : []).filter((row) => isLocalKeyword(row.keyword || row.query || row.prompt || ""));
}

function isLocalKeyword(value) {
  return /\b(near me|nearby|local|city|in [a-z][a-z\s-]{2,}|[a-z][a-z\s-]{2,} service|services in|best .* in)\b/i.test(String(value || ""));
}

function inferCityFromUrl(url) {
  const path = pathFromUrl(url);
  const match = path.match(/(?:city|cities|locations?|near|service-area)s?\/([a-z0-9-]+)/i) || path.match(/\/([a-z0-9-]+)-(?:service|services|agency|company|near-me)\b/i);
  return match ? match[1].replace(/-/g, " ") : "";
}

function pathFromUrl(value) {
  try {
    return new URL(value).pathname || "";
  } catch (_error) {
    return String(value || "");
  }
}

function normalizeNap(value) {
  const input = value && typeof value === "object" ? value : {};
  return {
    name: String(input.name || input.businessName || "").trim(),
    address: String(input.address || input.streetAddress || "").trim(),
    phone: String(input.phone || input.telephone || "").trim()
  };
}

function hasAnyNap(nap) {
  return Boolean(nap && (nap.name || nap.address || nap.phone));
}

function hasCompleteNap(nap) {
  return Boolean(nap && nap.name && nap.address && nap.phone);
}

function reviewCount(value) {
  if (Array.isArray(value)) return value.length;
  if (value && typeof value === "object") return Number(value.count || value.reviewCount || 0);
  return 0;
}

function findProfile(db, host) {
  return (db.sites || []).find((site) => !host || normalizeHost(site.host || site.canonicalHost || site.origin) === host) || {};
}

function filterByHost(rows, host, valueFn) {
  if (!host) return Array.isArray(rows) ? rows : [];
  return (Array.isArray(rows) ? rows : []).filter((item) => normalizeHost(valueFn(item) || "") === host || String(valueFn(item) || "").includes(host));
}

function normalizeStringList(value) {
  if (Array.isArray(value)) return value.map(String).map((item) => item.trim()).filter(Boolean);
  if (value == null || value === "") return [];
  return String(value).split(/[;\n,|]+/).map((item) => item.trim()).filter(Boolean);
}

function normalizeCityKey(value) {
  return String(value || "").trim().toLowerCase().replace(/[^a-z0-9\s-]+/g, "").replace(/\s+/g, " ");
}

function textIncludes(text, needle) {
  return String(text || "").toLowerCase().includes(String(needle || "").toLowerCase());
}

function normalizeHost(value) {
  return String(value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
}

function display(value) {
  return value === "" || value == null ? "—" : String(value);
}

function priorityScore(priority) {
  return { P0: 100, P1: 75, P2: 50, P3: 25 }[priority] || 50;
}

function unique(values) {
  return Array.from(new Set((values || []).map(String).filter(Boolean)));
}

function hashText(text) {
  let hash = 0;
  const input = String(text || "");
  for (let i = 0; i < input.length; i += 1) {
    hash = ((hash << 5) - hash + input.charCodeAt(i)) | 0;
  }
  return Math.abs(hash).toString(36);
}

export { buildLocalSeoSnapshot };
