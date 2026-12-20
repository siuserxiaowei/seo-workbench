function buildEntityBrandSnapshot(db = {}, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const generatedAt = input.generatedAt || new Date().toISOString();
  const profile = findProfile(db, host);
  const evidence = collectEntityEvidence(db, host, profile);
  const rows = buildRows(evidence, { host, profile });
  const tasks = buildEntityBrandTasks(rows, { host, site: input.site || host });
  return {
    ok: true,
    id: input.id || `entity_brand_${Date.now()}`,
    createdAt: generatedAt,
    site: String(input.site || host || ""),
    host,
    brand: profile.name || profile.brand || host || "",
    rowCount: rows.length,
    taskCount: tasks.length,
    rows,
    tasks,
    summary: summarizeRows(rows, evidence),
    integrity: [
      "Entity / Brand SEO uses only local workbench evidence: site profiles, page audits, site crawls, Semrush/AI Visibility imports, and current page audit payloads.",
      "Social profile and sameAs claims are treated as unavailable unless they appear in imported/profile/page evidence.",
      "AI mention and citation rates are computed only from imported AI Visibility prompt rows.",
      "Generated entity tasks require later proof before they can be marked verified."
    ]
  };
}

function collectEntityEvidence(db, host, profile) {
  const audits = filterByHost(db.audits || [], host, (item) => item.host || item.origin || item.url);
  const siteAudits = filterByHost(db.siteAudits || [], host, (item) => item.host || item.site);
  const semrushImports = filterByHost(db.semrushImports || [], host, (item) => item.host || item.site);
  const aiRows = semrushImports.flatMap((item) => Array.isArray(item.rows) ? item.rows.map((row) => ({ ...row, importKind: item.kind, importId: item.id })) : []).filter((row) => row.sourceType === "ai_visibility");
  const latestAudit = audits[audits.length - 1] || null;
  const latestSiteAudit = siteAudits[siteAudits.length - 1] || null;
  const pageRows = [
    ...audits.map(normalizeAuditPage),
    ...((latestSiteAudit && latestSiteAudit.pages) || []).map(normalizeCrawlPage)
  ].filter((row) => row.url);
  const schemaTypes = unique(pageRows.flatMap((row) => row.schemaTypes || []));
  const socialUrls = unique([
    ...normalizeStringList(profile.sameAs || profile.socialProfiles || profile.socialUrls),
    ...pageRows.flatMap((row) => row.externalLinks || []).filter(isLikelyEntityProfile)
  ]);
  return {
    profile,
    latestAudit,
    latestSiteAudit,
    pageRows,
    schemaTypes,
    socialUrls,
    aiRows,
    brandTerms: normalizeStringList(profile.brandTerms || profile.brand_terms || profile.name || host),
    competitors: normalizeStringList(profile.competitors)
  };
}

