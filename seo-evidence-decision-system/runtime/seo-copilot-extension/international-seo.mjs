function buildInternationalSeoSnapshot(db = {}, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const generatedAt = input.generatedAt || new Date().toISOString();
  const profile = findProfile(db, host);
  const evidence = collectEvidence(db, host, profile);
  const rows = buildRows(evidence, { host, profile });
  const tasks = buildInternationalSeoTasks(rows, { host, site: input.site || host });
  return {
    ok: true,
    id: input.id || `international_seo_${Date.now()}`,
    createdAt: generatedAt,
    site: String(input.site || host || ""),
    host,
    locales: evidence.locales,
    rowCount: rows.length,
    taskCount: tasks.length,
    rows,
    tasks,
    summary: summarizeRows(rows, evidence),
    integrity: [
      "International SEO uses site profile locale configuration, page audit/crawl evidence, sitemap diagnostics and URL inventory rows only.",
      "It checks hreflang, return tags, x-default, locale/canonical alignment, localized sitemap evidence, mixed language risk, cross-locale duplicate risk and auto-redirect risk from available local evidence.",
      "It does not call Google Search Console, Google indexing systems, geo SERPs, browser-location redirects, translation APIs or live rank trackers.",
      "International SEO tasks require later crawl/page/sitemap/profile proof before they can be marked verified."
    ]
  };
}

function collectEvidence(db, host, profile) {
  const audits = filterByHost(db.audits || [], host, (item) => item.host || item.origin || item.url);
  const siteAudits = filterByHost(db.siteAudits || [], host, (item) => item.host || item.site);
  const sitemapDiagnostics = filterByHost(db.sitemapDiagnostics || [], host, (item) => item.host || item.site);
  const urlInventories = filterByHost(db.urlInventories || [], host, (item) => item.host || item.site);
  const latestSiteAudit = siteAudits[siteAudits.length - 1] || null;
  const latestSitemap = sitemapDiagnostics[sitemapDiagnostics.length - 1] || null;
  const latestInventory = urlInventories[urlInventories.length - 1] || null;
  const pages = [
    ...audits.map(normalizeAuditPage),
    ...((latestSiteAudit && latestSiteAudit.pages) || []).map(normalizeCrawlPage)
  ].filter((page) => page.url);
  const sitemapRows = ((latestSitemap && latestSitemap.rows) || []).map((row) => ({ ...row, source: "sitemap_diagnostics" }));
  const inventoryRows = ((latestInventory && latestInventory.rows) || []).map((row) => ({ ...row, source: "url_inventory" }));
  const locales = normalizeLocaleList(profile.locales || profile.languages || profile.hreflangLocales || profile.locale);
  return {
    profile,
    pages,
    sitemapRows,
    inventoryRows,
    locales: locales.length ? locales : inferLocalesFromPages(pages),
    localeSitemaps: normalizeLocaleSitemaps(profile.localeSitemaps || profile.sitemapsByLocale || profile.sitemapLocales || profile.sitemapUrls),
    autoRedirectPolicy: profile.autoRedirectPolicy || profile.localeRedirectPolicy || profile.geoRedirectPolicy || "",
    latestSiteAudit,
    latestSitemap,
    latestInventory
  };
}

