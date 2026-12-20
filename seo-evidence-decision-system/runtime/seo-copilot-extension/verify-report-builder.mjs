import { buildSitemapDiagnosticsSnapshot } from "./sitemap-diagnostics.mjs";
import { buildContentBriefReport, buildTaskReport, buildWorkbenchReport, buildWorkbenchReportExports } from "./report-builder.mjs";
import { gscImportedSnapshot } from "./test-helpers/gsc-fixtures.mjs";

const db = {
  audits: [
    { id: "audit_1", evidenceId: "ev_1", url: "https://example.com/page", score: 80 }
  ],
  siteAudits: [
    {
      id: "site_audit_1",
      host: "example.com",
      pageCount: 2,
      issueCount: 2,
      taskCount: 2,
      summary: { priorityCounts: { P0: 1, P1: 1 } },
      issues: [
        { priority: "P0", title: "Missing title", url: "https://example.com/no-title" }
      ]
    }
  ],
  urlInspections: [
    {
      id: "url_inspection_1",
      host: "example.com",
      rowCount: 2,
      taskCount: 1,
      summary: { acceptedExclusions: 1, severityCounts: { P0: 1, accepted: 1 } },
      rows: [
        { severity: "P0", category: "noindex", url: "https://example.com/en/noindex", coverageState: "Excluded by noindex tag" },
        { severity: "accepted", category: "acceptable_exclusion", url: "https://example.com/chats", coverageState: "Excluded by noindex tag" }
      ]
    }
  ],
  urlInventories: [
    {
      id: "url_inventory_1",
      host: "example.com",
      site: "example.com",
      rowCount: 490183,
      taskCount: 2,
      sourceStatus: { siteAudit: "available", urlInspection: "available", siteProfile: "unavailable" },
      summary: {
        urls: 490183,
        crawled: 2,
        inSitemap: 2,
        inUrlInspection: 1,
        indexable: 490000,
        acceptedExclusions: 1,
        indexableMissingSitemap: 1,
        sitemapNonIndexable: 1,
        orphanIndexable: 489000,
        sitemapOnly: 488000,
        inspectionNotIndexed: 0,
        canonicalConflicts: 0,
        tasks: 2
      },
      rows: [
        { priority: "P1", inventoryState: "indexable_missing_sitemap", url: "https://example.com/orphan", inCrawl: true, inSitemap: false, inUrlInspection: false, statusCode: 200, indexable: true, inlinks: 0, canonical: "https://example.com/orphan", coverageState: "", acceptedExclusion: false, reason: "Crawl evidence says this URL is indexable, but sitemap evidence says it is missing.", evidence: ["site_audit:site_audit_1"] },
        { priority: "P0", inventoryState: "sitemap_non_indexable", url: "https://example.com/noindex-in-sitemap", inCrawl: true, inSitemap: true, inUrlInspection: false, statusCode: 200, indexable: false, inlinks: 2, canonical: "https://example.com/noindex-in-sitemap", coverageState: "", acceptedExclusion: false, reason: "Sitemap includes a URL that is not cleanly indexable according to crawl or canonical evidence.", evidence: ["site_audit:site_audit_1"] },
        { priority: "accepted", inventoryState: "accepted_exclusion", url: "https://example.com/chats", inCrawl: false, inSitemap: "", inUrlInspection: true, statusCode: "", indexable: "", inlinks: "", canonical: "", coverageState: "Excluded by noindex tag", acceptedExclusion: true, reason: "This URL matches accepted utility, private, static, deleted, mock, or intentionally excluded patterns.", evidence: ["url_inspection:url_inspection_1"] }
      ],
      integrity: ["URL Inventory uses local crawl/Site Audit rows and imported URL Inspection CSV rows only."]
    }
  ],
  sitemapDiagnostics: [
    {
      id: "sitemap_diag_1",
      host: "example.com",
      site: "example.com",
      sourceCount: 1,
      rowCount: 490183,
      taskCount: 2,
      roots: ["https://example.com/sitemap.xml"],
      sourceStatus: { fetch: "available", siteProfile: "available", siteAudit: "available", urlInventory: "available" },
      summary: {
        urls: 490183,
        sources: 1,
        sitemapIndexes: 0,
        urlsets: 1,
        childSitemaps: 0,
        withLastmod: 2,
        acceptedExclusions: 0,
        sitemap4xx: 1,
        sitemapNoindex: 1,
        sitemapRedirect: 0,
        canonicalConflicts: 0,
        uncrawled: 488000,
        tasks: 2
      },
      rows: [
        { priority: "P0", issueType: "sitemap_4xx", url: "https://example.com/deleted", sourceSitemaps: ["https://example.com/sitemap.xml"], statusCode: 404, indexable: false, lastmod: "2026-06-01", canonical: "", reason: "Sitemap URL has crawl status HTTP 404.", evidence: ["sitemap:https://example.com/sitemap.xml", "site_audit:site_audit_1"] },
        { priority: "P0", issueType: "sitemap_noindex", url: "https://example.com/noindex-in-sitemap", sourceSitemaps: ["https://example.com/sitemap.xml"], statusCode: 200, indexable: false, lastmod: "2026-06-02", canonical: "https://example.com/noindex-in-sitemap", reason: "Sitemap contains a URL that crawl/inventory evidence says is not indexable.", evidence: ["sitemap:https://example.com/sitemap.xml", "url_inventory:url_inventory_1"] },
        { priority: "P3", issueType: "sitemap_uncrawled", url: "https://example.com/uncrawled", sourceSitemaps: ["https://example.com/sitemap.xml"], statusCode: "", indexable: "", lastmod: "", canonical: "", reason: "URL appears in sitemap, but no crawl or URL Inventory evidence is available yet.", evidence: ["sitemap:https://example.com/sitemap.xml"] }
      ],
      integrity: ["Sitemap Diagnostics uses public XML and local Site Audit/URL Inventory evidence only."]
    }
  ],
  keywordMatrices: [
    {
      id: "matrix_1",
      host: "example.com",
      rowCount: 1,
      taskCount: 1,
      briefCount: 1,
      matrix: [
        { keyword: "ai roleplay app", action: "review_existing_page", volume: 1200, intent: "commercial", currentRank: 9, competitorRank: 3, myLandingPage: "https://example.com/ai-roleplay" }
      ]
    }
  ],
  contentBriefs: [
    {
      host: "example.com",
      keyword: "ai roleplay app",
      intent: "commercial",
      pageType: "landing",
      title: "AI Roleplay App",
      h1: "AI Roleplay App",
      targetUrl: "https://example.com/ai-roleplay",
      outline: ["What AI roleplay app means", "Use cases", "FAQ"],
      faq: ["What is an AI roleplay app?"],
      internalLinks: [{ anchor: "ai roleplay app", target: "https://example.com/ai-roleplay" }],
      competitorEvidence: [{ competitor: "competitor.example", url: "https://competitor.example/ai-roleplay", position: 3 }],
      schema: ["WebPage", "FAQPage"]
    }
  ],
  serpEvidenceSnapshots: [
    {
      id: "serp_1",
      host: "example.com",
      site: "example.com",
      sourceLabel: "SERP CSV",
      rowCount: 1,
      taskCount: 3,
      rows: [
        {
          query: "ai roleplay app",
          country: "US",
          device: "desktop",
          timestamp: "2026-06-18",
          serpFeatures: ["People also ask", "Featured snippet"],
          paaQuestions: ["What is an AI roleplay app?"],
          aiOverviewPresence: true,
          redditForumPresence: true,
          videoPresence: false,
          competitorUrls: ["https://competitor.example/ai-roleplay"],
          recommendedAction: "Rewrite snippet for SERP features."
        }
      ],
      integrity: ["This module does not scrape Google SERPs by itself."]
    }
  ],
  conversionSnapshots: [
    {
      id: "conversion_1",
      host: "example.com",
      site: "example.com",
      sourceLabel: "GA4 CSV",
      rowCount: 1,
      taskCount: 2,
      rows: [
        {
          landingPage: "https://example.com/ai-roleplay",
          query: "ai roleplay app",
          sessions: 300,
          users: 250,
          views: 420,
          engagedSessions: 60,
          engagementRate: 0.2,
          conversions: 0,
          conversionRate: 0,
          revenue: 0,
          conversionValue: 50,
          sourceMedium: "google / organic",
          opportunityType: "high_traffic_no_conversion",
          recommendedAction: "Review CTA and conversion path."
        }
      ],
      integrity: ["This module does not estimate or fabricate sessions."]
    }
  ],
  logAnalysisSnapshots: [
    {
      id: "log_1",
      host: "example.com",
      site: "example.com",
      sourceLabel: "CDN Logs",
      rowCount: 2,
      taskCount: 1,
      rows: [
        {
          url: "https://example.com/deleted",
          path: "/deleted",
          status: 404,
          method: "GET",
          botFamily: "googlebot",
          isGooglebot: true,
          acceptedCrawlNoise: false,
          issueType: "googlebot_404",
          timestamp: "2026-06-18T00:00:00Z",
          recommendedAction: "Restore or redirect."
        },
        {
          url: "https://example.com/_next/static/app.js",
          path: "/_next/static/app.js",
          status: 200,
          method: "GET",
          botFamily: "googlebot",
          isGooglebot: true,
          acceptedCrawlNoise: true,
          acceptedReason: "/\\/_next\\//",
          issueType: "accepted_noise",
          timestamp: "2026-06-18T00:01:00Z",
          recommendedAction: "Accepted crawl noise."
        }
      ],
      integrity: ["Log analysis uses imported server/CDN log rows supplied by the user."]
    }
  ],
  internalLinkGraphs: [
    {
      ok: true,
      id: "internal_link_graph_1",
      host: "example.com",
      site: "example.com",
      sourceAuditId: "site_audit_1",
      pageCount: 2,
      edgeCount: 1,
      recommendationCount: 1,
      taskCount: 1,
      summary: { orphanPages: 1, deepPages: 0, weakPages: 1 },
      recommendations: [
        {
          priority: "P1",
          category: "orphan_page",
          sourceUrl: "https://example.com/",
          targetUrl: "https://example.com/ai-roleplay",
          anchor: "ai roleplay app",
          reason: "Target page has no discovered internal inlinks.",
          evidence: { targetInlinks: 0, targetDepth: 5, sourceOutlinks: 8 }
        }
      ],
      metrics: [
        { url: "https://example.com/ai-roleplay", inlinks: 0, outlinks: 2, depth: 5, isOrphan: true, isDeep: true, isWeak: false }
      ],
      integrity: ["Internal link graph uses crawled Site Audit pages and link details only."]
    }
  ],
  pageSpeedSnapshots: [
    {
      ok: true,
      id: "pagespeed_1",
      host: "example.com",
      site: "example.com",
      sourceLabel: "PSI CSV",
      rowCount: 1,
      taskCount: 2,
      summary: { goodCwv: 0, needsImprovement: 0, poorCwv: 1 },
      rows: [
        {
          url: "https://example.com/ai-roleplay",
          strategy: "mobile",
          performanceScore: 44,
          cwvVerdict: "poor",
          lcpMs: 5200,
          inpMs: 620,
          cls: 0.31,
          fcpMs: 2400,
          ttfbMs: 980,
          opportunities: ["lcp", "inp", "cls", "ttfb"],
          capturedAt: "2026-06-18",
          source: "psi_csv"
        }
      ],
      integrity: ["Browser-session LCP in the popup is not treated as CrUX field data."]
    }
  ],
  outcomeValidationSnapshots: [
    {
      ok: true,
      id: "outcome_validation_1",
      createdAt: "2026-06-18T00:00:00.000Z",
      host: "example.com",
      site: "example.com",
      rowCount: 2,
      taskCount: 1,
      schemaVersion: "2.0",
      evaluatorVersion: "2.1.0",
      summary: { rows: 2, tasks: 1, observedChange: 1, statisticallyUncertain: 0, likelyImprovement: 0, causalEstimateWithControl: 0, regressed: 0, noMeasurableChange: 0, awaitingFollowup: 1, proofWithoutOutcome: 1, withFollowupEvidence: 1 },
      rows: [
        {
          taskId: "task_verified",
          priority: "P1",
          status: "verified",
          outcomeStatus: "observed_change",
          observedDirection: "positive",
          attribution: "none",
          causalLanguageAllowed: false,
          proofStatus: "provided",
          followupEvidence: 2,
          title: "Rewrite title",
          url: "https://example.com/page",
          keyword: "ai roleplay app",
          baselineAt: "2026-06-17T00:00:00.000Z",
          nextStep: "Keep monitoring.",
          checks: [{ type: "traffic", verdict: "observed_change", observedDirection: "positive" }, { type: "ranking", verdict: "observed_change", observedDirection: "positive" }],
          evidence: ["later GSC row traffic_2", "later Position Tracking row rank_2"]
        },
        {
          taskId: "task_missing",
          priority: "P2",
          status: "verified",
          outcomeStatus: "awaiting_followup",
          observedDirection: "unknown",
          attribution: "none",
          causalLanguageAllowed: false,
          proofStatus: "provided",
          followupEvidence: 0,
          title: "Missing title",
          url: "https://example.com/no-title",
          baselineAt: "2026-06-17T00:00:00.000Z",
          nextStep: "Import later audit evidence.",
          checks: [],
          evidence: []
        }
      ],
      integrity: ["A positive point delta is not evidence of likely or causal SEO improvement."]
    }
  ],
  tasks: [
    { id: "task_missing", host: "example.com", priority: "P0", priorityScore: 100, status: "todo", title: "Missing title", url: "https://example.com/no-title", proof: { required: true, status: "missing" } },
    { id: "task_verified", host: "example.com", priority: "P1", priorityScore: 75, status: "verified", title: "Rewrite title", url: "https://example.com/page", proof: { required: true, status: "provided", note: "ev_2" } },
    { id: "task_weak_note", host: "example.com", priority: "P2", priorityScore: 45, status: "verified", title: "Weak note proof", url: "https://example.com/weak", proof: { required: true, status: "provided", note: "Checked manually." } },
    { id: "task_external_boundary", host: "example.com", priority: "P2", priorityScore: 35, status: "todo", source: "prd_coverage_setup", category: "external_dependency", title: "Semrush paid export boundary", proof: { required: true, status: "provided", note: "External boundary proof attached for Semrush paid export boundary. Boundary: this proof documents the dependency and does not prove the dependency is solved.", evidenceId: "external_boundary:semrush_paid_export" } }
  ],
  jobs: [
    { jobId: "job_ok", siteId: "example.com", host: "example.com", jobType: "site_crawl", status: "succeeded", createdAt: "2026-06-17T00:00:00Z", startedAt: "2026-06-17T00:00:01Z", finishedAt: "2026-06-17T00:00:02Z", snapshotId: "site_audit_1", inputRefs: ["https://example.com"], outputRefs: ["site_audit:site_audit_1"], errorCode: "", errorMessage: "" },
    { jobId: "job_fail", siteId: "example.com", host: "example.com", jobType: "semrush_keyword_magic_import", status: "failed", createdAt: "2026-06-17T01:00:00Z", startedAt: "2026-06-17T01:00:01Z", finishedAt: "2026-06-17T01:00:02Z", snapshotId: "", inputRefs: ["keyword_magic.csv"], outputRefs: [], errorCode: "validation_error", errorMessage: "Missing required column: Keyword" }
  ],
  contentQualitySnapshots: [
    {
      ok: true,
      host: "example.com",
      summary: { pages: 1, averageScore: 35, highRisk: 1, mediumRisk: 0, tasks: 1 },
      rows: [
        { url: "https://example.com/thin", qualityScore: 35, helpfulContentRisk: "high", rewritePriority: "P1", wordCount: 90, title: "Thin", evidenceNeeded: ["Intent Satisfaction: Page is thin"], recommendedAction: "Rewrite with evidence." }
      ],
      tasks: [],
      integrity: ["This quality rubric uses collected page audit and crawl evidence only."]
    }
  ],
  trafficSnapshots: [
    gscImportedSnapshot({
      id: "traffic_1",
      host: "example.com",
      source: "gsc_csv",
      sourceLabel: "GSC CSV",
      totals: { clicks: 10, impressions: 100, ctr: 0.1, avgPosition: 5.2 },
      rows: [
        { query: "best ai roleplay app", page: "https://example.com/ai-roleplay", clicks: 12, impressions: 3000, ctr: 0.004, position: 4.2 }
      ]
    })
  ],
  trafficEstimates: [
    { id: "estimate_1", host: "example.com", source: "similarweb_import", sourceLabel: "Similarweb estimate", metrics: { monthlyVisits: 12345, bounceRate: 0.5 } }
  ],
  gscReadinessSnapshots: [
    {
      id: "gsc_ready_1",
      host: "example.com",
      status: "needs_setup",
      mode: "service_account_readiness",
      property: "sc-domain:example.com",
      serviceAccount: {
        status: "valid_service_account_key",
        configured: true,
        clientEmail: "gsc-sync@example-project.iam.gserviceaccount.com",
        projectId: "example-project",
        recommendedDb: "/Users/mac/.openclaw/workspace/output/seo-sites/example-com/gsc.sqlite",
        listSitesCommand: "node scripts/sync-gsc-service-account.mjs --key /tmp/input-key.json --list-sites --timeout-ms 60000",
        syncCommand: "node scripts/sync-gsc-service-account.mjs --key /tmp/input-key.json --property sc-domain:example.com --db /Users/mac/.openclaw/workspace/output/seo-sites/example-com/gsc.sqlite --start YYYY-MM-DD --end YYYY-MM-DD --timeout-ms 60000"
      },
      sqliteContract: { requiredDimensions: ["query", "page"] },
      checks: [
        { id: "service_account_key", label: "Service account key file is usable for backend sync", ok: true, evidence: "Service account JSON is valid for backend sync." },
        { id: "verified_search_rows", label: "Search Analytics rows available", ok: false, evidence: "No active Search Analytics rows." }
      ],
      lastLiveProofRun: {
        ok: false,
        mode: "gsc_service_account_live_proof_run",
        runId: "gsc_live_proof_report_1",
        createdAt: "2026-06-18T00:00:00.000Z",
        host: "example.com",
        property: "sc-domain:example.com",
        status: "google_api_unreachable",
        blockedAt: "google_api_network",
        proofLevel: "diagnostic",
        didSync: false,
        rowCount: 0,
        serviceAccount: {
          status: "valid_service_account_key",
          configured: true,
          clientEmail: "gsc-sync@example-project.iam.gserviceaccount.com",
          projectId: "example-project",
          keySource: "local_workbench_key_path_config"
        },
        steps: [
          {
            id: "google_api_network",
            label: "Google API network",
            ok: false,
            status: "network_unreachable",
            evidence: "oauth2.googleapis.com token exchange failed",
            nextAction: "Fix VPN/proxy/DNS/firewall access to Google API endpoints, then rerun the proof flow."
          },
          {
            id: "service_account_key",
            label: "Service account key parse",
            ok: true,
            status: "valid_service_account_key",
            evidence: "Service account JSON is valid for backend sync.",
            nextAction: "Continue to read-only list-sites permission proof."
          }
        ],
        summary: "Google API network is not reachable.",
        nextActions: ["Fix Google API network access before validating GSC permissions."],
        boundary: {
          noPrivateKeyReturned: true,
          noPrivateKeyPathReturned: true,
          noTrafficFabricated: true,
          syncRequiresExplicitConfirmation: true
        },
        integrity: [
          "This live proof run chains Google API network, local service-account key parsing, list-sites, and Search Analytics dry-run evidence.",
          "Real clicks appear in the extension only after verified Search Analytics rows exist in local SQLite."
        ]
      },
      nextActions: ["Run list-sites after Google OAuth network access works.", "Write Search Analytics rows into local SQLite."],
      boundary: { noPrivateKeyReturned: true, noAccessTokenReturned: true, noTrafficFabricated: true }
    }
  ],
  semrushImports: [
    {
      id: "keyword_overview_1",
      kind: "keyword_overview",
      host: "example.com",
      rows: [
        { sourceType: "keyword_overview", keyword: "ai roleplay chat", volume: 36520, kd: 57, intent: "commercial", cpc: 1.2, trend: "2026-01:29000;2026-02:36520", serpFeatures: ["People also ask", "Sitelinks"], modifiers: ["roleplay", "chat"], landingPageSuggestion: "/landing/ai-roleplay-chat" },
        { sourceType: "keyword_overview", keyword: "what is ai roleplay", volume: 880, kd: 32, intent: "informational", cpc: 0.4, trend: "2026-01:700;2026-02:880", serpFeatures: ["People also ask"], modifiers: ["roleplay"], landingPageSuggestion: "/blog/what-is-ai-roleplay" }
      ]
    },
    {
      id: "keyword_magic_1",
      kind: "keyword_magic",
      host: "example.com",
      rows: [
        { sourceType: "keyword_magic", keyword: "best ai roleplay app", volume: 1200, kd: 45, intent: "commercial", cpc: 1.1, group: "ai roleplay", modifiers: ["best", "roleplay", "app"], landingPageSuggestion: "/landing/best-ai-roleplay-app" },
        { sourceType: "keyword_magic", keyword: "slow burn ai roleplay", volume: 1900, kd: 41, intent: "informational", cpc: 0.88, group: "trope roleplay", modifiers: ["slow", "burn", "roleplay"], landingPageSuggestion: "/blog/slow-burn-ai-roleplay" }
      ]
    },
    {
      id: "backlink_audit_1",
      kind: "backlink_audit",
      host: "example.com",
      rows: [
        { sourceType: "backlink_audit", sourceUrl: "https://spam.example/bad", targetUrl: "https://example.com/page", sourceHost: "spam.example", rawToxicScore: 82, toxicScore: 82, vendorAction: "disavow", recommendedAction: "disavow", heuristicReviewBand: "elevated_review", derivationSource: "vendor_export", evidenceClass: "vendor_claim", reviewStatus: "manual_review", automationPermission: "propose", priorityCeiling: "P2", anchor: "cheap ai" }
      ]
    },
    {
      id: "backlink_analytics_1",
      kind: "backlink_analytics",
      host: "example.com",
      rows: [
        { sourceType: "backlink_analytics", sourceUrl: "https://blog.example/best-tools", targetUrl: "https://competitor.example/ai-roleplay", sourceHost: "blog.example", targetHost: "competitor.example", authority: 64, authorityMetric: { provider: "semrush", metricName: "authority_score", scale: "0-100", value: 64 }, metricProvider: "semrush", metricName: "authority_score", metricScale: "0-100", anchor: "best ai roleplay", linkState: "active", ownershipStatus: "non_owned", competitorStatus: "declared_competitor", opportunityType: "declared_competitor_link_candidate", opportunityDerivationSource: "site_competitor_configuration", reviewStatus: "manual_review" }
      ]
    },
    {
      id: "ai_visibility_1",
      kind: "ai_visibility",
      host: "example.com",
      rows: [
        { sourceType: "ai_visibility", prompt: "best ai roleplay app", platform: "chatgpt", model: "gpt-5", modelVersion: "2026-07", locale: "en", region: "US", capturedAt: "2026-07-30", sampleId: "report-sample-1", answerText: "Competitor", answerComplete: true, mentionedBrand: false, competitorsMentioned: ["Competitor"], citationUrls: [] },
        { sourceType: "ai_visibility", prompt: "what is Example AI", platform: "perplexity", model: "sonar", modelVersion: "2026-07", locale: "en", region: "US", capturedAt: "2026-07-30", sampleId: "report-sample-2", answerText: "Example AI", answerComplete: true, mentionedBrand: true, competitorsMentioned: [], citationUrls: ["https://other.example/source"] }
      ]
    },
    {
      id: "keyword_gap_1",
      kind: "keyword_gap",
      host: "example.com",
      rows: [
        { sourceType: "keyword_gap", keyword: "slow burn ai roleplay", volume: 1900, kd: 41, intent: "informational", myPosition: "", myUrl: "", competitor: "competitor.example", competitorPosition: 7, competitorUrl: "https://competitor.example/slow-burn-roleplay", gapType: "missing" },
        { sourceType: "keyword_gap", keyword: "ai roleplay app", volume: 1200, kd: 44, intent: "commercial", myPosition: 9, myUrl: "https://example.com/ai-roleplay", competitor: "competitor.example", competitorPosition: 3, competitorUrl: "https://competitor.example/ai-roleplay", gapType: "weak" }
      ]
    }
  ],
  aiObservations: [
    { host: "example.com", platform: "chatgpt", prompt: "best ai roleplay app", mentionedBrand: "unknown", citationUrls: [] }
  ],
  schedules: [
    {
      id: "schedule_example_daily",
      host: "example.com",
      site: "example.com",
      name: "example.com daily SEO run",
      frequency: "daily",
      dayOfWeek: "",
      timeLocal: "08:17",
      timezone: "Asia/Shanghai",
      status: "active",
      modules: ["traffic", "alerts", "change_log"],
      destination: "web_workbench",
      nextRunAt: "2026-06-18T00:17:00.000Z",
      lastRunAt: "",
      lastRunStatus: ""
    },
    {
      id: "schedule_example_weekly",
      host: "example.com",
      site: "example.com",
      name: "example.com weekly SEO snapshot",
      frequency: "weekly",
      dayOfWeek: "monday",
      timeLocal: "09:41",
      timezone: "Asia/Shanghai",
      status: "active",
      modules: ["site_audit", "keyword_matrix", "impact_effort", "entity_brand", "report"],
      destination: "web_workbench",
      nextRunAt: "2026-06-22T01:41:00.000Z",
      lastRunAt: "",
      lastRunStatus: ""
    }
  ],
  agentReviews: [
    {
      ok: true,
      id: "agent_review_1",
      createdAt: "2026-06-18T00:00:00.000Z",
      host: "example.com",
      site: "example.com",
      agentCount: 9,
      recommendationCount: 2,
      summary: { highRisk: 2, mediumRisk: 3, lowConfidence: 1, inferenceCards: 1 },
      agents: [
        {
          id: "technical_seo",
          name: "Technical SEO Agent",
          risk: "high",
          confidence: 88,
          evidenceCount: 1,
          finding: "1 P0 technical blocker needs fixing.",
          recommendation: "Fix P0 crawl/index blockers first.",
          boundary: "Uses audit evidence only.",
          topEvidence: ["[P0] Missing title https://example.com/no-title"]
        }
      ],
      recommendations: [
        {
          id: "agent_rec_1",
          priority: "P1",
          sourceAgent: "SEO Strategy Reviewer",
          title: "Clear P0 blockers",
          action: "Fix Missing title and rerun crawl.",
          evidence: "[P0] Missing title",
          proofNeeded: "later crawl snapshot"
        }
      ]
    }
  ],
  positionTrackingSnapshots: [
    {
      ok: true,
      id: "position_tracking_1",
      createdAt: "2026-06-18T00:00:00.000Z",
      host: "example.com",
      site: "example.com",
      rowCount: 3,
      taskCount: 2,
      summary: { total: 3, winners: 1, losers: 1, lost: 1, new: 0 },
      rows: [
        { keyword: "ai roleplay app", status: "up", position: 4, previous: 8, difference: 4, url: "https://example.com/ai-roleplay", serpFeatures: ["Sitelinks"] },
        { keyword: "slow burn ai roleplay", status: "down", position: 18, previous: 9, difference: -9, url: "https://example.com/slow-burn", serpFeatures: ["People also ask"] },
        { keyword: "story driven ai roleplay", status: "lost", position: "", previous: 12, difference: "", url: "https://example.com/story-driven", serpFeatures: [] }
      ],
      winners: [
        { keyword: "ai roleplay app", status: "up", position: 4, previous: 8, difference: 4, url: "https://example.com/ai-roleplay", serpFeatures: ["Sitelinks"] }
      ],
      losers: [
        { keyword: "slow burn ai roleplay", status: "down", position: 18, previous: 9, difference: -9, url: "https://example.com/slow-burn", serpFeatures: ["People also ask"] }
      ],
      lost: [
        { keyword: "story driven ai roleplay", status: "lost", position: "", previous: 12, difference: "", url: "https://example.com/story-driven", serpFeatures: [] }
      ],
      integrity: ["Position Tracking uses imported ranking rows only."]
    }
  ],
  onPageIdeasSnapshots: [
    {
      ok: true,
      id: "on_page_ideas_1",
      createdAt: "2026-06-18T00:00:00.000Z",
      host: "example.com",
      site: "example.com",
      rowCount: 3,
      pageCount: 2,
      taskCount: 3,
      summary: { ideas: 3, pages: 2, tasks: 3, priorityCounts: { P1: 2, P2: 1 }, typeCounts: { "Content Ideas": 1, "Technical Ideas": 1, "Semantic Ideas": 1 } },
      rows: [
        { page: "https://example.com/slow-burn", ideaType: "Content Ideas", idea: "Add stronger examples", priority: "P1", difficulty: "Medium", taskTitle: "Content Ideas: Add stronger examples" },
        { page: "https://example.com/slow-burn", ideaType: "Semantic Ideas", idea: "Add related entities", priority: "P2", difficulty: "Low", taskTitle: "Semantic Ideas: Add related entities" },
        { page: "https://example.com/story-driven", ideaType: "Technical Ideas", idea: "Add FAQPage schema", priority: "P1", difficulty: "Low", taskTitle: "Technical Ideas: Add FAQPage schema" }
      ],
      pages: [
        { page: "https://example.com/slow-burn", ideaCount: 2, p1: 1, p2: 1, types: ["Content Ideas", "Semantic Ideas"], topIdeas: [{ idea: "Add stronger examples" }] },
        { page: "https://example.com/story-driven", ideaCount: 1, p1: 1, p2: 0, types: ["Technical Ideas"], topIdeas: [{ idea: "Add FAQPage schema" }] }
      ],
      integrity: ["On Page Ideas uses imported CSV rows only."]
    }
  ],
  decayFreshnessSnapshots: [
    {
      ok: true,
      id: "decay_freshness_1",
      createdAt: "2026-06-18T00:00:00.000Z",
      host: "example.com",
      site: "example.com",
      rowCount: 2,
      taskCount: 1,
      summary: { pages: 2, observedChanges: 1, statisticallyUncertain: 0, noMeasurableChange: 1, awaitingFollowup: 0, freshnessManualReview: 0, freshnessNeedsData: 0, freshnessNotApplicable: 2, manualReview: 1, needsData: 0, pass: 0, notApplicable: 1, tasks: 1, ready: true },
      rows: [
        { page: "https://example.com/old-page", status: "manual_review", outcomeStatus: "observed_change", freshnessStatus: "not_applicable", priority: "P2", previousClicks: 100, recentClicks: 40, clickChangePct: -0.6, previousImpressions: 1000, recentImpressions: 500, impressionChangePct: -0.5, pointCount: 2, reason: "Directional change observed; this is not a causal diagnosis." },
        { page: "https://example.com/stable", status: "not_applicable", outcomeStatus: "no_measurable_change", freshnessStatus: "not_applicable", priority: "P3", previousClicks: 40, recentClicks: 42, clickChangePct: 0.05, previousImpressions: 500, recentImpressions: 520, impressionChangePct: 0.04, pointCount: 2, reason: "No directional review threshold crossed." }
      ],
      integrity: ["Directional GSC comparisons are observations, not causal diagnoses; page age alone does not prove staleness."]
    }
  ],
  frameworkTemplateSnapshots: [
    {
      ok: true,
      id: "framework_templates_1",
      createdAt: "2026-06-18T00:00:00.000Z",
      host: "example.com",
      site: "example.com",
      framework: "next_app_router",
      templateCount: 1,
      templates: [
        {
          taskId: "task_missing",
          title: "Missing title",
          framework: "next_app_router",
          frameworkLabel: "Next.js App Router",
          category: "technical",
          url: "https://example.com/no-title",
          files: ["src/app/(routes)/page.tsx"],
          steps: ["Add route-level metadata."],
          code: "export const metadata = { title: \"Missing title\" };"
        }
      ],
      summary: { templates: 1, frameworkCounts: { next_app_router: 1 }, categoryCounts: { technical: 1 } },
      integrity: ["Templates are generated from local task/profile evidence."]
    }
  ]
};

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const report = buildWorkbenchReport(db, { host: "example.com", generatedAt: "2026-06-17T00:00:00.000Z" });