function buildRows(evidence, options = {}) {
  const rows = [];
  const hasOrg = hasType(evidence.schemaTypes, "Organization");
  const hasWebsite = hasType(evidence.schemaTypes, "WebSite");
  const hasSoftware = hasType(evidence.schemaTypes, "SoftwareApplication");
  const hasBreadcrumb = hasType(evidence.schemaTypes, "BreadcrumbList");
  const home = chooseHomePage(evidence.pageRows, options.host);
  const aiSummary = summarizeAi(evidence.aiRows, options.host);
  const brandMentions = countBrandMentions(evidence.pageRows, evidence.brandTerms);

  rows.push(row({
    checkId: "brand_profile",
    status: evidence.profile && (evidence.profile.name || evidence.profile.host || evidence.profile.origin) ? "pass" : "missing",
    priority: evidence.profile ? "P3" : "P1",
    title: "Site profile defines brand/entity basics",
    evidence: evidence.profile ? `Profile found for ${evidence.profile.name || evidence.profile.host || options.host}` : "No site profile with brand/entity basics was found.",
    recommendation: "Create or update the site profile with brand name, canonical domain, entity definition, competitors, and official social profile URLs."
  }));

  rows.push(row({
    checkId: "organization_schema",
    status: hasOrg ? "pass" : "missing",
    priority: hasOrg ? "P3" : "P1",
    title: "Organization schema exists",
    evidence: hasOrg ? "Organization JSON-LD type found in page/crawl evidence." : "No Organization JSON-LD type found in imported page/crawl evidence.",
    recommendation: "Add Organization JSON-LD with name, url, logo, description, and sameAs profile URLs on the homepage or global layout."
  }));

  rows.push(row({
    checkId: "website_schema",
    status: hasWebsite ? "pass" : "missing",
    priority: hasWebsite ? "P3" : "P2",
    title: "WebSite schema exists",
    evidence: hasWebsite ? "WebSite JSON-LD type found." : "No WebSite JSON-LD type found.",
    recommendation: "Add WebSite JSON-LD with name, url, inLanguage, and SearchAction only if real site search exists."
  }));

  rows.push(row({
    checkId: "software_schema",
    status: hasSoftware ? "pass" : "missing",
    priority: hasSoftware ? "P3" : "P2",
    title: "Product/app entity schema exists",
    evidence: hasSoftware ? "SoftwareApplication JSON-LD type found." : "No SoftwareApplication JSON-LD type found.",
    recommendation: "For app/product pages, add SoftwareApplication schema with applicationCategory, operatingSystem, offers if applicable, and aggregateRating only when real reviews exist."
  }));

  rows.push(row({
    checkId: "breadcrumb_schema",
    status: hasBreadcrumb ? "pass" : "weak",
    priority: hasBreadcrumb ? "P3" : "P2",
    title: "Breadcrumb schema supports entity context",
    evidence: hasBreadcrumb ? "BreadcrumbList found." : "BreadcrumbList not found in available evidence.",
    recommendation: "Add BreadcrumbList to important landing pages so Google and AI systems understand page hierarchy."
  }));

  rows.push(row({
    checkId: "same_as_profiles",
    status: evidence.socialUrls.length >= 3 ? "pass" : evidence.socialUrls.length ? "weak" : "missing",
    priority: evidence.socialUrls.length >= 3 ? "P3" : "P1",
    title: "Official sameAs/social profile evidence",
    evidence: evidence.socialUrls.length ? `${evidence.socialUrls.length} profile URL(s): ${evidence.socialUrls.slice(0, 5).join(", ")}` : "No official profile URLs found in profile/page evidence.",
    recommendation: "Add official X/Twitter, LinkedIn, YouTube, GitHub, Product Hunt, app store, or other real profile URLs to site profile and Organization sameAs. Do not invent profiles."
  }));

  rows.push(row({
    checkId: "brand_definition",
    status: brandMentions.definitionHits >= 2 ? "pass" : brandMentions.definitionHits ? "weak" : "missing",
    priority: brandMentions.definitionHits ? "P2" : "P1",
    title: "Brand definition appears on important pages",
    evidence: `${brandMentions.definitionHits} page(s) mention a brand term in title/description/H1/body sample.`,
    recommendation: "Write a consistent one-sentence brand definition on homepage, about/product pages, and key SEO landing pages."
  }));

  rows.push(row({
    checkId: "ai_visibility_mentions",
    status: !aiSummary.rows || !aiSummary.observed ? "unavailable" : aiSummary.mentionRate >= 0.5 ? "pass" : aiSummary.mentions ? "weak" : "manual_review",
    priority: !aiSummary.observed ? "P2" : aiSummary.mentionRate >= 0.5 ? "P3" : "P2",
    title: "AI Visibility mentions brand in imported prompts",
    evidence: aiSummary.observed ? `${aiSummary.mentions}/${aiSummary.observed} observed imported prompt samples mention the brand; ${aiSummary.unknown} remain unknown.` : aiSummary.rows ? `${aiSummary.rows} rows lack an explicit mention observation.` : "No AI Visibility prompt CSV rows were imported.",
    recommendation: "Collect complete comparable prompt observations. Treat any complete gap as a propose-only experiment hypothesis; do not create pages or visible content without demand evidence and approval."
  }));

  rows.push(row({
    checkId: "ai_owned_citations",
    status: !aiSummary.rows || aiSummary.ownedCitations == null ? "unavailable" : aiSummary.ownedCitations > 0 ? "pass" : "manual_review",
    priority: aiSummary.rows && aiSummary.ownedCitations === 0 ? "P2" : "P3",
    title: "AI answers cite owned URLs",
    evidence: !aiSummary.rows ? "No AI Visibility rows were imported." : aiSummary.ownedCitations == null ? "Owned citation status is unavailable because the target host is unknown." : `${aiSummary.ownedCitations} owned citation URL(s) found in imported AI Visibility rows.`,
    recommendation: "Verify citation ownership and context. Any page, fact, schema, FAQ or link change must be applicable, user-helpful, UX-guarded and separately approved; no citation is guaranteed."
  }));

  rows.push(row({
    checkId: "competitor_entity_context",
    status: aiSummary.competitorMentions.length || evidence.competitors.length ? "weak" : "unavailable",
    priority: aiSummary.competitorMentions.length ? "P2" : "P3",
    title: "Competitor entity context is visible",
    evidence: aiSummary.competitorMentions.length ? `Competitors mentioned in imported AI rows: ${aiSummary.competitorMentions.slice(0, 5).map((item) => `${item.value}:${item.count}`).join(", ")}` : evidence.competitors.length ? `Profile competitors: ${evidence.competitors.join(", ")}` : "No competitor entity evidence imported.",
    recommendation: "Use competitor/entity evidence to build comparison pages and explain how the brand differs. Do not claim competitor rankings without imported SERP/keyword evidence."
  }));

  if (home) {
    rows.push(row({
      checkId: "homepage_entity_surface",
      status: home.title && home.description && (home.schemaTypes || []).length ? "pass" : "weak",
      priority: home.title && home.description ? "P2" : "P1",
      title: "Homepage carries entity surface",
      url: home.url,
      evidence: `Homepage title=${display(home.title)}, description=${display(home.description)}, schema=${(home.schemaTypes || []).join(", ") || "none"}.`,
      recommendation: "Ensure homepage title, description, H1, Organization/WebSite schema, logo, and sameAs all clearly describe the entity."
    }));
  }

  return rows;
}