function buildRows(evidence) {
  const rows = [];
  const localeGroups = groupPagesByLocale(evidence.pages, evidence.locales);
  const alternateEdges = collectAlternateEdges(evidence.pages);
  const pagesWithHreflang = evidence.pages.filter((page) => page.hreflangs.length);
  const returnIssues = collectReturnIssues(evidence.pages);
  const xDefaultEdges = alternateEdges.filter((edge) => edge.lang.toLowerCase() === "x-default");
  const canonicalMismatch = evidence.pages.filter((page) => page.locale && page.canonical && localeFromUrl(page.canonical, evidence.locales) && localeFromUrl(page.canonical, evidence.locales) !== page.locale);
  const missingLocalizedCanonicals = evidence.pages.filter((page) => page.locale && (!page.canonical || normalizeUrlForSet(page.canonical) !== normalizeUrlForSet(page.url)));
  const localeSitemapRows = localeSitemapEvidence(evidence);
  const mixedLanguageRows = evidence.pages.filter((page) => page.locale && isMixedLanguage(page));
  const duplicateRows = crossLocaleDuplicateRows(localeGroups);
  const autoRedirectWeak = /auto|geo|ip|browser|force/i.test(String(evidence.autoRedirectPolicy || ""));

  rows.push(row({
    checkId: "locale_profile",
    status: evidence.locales.length >= 2 ? "pass" : evidence.locales.length === 1 ? "weak" : "missing",
    priority: evidence.locales.length >= 2 ? "P3" : "P1",
    title: "International locale profile is configured",
    evidence: evidence.locales.length ? `Locales=${evidence.locales.join(", ")}.` : "No locales/languages were configured or inferred from crawl evidence.",
    recommendation: "Configure the real target locales, for example en, zh, ja, and keep route, html lang, hreflang and sitemap generation aligned."
  }));

  rows.push(row({
    checkId: "hreflang_exists",
    status: pagesWithHreflang.length ? "pass" : evidence.locales.length >= 2 ? "missing" : "unavailable",
    priority: pagesWithHreflang.length ? "P3" : evidence.locales.length >= 2 ? "P1" : "P3",
    title: "Hreflang tags exist on localized pages",
    evidence: pagesWithHreflang.length ? `${pagesWithHreflang.length} page(s) include hreflang alternates.` : evidence.locales.length >= 2 ? "Multiple locales are configured but no page/crawl evidence shows hreflang alternates." : "Single-locale site or no locale evidence; hreflang may not be required.",
    recommendation: "Add reciprocal hreflang alternates for each localized URL cluster, including self-references."
  }));

  rows.push(...returnIssues.map((issue) => row({
    checkId: `hreflang_return_${hashText(`${issue.sourceUrl}:${issue.targetUrl}:${issue.lang}`)}`,
    status: "missing",
    priority: "P1",
    title: "Hreflang missing return tag",
    url: issue.sourceUrl,
    evidence: `${issue.sourceUrl} declares ${issue.lang} -> ${issue.targetUrl}, but the target page did not link back in crawl evidence.`,
    recommendation: "Add a return hreflang tag on the target URL pointing back to the source URL, or remove the broken alternate if no localized page exists."
  })));

  rows.push(row({
    checkId: "x_default",
    status: xDefaultEdges.length ? "pass" : evidence.locales.length >= 2 ? "weak" : "unavailable",
    priority: xDefaultEdges.length ? "P3" : evidence.locales.length >= 2 ? "P2" : "P3",
    title: "x-default hreflang is present where useful",
    evidence: xDefaultEdges.length ? `${xDefaultEdges.length} x-default alternate(s) found.` : evidence.locales.length >= 2 ? "No x-default alternate found in page/crawl evidence." : "x-default is usually only relevant for multi-locale sites.",
    recommendation: "For language selector, global home or fallback pages, add x-default to the correct fallback URL."
  }));

  rows.push(row({
    checkId: "language_region_mapping",
    status: invalidLocaleRows(evidence.pages, evidence.locales).length ? "weak" : evidence.locales.length ? "pass" : "missing",
    priority: invalidLocaleRows(evidence.pages, evidence.locales).length ? "P2" : evidence.locales.length ? "P3" : "P1",
    title: "Language/region mapping is consistent",
    evidence: invalidLocaleRows(evidence.pages, evidence.locales).length ? `${invalidLocaleRows(evidence.pages, evidence.locales).length} page(s) have route/html lang/hreflang locale mismatch.` : evidence.locales.length ? "Configured/inferred locale mappings are consistent in available evidence." : "No language/region mapping evidence is available.",
    recommendation: "Keep route prefix, html lang and hreflang values consistent, for example /en with en and /ja with ja."
  }));

  rows.push(...canonicalMismatch.map((page) => row({
    checkId: `localized_canonical_mismatch_${hashText(page.url)}`,
    status: "missing",
    priority: "P1",
    title: "Localized canonical points to another locale",
    url: page.url,
    evidence: `${page.url} locale=${page.locale} canonical=${page.canonical}.`,
    recommendation: "Set canonical to the same localized URL unless deliberate consolidation is supported by proof. Use hreflang, not cross-locale canonical, for language variants."
  })));

  rows.push(...missingLocalizedCanonicals.filter((page) => !canonicalMismatch.includes(page)).map((page) => row({
    checkId: `localized_canonical_self_${hashText(page.url)}`,
    status: "weak",
    priority: "P2",
    title: "Localized page is not self-canonical",
    url: page.url,
    evidence: `${page.url} canonical=${page.canonical || "missing"}.`,
    recommendation: "For indexable localized pages, use a self-referencing canonical and connect language versions with hreflang."
  })));

  rows.push(row({
    checkId: "localized_sitemap",
    status: localeSitemapRows.length ? "pass" : evidence.locales.length >= 2 ? "weak" : "unavailable",
    priority: localeSitemapRows.length ? "P3" : evidence.locales.length >= 2 ? "P2" : "P3",
    title: "Localized sitemap evidence exists",
    evidence: localeSitemapRows.length ? `${localeSitemapRows.length} sitemap/url inventory row(s) contain locale paths or locale sitemap sources.` : evidence.locales.length >= 2 ? "No locale-specific sitemap evidence was found from profile/sitemap diagnostics/url inventory." : "Single-locale site or no sitemap evidence.",
    recommendation: "Expose locale-specific sitemap URLs or ensure the public sitemap contains final self-canonical URLs for each locale."
  }));

  rows.push(...mixedLanguageRows.map((page) => row({
    checkId: `mixed_language_${hashText(page.url)}`,
    status: "weak",
    priority: "P2",
    title: "Possible mixed-language content",
    url: page.url,
    evidence: `${page.url} locale=${page.locale}; text appears to mix language scripts in title/description/H1/body evidence.`,
    recommendation: "Review the localized copy, navigation, FAQ and template strings. Keep boilerplate and primary content in the intended language."
  })));

  rows.push(...duplicateRows.map((item) => row({
    checkId: `cross_locale_duplicate_${hashText(item.key)}`,
    status: "weak",
    priority: "P2",
    title: "Cross-locale duplicate risk",
    url: item.urls[0] || "",
    evidence: `${item.urls.length} locale pages have very similar title/H1 signals: ${item.urls.join(", ")}`,
    recommendation: "Make each locale a real translation/localization, not only a copied template. Align hreflang clusters after content is localized."
  })));

  rows.push(row({
    checkId: "auto_redirect_risk",
    status: autoRedirectWeak ? "weak" : "unavailable",
    priority: autoRedirectWeak ? "P1" : "P3",
    title: "Auto-redirect risk is documented",
    evidence: autoRedirectWeak ? `Profile indicates locale redirect policy: ${evidence.autoRedirectPolicy}.` : "No browser/IP/geo auto-redirect evidence was configured.",
    recommendation: "Avoid forcing Googlebot/users away from a localized URL by IP or browser language. Use banners/selectors and let every locale URL remain crawlable."
  }));

  return rows;
}