check("report ok", report.ok === true);
check("report summary counts tasks", report.summary.tasks === 4);
check("report includes screen reader action summary", report.markdown.includes("## Screen Reader Action Summary") && report.markdown.includes("This section is optimized for screen readers") && report.markdown.includes("Recommended next step: Verify P0/P1 scope and intended indexability before fixes") && report.summary.screenReaderNextStep === "Verify P0/P1 scope and intended indexability before fixes");
check("report screen reader summary preserves GSC truth boundary", report.markdown.includes("GSC Search Analytics: hash-bound user-imported GSC export; provider identity and completeness are not verified") && report.markdown.includes("Third-party monthly visits are estimates and are not treated as real GSC clicks."));
check("report and screen reader summary label imported GSC evidence tier", report.markdown.includes("evidence tier imported_export, provider verified no") && report.markdown.includes("Evidence tier: imported_export; provider verified: no") && report.summary.trafficEvidenceTier === "imported_export" && report.summary.trafficProviderVerified === false);
check("report includes site audit", report.markdown.includes("## Site Audit") && report.markdown.includes("Missing title"));
const unknownAuditReport = buildWorkbenchReport({ siteAudits: [{ id: "site_audit_unknown", host: "example.com", pageCount: 1, issueCount: 1, taskCount: 0, summary: { averagePageScore: null, weakOrBlockedPages: 0, needsDataPages: 1, pageGradeCounts: { needs_data: 1 }, priorityCounts: { P2: 1 } }, pageAssessments: [{ url: "https://example.com/down", grade: "needs_data", score: null, primaryRisk: "Page fetch unavailable" }], issues: [{ priority: "P2", title: "Page crawl evidence unavailable", url: "https://example.com/down" }] }] }, { host: "example.com" });
check("report does not call all-unavailable site audit healthy", unknownAuditReport.markdown.includes("site health is unknown") && !unknownAuditReport.markdown.includes("Technical basics look healthy"));
const partialAuditReport = buildWorkbenchReport({ siteAudits: [{ id: "site_audit_partial", host: "example.com", pageCount: 1, issueCount: 0, taskCount: 0, crawlCoverage: { evidenceStatus: "partial", crawledPages: 1, discoveredUrls: 2 }, summary: { averagePageScore: 90, weakOrBlockedPages: 0, needsDataPages: 0, pageGradeCounts: { strong: 1 }, priorityCounts: {}, crawlCoverage: { evidenceStatus: "partial", crawledPages: 1, discoveredUrls: 2 } }, pageAssessments: [{ url: "https://example.com/", grade: "strong", score: 90, primaryRisk: "" }], issues: [] }] }, { host: "example.com" });
check("report does not call partial crawl healthy", partialAuditReport.markdown.includes("crawl coverage is partial") && partialAuditReport.markdown.includes("site-wide health remains unknown") && !partialAuditReport.markdown.includes("Technical basics look healthy"));
const rawOnlyCompleteReport = buildWorkbenchReport({ siteAudits: [{ id: "site_audit_raw_only", host: "example.com", pageCount: 1, issueCount: 0, taskCount: 0, crawlCoverage: { evidenceStatus: "available", crawledPages: 1, discoveredUrls: 1 }, summary: { averagePageScore: 90, weakOrBlockedPages: 0, needsDataPages: 0, pageGradeCounts: { strong: 1 }, priorityCounts: {}, crawlCoverage: { evidenceStatus: "available", crawledPages: 1, discoveredUrls: 1 } }, pageAssessments: [{ url: "https://example.com/", grade: "strong", score: 90, primaryRisk: "" }], issues: [] }] }, { host: "example.com" });
check("report does not call complete raw crawl healthy when rendering is unknown", rawOnlyCompleteReport.markdown.includes("JavaScript rendering is needs_data") && rawOnlyCompleteReport.markdown.includes("whole-site health remain unknown") && !rawOnlyCompleteReport.markdown.includes("Technical basics look healthy"));
check("report includes url inspection", report.markdown.includes("## URL Inspection") && report.markdown.includes("Accepted exclusions: 1"));
check("report includes url inventory", report.markdown.includes("## URL Inventory / Sitemap Coverage") && report.markdown.includes("Indexable missing sitemap: 1") && report.summary.urlInventoryTasks === 2);
check("report includes sitemap diagnostics", report.markdown.includes("## Sitemap Diagnostics") && report.markdown.includes("4xx URLs: 1") && report.summary.sitemapDiagnosticsTasks === 2);
check("report includes keyword matrix", report.markdown.includes("## Keyword Matrix") && report.markdown.includes("ai roleplay app"));
check("report includes keyword structure map", report.markdown.includes("## Keyword Structure Map") && report.markdown.includes("Unmapped page-owner candidates") && report.markdown.includes("never page-creation authorization"));
check("report includes keyword intelligence", report.markdown.includes("## Keyword Intelligence") && report.markdown.includes("Keyword Opportunities") && report.summary.keywordIntelligenceQuestions >= 1);
check("report includes SERP evidence", report.markdown.includes("## SERP Evidence") && report.markdown.includes("AI Overview: 1") && report.summary.serpEvidenceRows === 1);
check("report includes conversion insights", report.markdown.includes("## Conversion Insights") && report.markdown.includes("High-traffic no-conversion pages: 1") && report.summary.conversionRows === 1);
const unknownConversionReport = buildWorkbenchReport({ conversionSnapshots: [{ id: "conversion_unknown", host: "example.com", rowCount: 1, taskCount: 0, rows: [{ landingPage: "https://example.com/unknown-conversion", sessions: 100, conversions: "", conversionRate: "", revenue: "", engagementRate: "" }] }] }, { host: "example.com" });
check("conversion report preserves unknown instead of zero", unknownConversionReport.markdown.includes("Conversions: —") && unknownConversionReport.markdown.includes("Conversion rate: —") && unknownConversionReport.markdown.includes("known=0 / unknown=1") && unknownConversionReport.markdown.includes("No proven conversion gap") && !unknownConversionReport.markdown.includes("High-traffic no-conversion pages: 1"));
check("report includes log analysis", report.markdown.includes("## Log Analysis") && report.markdown.includes("Googlebot errors: 1") && report.summary.logRows === 2);
check("report includes internal link graph", report.markdown.includes("## Internal Link Graph") && report.markdown.includes("Orphan pages: 1") && report.summary.internalLinkTasks === 1);
check("report includes pagespeed", report.markdown.includes("## PageSpeed / Core Web Vitals") && report.markdown.includes("Poor field CWV: 1") && report.markdown.includes("Poor lab rows:") && report.summary.pageSpeedTasks === 2);
check("report includes GSC readiness section", report.markdown.includes("## GSC Readiness") && report.markdown.includes("Service account status: valid_service_account_key") && report.markdown.includes("Search Analytics rows: —"));
check("report summary keeps unknown GSC rows null", report.summary.gscReadinessSearchRows === null && report.markdown.includes("rows=unavailable"));
check("report includes GSC live proof run", report.markdown.includes("### One-Click Live Proof Run") && report.markdown.includes("Run ID: gsc_live_proof_report_1") && report.markdown.includes("Blocked at: google_api_network") && report.summary.gscLiveProofStatus === "google_api_unreachable" && report.summary.gscLiveProofDidSync === false);
check("report keeps failed legacy live-proof zero unknown", report.summary.gscLiveProofRows === null && report.markdown.includes("Rows from proof run: —"));
check("report GSC live proof does not overclaim clicks", report.markdown.includes("Did sync SQLite: no") && report.markdown.includes("Real clicks appear in the extension only after verified Search Analytics rows exist in local SQLite."));
check("report redacts service account key path", report.markdown.includes("--key /secure/path/service-account.json") && !report.markdown.includes("/tmp/input-key.json"));
check("report GSC readiness does not overclaim clicks", report.markdown.includes("Readiness is a diagnostic/runbook snapshot, not proof that GSC clicks are available") && report.markdown.includes("Real clicks appear only after Search Analytics rows"));
const explicitZeroGscReport = buildWorkbenchReport({
  gscReadinessSnapshots: [{
    id: "gsc_zero_rows",
    host: "zero.example",
    status: "ready_with_local_rows",
    searchRows: 0,
    lastLiveProofRun: { ok: true, status: "ready_to_sync", rowCount: 0, didSync: false }
  }]
}, { host: "zero.example" });
check("report preserves explicitly observed zero GSC rows", explicitZeroGscReport.summary.gscReadinessSearchRows === 0 && explicitZeroGscReport.summary.gscLiveProofRows === 0 && explicitZeroGscReport.markdown.includes("rows=0") && explicitZeroGscReport.markdown.includes("Search Analytics rows: 0") && explicitZeroGscReport.markdown.includes("Rows from proof run: 0"));
const blankGscReport = buildWorkbenchReport({
  gscReadinessSnapshots: [{ id: "gsc_blank_rows", host: "blank.example", searchRows: "   ", lastLiveProofRun: { rowCount: "" } }]
}, { host: "blank.example" });
check("report does not coerce blank GSC rows to zero", blankGscReport.summary.gscReadinessSearchRows === null && blankGscReport.summary.gscLiveProofRows === null && blankGscReport.markdown.includes("rows=unavailable") && !blankGscReport.markdown.includes("Search Analytics rows: 0"));
check("report includes business impact", report.markdown.includes("## Business Impact Forecast") && report.markdown.includes("Estimated click gain") && report.summary.businessImpactRows >= 0);
check("report business impact does not overclaim value", report.markdown.includes("Revenue/value") || report.markdown.includes("Missing value proof") || report.markdown.includes("value=unavailable"));
check("report includes outcome validation", report.markdown.includes("## Outcome Validation") && report.markdown.includes("Proof attached but outcome still awaiting") && Object.hasOwn(report.summary, "outcomeValidationObservedChange"));
check("report includes impact effort", report.markdown.includes("## Impact / Effort Matrix") && report.markdown.includes("Business proof available") && report.summary.impactEffortCards > 0);
check("report impact effort does not fake business proof", report.markdown.includes("business=available") || report.markdown.includes("business=unavailable"));
check("report includes entity brand seo", report.markdown.includes("## Entity / Brand SEO") && report.markdown.includes("sameAs/profile evidence") && report.summary.entityBrandRows > 0);
check("report includes local seo", report.markdown.includes("## Local SEO") && report.markdown.includes("does not query Google Maps") && report.summary.localSeoRows > 0);
check("report includes international seo", report.markdown.includes("## International SEO") && report.markdown.includes("Google-selected locale") && report.summary.internationalSeoRows > 0);
check("report includes proof status", report.markdown.includes("proof=missing") && report.markdown.includes("proof=provided"));
check("report includes job history", report.markdown.includes("## Job History") && report.markdown.includes("site_crawl") && report.summary.failedJobs === 1);
check("report includes change log", report.markdown.includes("## Change Log Timeline") && report.markdown.includes("Events:") && report.summary.changeLogEvents > 0);
check("report includes schedules", report.markdown.includes("## Schedule Automation") && report.markdown.includes("web_workbench") && report.summary.scheduleActive === 2);
check("report includes agent review", report.markdown.includes("## Agent Review") && report.markdown.includes("Technical SEO Agent") && report.summary.agentReviewAgents === 9);
check("report includes seo workflow tree", report.markdown.includes("## SEO Workflow Tree") && report.markdown.includes("### Decisions") && report.markdown.includes("可见性 (Visibility Tree)") && report.markdown.includes("### Next Round Actions") && report.markdown.includes("Best Practice Sources") && report.summary.seoWorkflowTrees === 3);
check("report includes index worthiness warning", report.markdown.includes("Index worthiness and scale gate") && report.markdown.includes("lean sitemap") && report.markdown.includes("sitemap-only"));
check("report agent review labels inference", report.markdown.includes("Inference cards: 1") && report.summary.agentReviewInferenceCards === 1);
check("report includes position tracking", report.markdown.includes("## Position Tracking") && report.markdown.includes("story driven ai roleplay") && report.summary.positionTrackingLost === 1);
check("report includes on page ideas", report.markdown.includes("## On Page Ideas") && report.markdown.includes("https://example.com/slow-burn") && report.summary.onPageIdeasPages === 2);
check("report includes decay freshness", report.markdown.includes("## Decay / Freshness") && report.markdown.includes("https://example.com/old-page") && report.summary.decayFreshnessObservedChanges === 1);
check("report includes framework templates", report.markdown.includes("## Framework Fix Templates") && report.markdown.includes("Next.js App Router") && report.summary.frameworkTemplates === 1);
check("report includes content quality", report.markdown.includes("## Content Quality") && report.markdown.includes("https://example.com/thin") && report.summary.qualityHighRisk === 1);
check("report includes provenance-bound traffic", report.markdown.includes("Provenance-Bound Search Data") && report.markdown.includes("10 clicks"));
check("report includes traffic opportunities", report.markdown.includes("Traffic Opportunities") && report.markdown.includes("best ai roleplay app") && report.summary.trafficInsights > 0);
check("report labels estimate", report.markdown.includes("Third-Party Estimate") && report.markdown.includes("This is an estimate, not verified GSC clicks."));
check("report includes backlink authority", report.markdown.includes("## Backlink Authority") && report.markdown.includes("spam.example") && report.summary.backlinkRisks === 1);
check("report includes declared competitor candidates", report.markdown.includes("Outreach Opportunities") && report.markdown.includes("semrush/authority_score") && report.markdown.includes("blog.example") && report.summary.backlinkOpportunities === 1);
check("report includes backlink intelligence", report.markdown.includes("## Backlink Intelligence") && report.markdown.includes("manual proof") && report.summary.backlinkIntelligenceRiskLinks === 1);
const unknownBacklinkReport = buildWorkbenchReport({
  backlinkIntelligenceSnapshots: [{
    ok: true,
    id: "backlink_unknown",
    host: "unknown.example",
    rowCount: null,
    taskCount: null,
    evidenceCoverage: { status: "partial_or_unknown" },
    summary: { referringDomains: null, riskLinks: undefined, outreachOpportunities: "", riskAssessmentStatus: "needs_data" }
  }]
}, { host: "unknown.example", generatedAt: "2026-06-17T00:00:00.000Z" });
check("backlink executive summary preserves unknown metrics", unknownBacklinkReport.markdown.includes("Backlink Intelligence: unavailable rows / ref domains=unavailable / risk=unavailable / outreach=unavailable") && !unknownBacklinkReport.markdown.includes("Backlink Intelligence: 0 rows / ref domains=0 / risk=0 / outreach=0"));
check("backlink report summary preserves unknown metrics as null", ["backlinkIntelligenceRows", "backlinkIntelligenceRefDomains", "backlinkIntelligenceRiskLinks", "backlinkIntelligenceOpportunities", "backlinkIntelligenceTasks"].every((key) => unknownBacklinkReport.summary[key] === null));
const zeroBacklinkReport = buildWorkbenchReport({
  backlinkIntelligenceSnapshots: [{
    ok: true,
    id: "backlink_zero",
    host: "zero.example",
    rowCount: 0,
    taskCount: 0,
    evidenceCoverage: { status: "full" },
    summary: { referringDomains: 0, riskLinks: 0, outreachOpportunities: 0, riskAssessmentStatus: "available" }
  }]
}, { host: "zero.example", generatedAt: "2026-06-17T00:00:00.000Z" });
check("backlink executive summary preserves explicit zeros", zeroBacklinkReport.markdown.includes("Backlink Intelligence: 0 rows / ref domains=0 / risk=0 / outreach=0") && ["backlinkIntelligenceRows", "backlinkIntelligenceRefDomains", "backlinkIntelligenceRiskLinks", "backlinkIntelligenceOpportunities", "backlinkIntelligenceTasks"].every((key) => zeroBacklinkReport.summary[key] === 0));
check("report includes ai visibility intelligence", report.markdown.includes("## AI Visibility Intelligence") && report.markdown.includes("imported prompt-observation evidence only") && report.summary.aiVisibilityIntelligenceMentionGaps >= 1);
check("report preserves AI unknown and causal boundary", report.markdown.includes("mentioned=unknown") && report.markdown.includes("remains a non-causal experiment hypothesis"));
check("report includes competitor strategy", report.markdown.includes("## Competitor Strategy") && report.markdown.includes("slow burn ai roleplay") && report.summary.competitorMissing === 1);
check("report includes competitor weak rows", report.markdown.includes("Weak Landing Pages") && report.summary.competitorWeak === 1);
check("report includes verification center", report.markdown.includes("## Verification Center") && report.markdown.includes("Done missing proof") && report.markdown.includes("proof=weak_note/weak_note") && report.summary.verificationMissingProof === 2);
check("report labels external boundary proof", report.markdown.includes("proof=provided/external_boundary") && report.markdown.includes("external dependency is not solved"));
check("report includes PRD coverage", report.markdown.includes("## PRD Coverage") && report.markdown.includes("PRD Action Items") && report.markdown.includes("External Boundaries") && report.summary.prdCoverageActions > 0);
check("report PRD coverage does not overclaim SEO proof", report.markdown.includes("PRD coverage action items are implementation or evidence next steps") && report.markdown.includes("not traffic, ranking, indexing, revenue"));
check("report includes ai visibility", report.markdown.includes("## AI Visibility") && report.markdown.includes("best ai roleplay app"));
check("report includes imported ai prompt gaps", report.markdown.includes("Prompt Gaps From CSV") && report.summary.aiPromptGaps >= 2 && report.markdown.includes("citation_gap"));
check("report includes evidence ids", report.markdown.includes("site_audit_1") && report.markdown.includes("matrix_1") && report.markdown.includes("traffic_1"));