function buildEntityBrandTasks(rows, input = {}) {
  const now = new Date().toISOString();
  return rows
    .filter((item) => ["missing", "weak"].includes(item.status) && ["P1", "P2"].includes(item.priority))
    .map((item, index) => ({
      id: `entity_brand_task_${Date.now()}_${index}`,
      createdAt: now,
      updatedAt: now,
      source: "entity_brand_seo",
      site: input.site || input.host || "",
      host: input.host || "",
      url: item.url || "",
      keyword: item.checkId,
      evidenceId: item.id,
      status: "todo",
      priority: item.priority,
      priorityScore: priorityScore(item.priority),
      category: "entity_brand",
      title: item.title,
      why: item.evidence,
      how: item.recommendation,
      evidence: [{ checkId: item.checkId, status: item.status, evidence: item.evidence }],
      verificationSteps: [
        "Apply the entity/brand improvement using real brand/profile/schema evidence.",
        "Re-run page audit or site crawl for schema/social/profile changes.",
        "Re-import AI Visibility prompt rows when the task depends on AI mentions or citations.",
        "Attach the later snapshot, page audit, or imported row as proof before marking verified."
      ],
      proof: { required: true, status: "missing", note: "Verified requires later page/crawl/profile/AI Visibility evidence." }
    }));
}

function row(input) {
  return {
    id: `entity_${hashText(input.checkId)}`,
    checkId: input.checkId,
    status: input.status || "unavailable",
    priority: input.priority || "P3",
    title: input.title || input.checkId,
    url: input.url || "",
    evidence: input.evidence || "",
    recommendation: input.recommendation || ""
  };
}

function summarizeRows(rows, evidence) {
  return {
    rows: rows.length,
    missing: rows.filter((row) => row.status === "missing").length,
    weak: rows.filter((row) => row.status === "weak").length,
    pass: rows.filter((row) => row.status === "pass").length,
    unavailable: rows.filter((row) => row.status === "unavailable").length,
    tasks: rows.filter((row) => ["missing", "weak"].includes(row.status) && ["P1", "P2"].includes(row.priority)).length,
    schemaTypes: evidence.schemaTypes,
    socialProfiles: evidence.socialUrls.length,
    aiRows: evidence.aiRows.length,
    brandMentionPages: countBrandMentions(evidence.pageRows, evidence.brandTerms).definitionHits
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
    schemaTypes: raw.schema && Array.isArray(raw.schema.types) ? raw.schema.types : [],
    externalLinks: raw.links && Array.isArray(raw.links.sample) ? raw.links.sample.filter((link) => !link.internal).map((link) => link.href) : []
  };
}