function buildInternationalSeoTasks(rows, input = {}) {
  const now = new Date().toISOString();
  return rows
    .filter((item) => ["missing", "weak"].includes(item.status) && ["P1", "P2"].includes(item.priority))
    .map((item, index) => ({
      id: `international_seo_task_${Date.now()}_${index}`,
      createdAt: now,
      updatedAt: now,
      source: "international_seo",
      site: input.site || "",
      host: input.host || "",
      url: item.url || "",
      keyword: item.checkId || "",
      evidenceId: item.id || "",
      status: "todo",
      priority: item.priority,
      priorityScore: priorityScore(item.priority),
      category: "international_seo",
      title: item.title,
      why: item.evidence,
      how: item.recommendation,
      evidence: [{ checkId: item.checkId, status: item.status, evidence: item.evidence }],
      verificationSteps: [
        "Update localized canonical, hreflang, sitemap, route, or content using real locale/page evidence.",
        "Re-run Site Audit/crawl or Sitemap Diagnostics for the affected locale URLs.",
        "Confirm return tags, localized canonical, language mapping, and sitemap evidence are fixed in the later snapshot.",
        "Attach proof before marking verified."
      ],
      proof: { required: true, status: "missing", note: "Verified requires later crawl/page/sitemap/profile evidence; indexing/ranking is not assumed." }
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
    locales: evidence.locales.length,
    localizedPages: evidence.pages.filter((page) => page.locale).length,
    pagesWithHreflang: evidence.pages.filter((page) => page.hreflangs.length).length,
    returnIssues: collectReturnIssues(evidence.pages).length,
    xDefault: collectAlternateEdges(evidence.pages).filter((edge) => edge.lang.toLowerCase() === "x-default").length,
    localizedSitemapRows: localeSitemapEvidence(evidence).length,
    mixedLanguage: evidence.pages.filter((page) => page.locale && isMixedLanguage(page)).length,
    duplicateRisks: crossLocaleDuplicateRows(groupPagesByLocale(evidence.pages, evidence.locales)).length
  };
}

function row(input) {
  return {
    id: `intl_${hashText(input.checkId)}`,
    checkId: input.checkId || "",
    status: input.status || "unavailable",
    priority: input.priority || "P3",
    title: input.title || input.checkId || "International SEO check",
    url: input.url || "",
    evidence: input.evidence || "",
    recommendation: input.recommendation || ""
  };
}

function normalizeAuditPage(audit) {
  const raw = audit.raw || {};
  const url = audit.url || raw.url || "";
  return normalizePage({
    url,
    title: raw.title || audit.title || "",
    description: raw.description || "",
    h1: raw.headings && raw.headings.find((item) => item.tag === "H1")?.text || raw.h1 || "",
    text: [raw.title, raw.description, raw.visibleTextSample, audit.summary && audit.summary.text].filter(Boolean).join(" "),
    canonical: raw.canonical || audit.canonical || "",
    lang: raw.lang || raw.htmlLang || audit.lang || "",
    hreflangs: raw.hreflang && Array.isArray(raw.hreflang.items) ? raw.hreflang.items : audit.hreflangs || [],
    hreflangReturnIssues: audit.hreflangReturnIssues || raw.hreflangReturnIssues || []
  });
}

function normalizeCrawlPage(page) {
  return normalizePage({
    url: page.url || "",
    title: page.title || "",
    description: page.description || "",
    h1: page.h1 || "",
    text: [page.title, page.description, page.h1, page.bodyText, page.visibleTextSample].filter(Boolean).join(" "),
    canonical: page.canonical || "",
    lang: page.lang || page.htmlLang || "",
    hreflangs: page.hreflangs || [],
    hreflangReturnIssues: page.hreflangReturnIssues || []
  });
}

function normalizePage(page) {
  const locale = localeFromUrl(page.url) || normalizeLocale(page.lang);
  return {
    ...page,
    url: String(page.url || ""),
    canonical: String(page.canonical || ""),
    lang: normalizeLocale(page.lang || ""),
    locale,
    hreflangs: normalizeHreflangs(page.hreflangs),
    hreflangReturnIssues: Array.isArray(page.hreflangReturnIssues) ? page.hreflangReturnIssues : []
  };
}

function normalizeHreflangs(value) {
  return (Array.isArray(value) ? value : []).map((item) => ({
    lang: normalizeLocale(item.lang || item.hreflang || ""),
    href: String(item.href || item.url || "").trim()
  })).filter((item) => item.lang || item.href);
}

function collectAlternateEdges(pages) {
  return (Array.isArray(pages) ? pages : []).flatMap((page) => page.hreflangs.map((alternate) => ({
    sourceUrl: page.url,
    lang: alternate.lang || "",
    href: alternate.href || ""
  })));
}

function collectReturnIssues(pages) {
  const explicit = (Array.isArray(pages) ? pages : []).flatMap((page) => (page.hreflangReturnIssues || []).map((issue) => ({
    sourceUrl: issue.sourceUrl || page.url,
    targetUrl: issue.targetUrl || issue.href || "",
    lang: issue.lang || ""
  })));
  if (explicit.length) return uniqueIssueRows(explicit);
  const byUrl = new Map((Array.isArray(pages) ? pages : []).map((page) => [normalizeUrlForSet(page.url), page]));
  const issues = [];
  (Array.isArray(pages) ? pages : []).forEach((page) => {
    page.hreflangs.forEach((alternate) => {
      if (!alternate.href || /^x-default$/i.test(alternate.lang || "")) return;
      const target = byUrl.get(normalizeUrlForSet(alternate.href));
      if (!target) return;
      const linksBack = target.hreflangs.some((targetAlt) => normalizeUrlForSet(targetAlt.href) === normalizeUrlForSet(page.url));
      if (!linksBack) issues.push({ sourceUrl: page.url, targetUrl: alternate.href, lang: alternate.lang || "" });
    });
  });
  return uniqueIssueRows(issues);
}

function uniqueIssueRows(rows) {
  const seen = new Set();
  return rows.filter((row) => {
    const key = `${row.sourceUrl}|${row.targetUrl}|${row.lang}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function groupPagesByLocale(pages, locales) {
  const groups = new Map();
  (Array.isArray(pages) ? pages : []).forEach((page) => {
    const locale = page.locale || localeFromUrl(page.url, locales) || "";
    if (!locale) return;
    const list = groups.get(locale) || [];
    list.push(page);
    groups.set(locale, list);
  });
  return groups;
}

function invalidLocaleRows(pages, locales) {
  return (Array.isArray(pages) ? pages : []).filter((page) => {
    const routeLocale = localeFromUrl(page.url, locales);
    const htmlLocale = normalizeLocale(page.lang);
    if (routeLocale && htmlLocale && !sameLanguage(routeLocale, htmlLocale)) return true;
    return page.hreflangs.some((alternate) => alternate.href && alternate.lang && localeFromUrl(alternate.href, locales) && !sameLanguage(localeFromUrl(alternate.href, locales), alternate.lang));
  });
}

function localeSitemapEvidence(evidence) {
  const localeSet = new Set(evidence.locales.map(normalizeLocale).filter(Boolean));
  const profileRows = Object.entries(evidence.localeSitemaps || {}).flatMap(([locale, urls]) => normalizeStringList(urls).map((url) => ({ locale: normalizeLocale(locale), url })));
  const sitemapRows = [...(evidence.sitemapRows || []), ...(evidence.inventoryRows || [])].filter((row) => {
    const url = row.url || "";
    return Array.from(localeSet).some((locale) => locale && new RegExp(`/${escapeRegExp(locale.split("-")[0])}(?:/|$)`, "i").test(url));
  });
  return [...profileRows, ...sitemapRows];
}

function crossLocaleDuplicateRows(localeGroups) {
  const rows = [];
  const pages = Array.from(localeGroups.values()).flat();
  const byKey = new Map();
  pages.forEach((page) => {
    const key = duplicateKey(page);
    if (!key) return;
    const list = byKey.get(key) || [];
    list.push(page);
    byKey.set(key, list);
  });
  byKey.forEach((list, key) => {
    const locales = new Set(list.map((page) => page.locale).filter(Boolean));
    if (list.length > 1 && locales.size > 1) rows.push({ key, urls: list.map((page) => page.url), locales: Array.from(locales) });
  });
  return rows;
}

function duplicateKey(page) {
  const text = normalizeDuplicateText(`${page.title || ""} ${page.h1 || ""}`);
  return text.length >= 12 ? text : "";
}

function normalizeDuplicateText(value) {
  return String(value || "").toLowerCase().replace(/\b(en|english|zh|chinese|ja|japanese|日本語|中文)\b/g, "").replace(/[^a-z0-9\u4e00-\u9fff]+/g, " ").trim();
}

function isMixedLanguage(page) {
  const text = `${page.title || ""} ${page.description || ""} ${page.h1 || ""} ${page.text || ""}`;
  const hasCjk = /[\u3040-\u30ff\u3400-\u9fff]/.test(text);
  const hasLatinWords = /[a-z]{4,}/i.test(text);
  const locale = normalizeLocale(page.locale || page.lang || "");
  if (/^(zh|ja|ko)/i.test(locale)) return hasLatinWords && latinWordCount(text) >= 8;
  if (/^(en|fr|de|es|it|pt)/i.test(locale)) return hasCjk;
  return hasCjk && hasLatinWords;
}

function latinWordCount(text) {
  return (String(text || "").match(/[a-z]{4,}/gi) || []).length;
}

function inferLocalesFromPages(pages) {
  return unique((Array.isArray(pages) ? pages : []).map((page) => page.locale || localeFromUrl(page.url) || normalizeLocale(page.lang)).filter(Boolean));
}

function localeFromUrl(url, locales = []) {
  const path = pathFromUrl(url);
  const first = path.split("/").filter(Boolean)[0] || "";
  const locale = normalizeLocale(first);
  if (!locale) return "";
  const configured = normalizeLocaleList(locales);
  if (!configured.length) return /^[a-z]{2}(?:-[a-z]{2})?$/i.test(locale) ? locale : "";
  return configured.some((item) => sameLanguage(item, locale) || item === locale) ? locale : "";
}

function normalizeLocale(value) {
  const text = String(value || "").trim().replace("_", "-");
  if (!text || /^x-default$/i.test(text)) return /^x-default$/i.test(text) ? "x-default" : "";
  const match = text.match(/^([a-z]{2,3})(?:-([a-z]{2}|\d{3}))?/i);
  if (!match) return "";
  return [match[1].toLowerCase(), match[2] ? match[2].toUpperCase() : ""].filter(Boolean).join("-");
}

function normalizeLocaleList(value) {
  return unique(normalizeStringList(value).map(normalizeLocale).filter(Boolean));
}

function normalizeLocaleSitemaps(value) {
  if (!value) return {};
  if (Array.isArray(value)) return { all: value };
  if (typeof value === "object") return value;
  return { all: normalizeStringList(value) };
}

function sameLanguage(a, b) {
  const left = normalizeLocale(a).split("-")[0];
  const right = normalizeLocale(b).split("-")[0];
  return Boolean(left && right && left === right);
}

function pathFromUrl(value) {
  try {
    return new URL(value).pathname || "";
  } catch (_error) {
    return String(value || "");
  }
}

function normalizeStringList(value) {
  if (Array.isArray(value)) return value.map(String).map((item) => item.trim()).filter(Boolean);
  if (value == null || value === "") return [];
  return String(value).split(/[;\n,|]+/).map((item) => item.trim()).filter(Boolean);
}

function findProfile(db, host) {
  return (db.sites || []).find((site) => !host || normalizeHost(site.host || site.canonicalHost || site.origin) === host) || {};
}

function filterByHost(rows, host, valueFn) {
  if (!host) return Array.isArray(rows) ? rows : [];
  return (Array.isArray(rows) ? rows : []).filter((item) => normalizeHost(valueFn(item) || "") === host || String(valueFn(item) || "").includes(host));
}

function normalizeHost(value) {
  return String(value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
}

function normalizeUrlForSet(value) {
  return String(value || "").trim().replace(/\/$/, "").toLowerCase();
}

function priorityScore(priority) {
  return { P0: 100, P1: 75, P2: 50, P3: 25 }[priority] || 50;
}

function unique(values) {
  return Array.from(new Set((values || []).map(String).filter(Boolean)));
}

function escapeRegExp(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hashText(text) {
  let hash = 0;
  const input = String(text || "");
  for (let i = 0; i < input.length; i += 1) {
    hash = ((hash << 5) - hash + input.charCodeAt(i)) | 0;
  }
  return Math.abs(hash).toString(36);
}

export { buildInternationalSeoSnapshot };