const noTraffic = buildWorkbenchReport({ ...db, trafficSnapshots: [] }, { host: "example.com" });
check("report does not fake missing traffic", noTraffic.markdown.includes("no provenance-bound GSC traffic snapshot") && noTraffic.markdown.includes("Unavailable. No provider-verified collection or hash-bound user GSC export"));
check("report keeps missing GSC evidence tier unavailable", noTraffic.summary.trafficEvidenceTier === "unavailable" && noTraffic.summary.trafficProviderVerified === null);
const { provenance: _ignoredProvenance, ...manualTrafficRow } = db.trafficSnapshots[0];
const manualTrafficReport = buildWorkbenchReport({ ...db, trafficSnapshots: [{ ...manualTrafficRow, source: "manual", sourceLabel: "Manual traffic", verified: false }] }, { host: "example.com" });
check("report does not treat manual traffic as verified", manualTrafficReport.markdown.includes("no provenance-bound GSC traffic snapshot") && manualTrafficReport.markdown.includes("No provenance-bound GSC traffic opportunities found"));

const taskReport = buildTaskReport(db, { host: "example.com", generatedAt: "2026-06-17T00:00:00.000Z" });
check("task report ok", taskReport.ok === true);
check("task report counts missing proof", taskReport.summary.missingProof === 2);
check("task report has open work", taskReport.markdown.includes("## Open Work") && taskReport.markdown.includes("[P0][todo] Missing title"));
check("task report exports proof kind", taskReport.markdown.includes("proof=provided/external_boundary") && taskReport.csv.includes("proofStatus,proofKind,proofNote") && taskReport.csv.includes("provided,external_boundary"));
check("task report labels weak note proof", taskReport.markdown.includes("proof=weak_note/weak_note") && taskReport.csv.includes("weak_note,weak_note"));
check("task report has verified work", taskReport.markdown.includes("## Verified Work") && taskReport.markdown.includes("[P1][verified] Rewrite title"));
check("task report csv has headers", taskReport.csv.startsWith("id,source,priority,status,category,title,url,keyword,owner,dueDate,proofStatus"));
check("task report csv keeps empty owner", taskReport.csv.includes(",missing,"));