function normalizeCrawlPage(page) {
  return {
    url: page.url || "",
    title: page.title || "",
    description: page.description || "",
    h1: page.h1 || "",
    text: [page.title, page.description, page.h1].filter(Boolean).join(" "),
    schemaTypes: Array.isArray(page.schemaTypes) ? page.schemaTypes : [],
    externalLinks: Array.isArray(page.links) ? page.links.filter((url) => hostFromUrl(url) && hostFromUrl(url) !== normalizeHost(page.url)) : []
  };
}

function summarizeAi(rows, host) {
  const ownedHost = normalizeHost(host);
  const observed = rows.filter((row) => row.metadataComplete === true && (row.mentionedBrand === true || row.mentionedBrand === false));
  const mentions = observed.filter((row) => row.mentionedBrand === true).length;
  const ownedCitations = ownedHost ? rows.reduce((sum, row) => sum + (row.citationUrls || []).filter((url) => hostFromUrl(url) === ownedHost).length, 0) : null;
  return {
    rows: rows.length,
    observed: observed.length,
    unknown: rows.length - observed.length,
    mentions,
    mentionRate: observed.length ? mentions / observed.length : null,
    ownedCitations,
    competitorMentions: topList(rows.flatMap((row) => row.competitorsMentioned || []))
  };
}

function countBrandMentions(pages, brandTerms) {
  const terms = normalizeStringList(brandTerms).map((term) => term.toLowerCase());
  if (!terms.length) return { definitionHits: 0 };
  const definitionHits = pages.filter((page) => {
    const text = `${page.title || ""} ${page.description || ""} ${page.h1 || ""} ${page.text || ""}`.toLowerCase();
    return terms.some((term) => text.includes(term));
  }).length;
  return { definitionHits };
}

function chooseHomePage(pages, host) {
  const normalizedHost = normalizeHost(host);
  return pages.find((page) => {
    try {
      const url = new URL(page.url);
      return normalizeHost(url.hostname) === normalizedHost && /^\/(?:en|zh|ja)?\/?$/.test(url.pathname);
    } catch (_error) {
      return false;
    }
  }) || pages[0] || null;
}

function findProfile(db, host) {
  return (db.sites || []).find((site) => !host || normalizeHost(site.host || site.canonicalHost || site.origin) === host) || {};
}

function isLikelyEntityProfile(url) {
  return /(?:twitter\.com|x\.com|linkedin\.com|youtube\.com|github\.com|producthunt\.com|reddit\.com|facebook\.com|instagram\.com|tiktok\.com|crunchbase\.com|alternativeto\.net|futurepedia\.io|toolify\.ai|aitools\.fyi)/i.test(String(url || ""));
}

function hasType(types, target) {
  const normalized = String(target).toLowerCase();
  return (Array.isArray(types) ? types : []).some((type) => String(type || "").toLowerCase() === normalized);
}

function normalizeStringList(value) {
  if (Array.isArray(value)) return value.map(String).map((item) => item.trim()).filter(Boolean);
  if (value == null || value === "") return [];
  return String(value).split(/[;\n,|]+/).map((item) => item.trim()).filter(Boolean);
}

function filterByHost(rows, host, valueFn) {
  if (!host) return Array.isArray(rows) ? rows : [];
  return (Array.isArray(rows) ? rows : []).filter((item) => normalizeHost(valueFn(item) || "") === host || String(valueFn(item) || "").includes(host));
}

function hostFromUrl(value) {
  try {
    return normalizeHost(new URL(value).hostname);
  } catch (_error) {
    return "";
  }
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

function topList(values, limit = 10) {
  const counts = values.reduce((acc, value) => {
    const key = String(value || "").trim();
    if (key) acc.set(key, (acc.get(key) || 0) + 1);
    return acc;
  }, new Map());
  return Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit).map(([value, count]) => ({ value, count }));
}

function hashText(text) {
  let hash = 0;
  const input = String(text || "");
  for (let i = 0; i < input.length; i += 1) {
    hash = ((hash << 5) - hash + input.charCodeAt(i)) | 0;
  }
  return Math.abs(hash).toString(36);
}

export {
  buildEntityBrandSnapshot
};