const briefReport = buildContentBriefReport(db, { host: "example.com", generatedAt: "2026-06-17T00:00:00.000Z" });
check("brief report ok", briefReport.ok === true);
check("brief report includes title", briefReport.markdown.includes("# SEO Copilot Content Brief Report") && briefReport.markdown.includes("AI Roleplay App"));
check("brief report includes outline", briefReport.markdown.includes("## ai roleplay app") && briefReport.markdown.includes("### Outline"));
check("brief report includes faq", briefReport.markdown.includes("What is an AI roleplay app?"));
check("brief report includes competitor evidence", briefReport.markdown.includes("competitor.example"));
check("brief report includes SERP evidence", briefReport.markdown.includes("### SERP Evidence") && briefReport.markdown.includes("People also ask") && briefReport.summary.withSerpEvidence === 1);
check("brief report summary counts evidence", briefReport.summary.withCompetitorEvidence === 1);

const exportsReport = buildWorkbenchReportExports(db, { host: "example.com", generatedAt: "2026-06-17T00:00:00.000Z" });
check("exports report ok", exportsReport.ok === true);
check("exports include sensitivity manifest", exportsReport.sensitivity && exportsReport.sensitivity.warning.includes("real SEO operations data") && exportsReport.sensitivity.intentionallyExcluded.includes("Google OAuth refresh token"));
check("exports include markdown file", exportsReport.files.markdown.filename.endsWith(".md") && exportsReport.files.markdown.content.includes("Export Sensitivity Notice") && exportsReport.files.markdown.content.includes("SEO Copilot Workbench Report"));
check("exports include excel xml file", exportsReport.files.excel.filename.endsWith(".xls") && exportsReport.files.excel.content.includes("<?mso-application progid=\"Excel.Sheet\"?>"));
check("exports excel has sensitivity sheet", exportsReport.files.excel.content.includes('ss:Name="Sensitivity"') && exportsReport.files.excel.content.includes("Review and redact before sharing outside the team"));
check("exports excel has screen reader summary sheet", exportsReport.files.excel.content.includes('ss:Name="Screen Reader Summary"') && exportsReport.files.excel.content.includes("primaryRisk") && exportsReport.files.excel.content.includes("Recommended next step"));
check("exports screen reader summary includes GSC evidence tier", exportsReport.files.excel.content.includes("gscEvidenceTier") && exportsReport.files.excel.content.includes("imported_export") && exportsReport.files.excel.content.includes("gscProviderVerified"));
check("exports screen reader summary proof count matches normalized tasks", exportsReport.files.excel.content.includes("tasksMissingProof") && exportsReport.files.excel.content.includes("<Data ss:Type=\"Number\">3</Data>"));
check("exports excel has GSC readiness sheet", exportsReport.files.excel.content.includes('ss:Name="GSC Readiness"') && exportsReport.files.excel.content.includes("valid_service_account_key") && exportsReport.files.excel.content.includes("/secure/path/service-account.json") && !exportsReport.files.excel.content.includes("/tmp/input-key.json"));
check("exports excel has GSC live proof rows", exportsReport.files.excel.content.includes("gsc_live_proof_report_1") && exportsReport.files.excel.content.includes("google_api_network") && exportsReport.files.excel.content.includes("Dry-run evidence is not SQLite sync evidence."));
check("exports excel has task sheet", exportsReport.files.excel.content.includes('ss:Name="Tasks"') && exportsReport.files.excel.content.includes("Missing title"));
check("exports excel has jobs sheet", exportsReport.files.excel.content.includes('ss:Name="Jobs"') && exportsReport.files.excel.content.includes("job_fail"));
check("exports excel has change log sheet", exportsReport.files.excel.content.includes('ss:Name="Change Log"') && exportsReport.files.excel.content.includes("occurredAt"));
check("exports excel has schedules sheet", exportsReport.files.excel.content.includes('ss:Name="Schedules"') && exportsReport.files.excel.content.includes("schedule_example_daily"));
check("exports excel has agent review sheet", exportsReport.files.excel.content.includes('ss:Name="Agent Review"') && exportsReport.files.excel.content.includes("technical_seo"));
check("exports excel has seo workflow tree sheet", exportsReport.files.excel.content.includes('ss:Name="SEO Workflow Tree"') && exportsReport.files.excel.content.includes("google_search_essentials"));
check("exports excel has position tracking sheet", exportsReport.files.excel.content.includes('ss:Name="Position Tracking"') && exportsReport.files.excel.content.includes("slow burn ai roleplay"));
check("exports excel has on page ideas sheet", exportsReport.files.excel.content.includes('ss:Name="On Page Ideas"') && exportsReport.files.excel.content.includes("Add stronger examples"));
check("exports excel has decay freshness sheet", exportsReport.files.excel.content.includes('ss:Name="Decay Freshness"') && exportsReport.files.excel.content.includes("old-page"));
check("exports excel has framework templates sheet", exportsReport.files.excel.content.includes('ss:Name="Framework Templates"') && exportsReport.files.excel.content.includes("Next.js App Router"));
check("exports excel has keyword structures sheet", exportsReport.files.excel.content.includes('ss:Name="Keyword Structures"'));
check("exports excel has keyword intelligence sheet", exportsReport.files.excel.content.includes('ss:Name="Keyword Intelligence"') && exportsReport.files.excel.content.includes("best ai roleplay app"));
check("exports excel has url inventory sheet", exportsReport.files.excel.content.includes('ss:Name="URL Inventory"') && exportsReport.files.excel.content.includes("indexable_missing_sitemap"));
check("exports excel has sitemap diagnostics sheet", exportsReport.files.excel.content.includes('ss:Name="Sitemap Diagnostics"') && exportsReport.files.excel.content.includes("sitemap_4xx"));
check("export summary preserves sitemap coverage, observed counts and server errors", ["sitemapDiagnosticsCoverage", "sitemapDiagnosticsObservedUrls", "sitemapDiagnostics5xx"].every(field => exportsReport.files.excel.content.includes(field)));
check("exports excel has quality sheet", exportsReport.files.excel.content.includes('ss:Name="Quality"') && exportsReport.files.excel.content.includes("https://example.com/thin"));
check("exports excel has SERP sheet", exportsReport.files.excel.content.includes('ss:Name="SERP Evidence"') && exportsReport.files.excel.content.includes("Featured snippet"));
check("exports excel has conversion sheet", exportsReport.files.excel.content.includes('ss:Name="Conversions"') && exportsReport.files.excel.content.includes("high_traffic_no_conversion"));
check("exports excel has log analysis sheet", exportsReport.files.excel.content.includes('ss:Name="Log Analysis"') && exportsReport.files.excel.content.includes("googlebot_404"));
check("exports excel has internal links sheet", exportsReport.files.excel.content.includes('ss:Name="Internal Links"') && exportsReport.files.excel.content.includes("ai roleplay app"));
check("exports excel has pagespeed sheet", exportsReport.files.excel.content.includes('ss:Name="PageSpeed"') && exportsReport.files.excel.content.includes("5200"));
check("exports excel has business impact sheet", exportsReport.files.excel.content.includes('ss:Name="Business Impact"') && exportsReport.files.excel.content.includes("estimatedClickGain"));
check("exports excel has outcome validation sheet", exportsReport.files.excel.content.includes('ss:Name="Outcome Validation"') && exportsReport.files.excel.content.includes("outcomeStatus") && exportsReport.files.excel.content.includes("observed_change") && exportsReport.files.excel.content.includes("causalLanguageAllowed"));
check("exports excel has impact effort sheet", exportsReport.files.excel.content.includes('ss:Name="Impact Effort"') && exportsReport.files.excel.content.includes("impactScore"));
check("exports excel has entity brand sheet", exportsReport.files.excel.content.includes('ss:Name="Entity Brand"') && exportsReport.files.excel.content.includes("same_as_profiles"));
check("exports excel has local seo sheet", exportsReport.files.excel.content.includes('ss:Name="Local SEO"') && exportsReport.files.excel.content.includes("local_profile"));
check("exports excel has international seo sheet", exportsReport.files.excel.content.includes('ss:Name="International SEO"') && exportsReport.files.excel.content.includes("hreflang_exists"));
check("exports excel has backlink sheet", exportsReport.files.excel.content.includes('ss:Name="Backlinks"') && exportsReport.files.excel.content.includes("spam.example"));
check("exports excel has backlink intelligence sheet", exportsReport.files.excel.content.includes('ss:Name="Backlink Intelligence"') && exportsReport.files.excel.content.includes("manual_review") && exportsReport.files.excel.content.includes("vendorAction"));
check("exports excel has ai visibility intelligence sheet", exportsReport.files.excel.content.includes('ss:Name="AI Visibility Intelligence"') && exportsReport.files.excel.content.includes("verify_citation_context"));
check("exports excel preserves AI provenance and permission boundary", exportsReport.files.excel.content.includes("modelVersion") && exportsReport.files.excel.content.includes("sampleId") && exportsReport.files.excel.content.includes("automationPermission") && exportsReport.files.excel.content.includes("successBoundary"));
check("exports excel separates AI evidence class from source type", exportsReport.files.excel.content.includes("evidenceSourceType") && exportsReport.files.excel.content.includes("evidenceStatus") && exportsReport.files.excel.content.includes("imported_dataset") && !exportsReport.files.excel.content.includes(">direct_observation<"));
check("exports excel has competitors sheet", exportsReport.files.excel.content.includes('ss:Name="Competitors"') && exportsReport.files.excel.content.includes("slow burn ai roleplay"));
check("exports excel has verification sheet", exportsReport.files.excel.content.includes('ss:Name="Verification"') && exportsReport.files.excel.content.includes("task_missing"));
check("exports excel has PRD coverage sheet", exportsReport.files.excel.content.includes('ss:Name="PRD Coverage"') && exportsReport.files.excel.content.includes("external_limit") && exportsReport.files.excel.content.includes("verifier_files_present_run_missing") && exportsReport.files.excel.content.includes("Use Verifier Run Center"));
check("exports excel has ai sheet", exportsReport.files.excel.content.includes('ss:Name="AI Visibility"') && exportsReport.files.excel.content.includes("best ai roleplay app"));
check("exports include print html", exportsReport.files.html.filename.endsWith(".html") && exportsReport.files.html.content.includes("<!doctype html>") && exportsReport.files.html.content.includes("@media print"));
const pdfBuffer = Buffer.from(exportsReport.files.pdf.contentBase64, "base64");
check("exports include binary pdf", exportsReport.files.pdf.filename.endsWith(".pdf") && exportsReport.files.pdf.mimeType === "application/pdf" && exportsReport.files.pdf.encoding === "base64" && pdfBuffer.subarray(0, 4).toString("ascii") === "%PDF" && pdfBuffer.toString("ascii").includes("%%EOF"));
check("exports summary lists sheets", exportsReport.summary.sheets.some((sheet) => sheet.name === "Keyword Matrix") && exportsReport.summary.sheets.some((sheet) => sheet.name === "Keyword Structures"));


const sitemapHost = "snapshot.example";
const sitemapUrl = "https://snapshot.example/observed";
const sitemapReport = (fetched, page) => {
  const store = page ? { siteAudits: [{ host: sitemapHost, pages: [{ url: sitemapUrl, inSitemap: true, ...page }] }] } : {};
  if (fetched) store.sitemapDiagnostics = [buildSitemapDiagnosticsSnapshot({ host: sitemapHost, fetched }, store)];
  return buildWorkbenchReport(store, { host: sitemapHost });
};
for (const [state, fetched] of [
  ["not_run", null],
  ["unavailable", { sources: [], errors: [{ status: 503 }] }],
  ["partial", { sources: [{ type: "sitemap_index", childSitemaps: [sitemapUrl] }], truncated: true }]
]) {
  const sample = sitemapReport(fetched);
  check("unavailable sitemap is never a measured zero " + state, sample.summary.sitemapDiagnosticsCoverage === state && sample.summary.sitemapDiagnosticsRows === null && sample.summary.sitemapDiagnostics4xx === null && !sample.markdown.includes("0 sitemap URLs / 0 tasks"));
  if (fetched) check("zero observed rows retain capture status " + state, sample.markdown.includes("Sitemap coverage: " + state) && !sample.markdown.includes("No Sitemap Diagnostics snapshot") && (state !== "unavailable" || sample.markdown.includes("HTTP 503")));
}
const partialSitemap = sitemapReport({ sources: [{ urls: [sitemapUrl] }], truncated: true });
check("partial sitemap counts are labeled as samples", partialSitemap.summary.sitemapDiagnosticsRows === null && partialSitemap.summary.sitemapDiagnosticsObservedUrls === 1 && partialSitemap.markdown.includes("Observed URLs: 1. Full count: —"));
const emptySitemap = sitemapReport({ sources: [{ urls: [] }] });
check("a complete empty sitemap remains measured zero", emptySitemap.summary.sitemapDiagnosticsRows === 0 && emptySitemap.summary.sitemapDiagnostics4xx === 0 && emptySitemap.markdown.includes("Sitemap coverage: available"));
for (const [page, category, inventoryCategory] of [
  [{ statusCode: 503 }, "sitemap_5xx", "response_review"],
  [{ statusCode: 200, robots: "noindex" }, "sitemap_noindex", "sitemap_non_indexable"]
]) {
  const sample = sitemapReport({ sources: [{ urls: [sitemapUrl] }] }, page);
  check("P2 reviews reach inventory and sitemap report " + category, sample.markdown.includes("[P2][" + category + "] " + sitemapUrl) && sample.markdown.includes("[P2][" + inventoryCategory + "] " + sitemapUrl));
  if (page.statusCode === 503) check("server errors reach summary and screen reader", sample.summary.sitemapDiagnostics5xx === 1 && sample.markdown.includes("5xx URLs: 1") && sample.markdown.includes("Review sitemap exceptions"));
}

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}
