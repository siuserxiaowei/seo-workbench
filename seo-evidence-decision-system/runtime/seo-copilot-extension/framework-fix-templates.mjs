const FRAMEWORKS = [
  "next_app_router",
  "next_pages_router",
  "nuxt",
  "wordpress",
  "shopify",
  "static_html",
  "generic"
];

function buildFrameworkFixTemplate(input = {}, context = {}) {
  const task = input.task || input;
  const site = input.site || context.site || {};
  const framework = normalizeFramework(input.framework || site.framework || context.framework || "generic");
  const category = normalizeCategory(task.category || task.source || task.title || "");
  const url = task.url || input.url || site.startUrl || site.origin || "";
  const title = task.title || task.keyword || "SEO task";
  if (isInvestigationTask(task)) return buildInvestigationPlan({ task, framework, url, title, input });
  const template = templateFor(framework, category, { task, site, url, title });
  return {
    ok: true,
    id: `framework_template_${hashText(`${framework}:${category}:${url}:${title}`)}`,
    createdAt: input.generatedAt || new Date().toISOString(),
    framework,
    frameworkLabel: frameworkLabel(framework),
    category,
    taskId: task.id || "",
    title,
    url,
    files: template.files,
    steps: template.steps,
    code: template.code,
    verification: template.verification,
    integrity: [
      "Framework fix templates are implementation guidance only; they do not modify the live site.",
      "Use the site's actual framework, routing, and i18n conventions before applying snippets.",
      "Verified still requires later page audit, crawl, GSC, ranking, or content proof."
    ]
  };
}

function buildFrameworkTemplateSnapshot(db = {}, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = findSite(db.sites || [], host);
  const tasks = filterTasks(db.tasks || [], host).slice(0, input.limit || 50);
  const templates = tasks
    .filter((task) => !isInvestigationTask(task))
    .map((task) => buildFrameworkFixTemplate({ task, site, framework: input.framework || site.framework || "" }));
  const investigationPlans = tasks
    .filter(isInvestigationTask)
    .map((task) => buildFrameworkFixTemplate({ task, site, framework: input.framework || site.framework || "" }));
  return {
    ok: true,
    id: input.id || `framework_templates_${Date.now()}`,
    createdAt: input.generatedAt || new Date().toISOString(),
    site: input.site || host || "",
    host,
    framework: normalizeFramework(input.framework || site.framework || "generic"),
    templateCount: templates.length,
    templates,
    investigationPlanCount: investigationPlans.length,
    investigationPlans,
    summary: {
      templates: templates.length,
      frameworkCounts: countBy(templates, "framework"),
      categoryCounts: countBy(templates, "category")
    },
    integrity: [
      "Templates are generated from local task/profile evidence.",
      "They do not claim a code change has been applied.",
      "They are not proof of SEO improvement until verified with later evidence."
    ]
  };
}

function buildFrameworkPatchPlan(db = {}, input = {}) {
  const host = normalizeHost(input.host || input.site || "");
  const site = findSite(db.sites || [], host);
  const framework = normalizeFramework(input.framework || site.framework || "generic");
  const tasks = filterTasks(db.tasks || [], host).filter((task) => !isInvestigationTask(task)).slice(0, input.limit || 30);
  const templates = tasks.map((task) => buildFrameworkFixTemplate({ task, site, framework }));
  const files = Array.from(new Set(templates.flatMap((item) => item.files || [])));
  const generatedAt = input.generatedAt || new Date().toISOString();
  const id = input.id || `framework_patch_plan_${hashText(`${host}:${framework}:${templates.map((item) => item.taskId).join(",")}:${generatedAt}`)}`;
  const repoPath = input.repositoryPath || site.repositoryPath || site.repoPath || "";
  const patchText = buildPatchPlanText({ id, host, site, framework, templates, files, generatedAt, repoPath });
  return {
    ok: true,
    id,
    createdAt: generatedAt,
    mode: "dry_run_patch_plan",
    site: input.site || host || "",
    host,
    framework,
    frameworkLabel: frameworkLabel(framework),
    repoPath,
    taskCount: tasks.length,
    fileCount: files.length,
    files,
    templates,
    patch: {
      filename: `${id}.patch-plan.md`,
      content: patchText,
      mimeType: "text/markdown"
    },
    prBody: buildPatchPlanPrBody({ id, host, framework, templates, files }),
    package: buildPatchApplicationPackage({ id, host, site, framework, templates, files, repoPath, generatedAt }),
    handoff: buildPatchHandoffPackage({ id, host, site, framework, templates, files, repoPath, generatedAt, patchText }),
    verification: [
      "Review the patch plan against the real repository routing and i18n conventions.",
      "Apply changes in a branch, not directly on production.",
      "Run app tests/build and SEO Copilot page audit after implementation.",
      "Attach PR URL, deployed URL, re-audit evidenceId, GSC/Search Analytics, or Position Tracking proof before marking tasks verified."
    ],
    integrity: [
      "This is a patch plan/dry-run, not a git patch applied to the repository.",
      "No live repository files are modified by this generator.",
      "No task is marked verified by generating this plan.",
      "Real SEO outcome still requires later crawl, GSC, ranking, or page audit proof."
    ]
  };
}

function isInvestigationTask(task = {}) {
  return task.implementationTemplateEligible === false
    || task.outcomeEligible === false
    || ["traffic_change_investigation", "freshness_evidence_review"].includes(task.category);
}

function buildInvestigationPlan({ task, framework, url, title, input }) {
  return {
    ok: true,
    id: `investigation_plan_${hashText(`${task.id || title}:${url}`)}`,
    createdAt: input.generatedAt || new Date().toISOString(),
    artifactType: "investigation_plan",
    framework,
    frameworkLabel: frameworkLabel(framework),
    category: task.category || "investigation",
    taskId: task.id || "",
    title,
    url,
    files: [],
    steps: Array.isArray(task.verificationSteps) ? task.verificationSteps : ["Collect the missing comparable evidence before proposing a site change."],
    code: "",
    verification: ["Attach the investigation evidence. Do not treat task completion as an SEO outcome."],
    automationPermission: task.automationPermission || "propose",
    outcomeEligible: false,
    integrity: [
      "This is an investigation plan, not an implementation or patch template.",
      "It cannot authorize a page edit, deployment, redirect, noindex, new page, or causal outcome claim."
    ]
  };
}

function buildPatchHandoffPackage({ id, host, site, framework, templates, files, repoPath, generatedAt, patchText }) {
  const applicationPackage = buildPatchApplicationPackage({ id, host, site, framework, templates, files, repoPath, generatedAt });
  return {
    id: `${id}_handoff`,
    mode: "patch_handoff_package",
    generatedAt,
    host: host || "",
    framework: normalizeFramework(framework),
    repositoryPath: repoPath || site.repositoryPath || site.repoPath || "",
    suggestedBranch: applicationPackage.suggestedBranch,
    files,
    taskIds: templates.map((item) => item.taskId || "").filter(Boolean),
    patchPlanFilename: `${id}.patch-plan.md`,
    patchPlanMarkdown: patchText,
    prBodyMarkdown: buildPatchPlanPrBody({ id, host, framework, templates, files }),
    applicationPackage,
    engineerChecklist: [
      "Create the suggested branch manually in the target repository.",
      "Review routing, i18n, CMS, framework, and design conventions before editing.",
      "Apply only changes supported by task evidence and patch plan instructions.",
      "Run the listed test/build commands and capture CI/local run proof.",
      "Open a PR with the generated PR body, then add PR URL/commit/deploy evidence to SEO Copilot task proof."
    ],
    confirmationPhrase: "APPLY PATCH MANUALLY IN REPO",
    boundary: {
      doesNotReadRepo: true,
      doesNotModifyRepo: true,
      doesNotCreateBranch: true,
      doesNotCommit: true,
      doesNotPush: true,
      doesNotCreatePullRequest: true,
      doesNotVerifyTasks: true,
      handoffOnly: true
    },
    integrity: [
      "This handoff package is a reviewable implementation artifact, not a repository mutation.",
      "It does not read, write, git apply, commit, push, or create a pull request.",
      "It is not SEO outcome proof; tasks still require implementation and later verification evidence."
    ]
  };
}

function buildPatchApplicationPackage({ id, host, site, framework, templates, files, repoPath, generatedAt }) {
  const branchHost = (host || "site").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "site";
  const branchName = `codex/seo-${branchHost}-${id.slice(-8)}`;
  const frameworkKey = normalizeFramework(framework);
  const testCommands = frameworkTestCommands(frameworkKey, site);
  return {
    id: `${id}_application_package`,
    mode: "manual_application_package",
    generatedAt,
    repositoryPath: repoPath || site.repositoryPath || site.repoPath || "",
    suggestedBranch: branchName,
    fileReviewChecklist: files.length ? files.map((file) => ({
      file,
      status: "needs_review",
      proof: ""
    })) : [{ file: "No files inferred yet", status: "needs_site_profile_or_tasks", proof: "" }],
    implementationChecklist: [
      "Create the suggested branch in the target repository.",
      "Review every inferred file against the actual routing, i18n, CMS, and framework conventions.",
      "Apply only the SEO changes supported by the task evidence.",
      "Run the listed tests/build checks locally or in CI.",
      "Deploy to a preview/staging URL before production when possible.",
      "Re-run SEO Copilot page audit/crawl and attach evidence before marking tasks verified."
    ],
    testCommands,
    rolloutChecklist: [
      "Preview each affected URL against its intended access, HTTP status, canonical, robots, headings, sitemap and structured data. Preserve private routes and planned exclusions.",
      "Confirm no unrelated pages changed unexpectedly.",
      "Deploy during a window where rollback is available.",
      "Record deployment URL, commit SHA, and evidenceId in the task proof form."
    ],
    rollbackChecklist: [
      "Keep the pre-change branch/commit SHA available.",
      "If a verified regression conflicts with approved access, status, canonical or layout, use the authorized rollback plan. Preserve intentional exclusions and retired routes.",
      "After rollback, re-run page audit and crawl for affected URLs.",
      "Leave tasks as todo/blocked until a fixed patch is verified."
    ],
    proofFields: [
      "pullRequestUrl",
      "commitSha",
      "previewUrl",
      "productionUrl",
      "seoCopilotEvidenceId",
      "crawlSnapshotId",
      "gscDateRange",
      "positionTrackingImportId",
      "owner",
      "verifiedAt"
    ],
    boundary: {
      doesNotModifyRepo: true,
      doesNotCreateBranch: true,
      doesNotRunTests: true,
      doesNotDeploy: true,
      doesNotVerifyTasks: true
    }
  };
}

function frameworkTestCommands(framework, site = {}) {
  const custom = Array.isArray(site.testCommands) ? site.testCommands.filter(Boolean).map(String) : [];
  if (custom.length) return custom;
  if (framework === "next_app_router" || framework === "next_pages_router") return ["npm run lint", "npm run build"];
  if (framework === "nuxt") return ["npm run lint", "npm run build"];
  if (framework === "wordpress") return ["php -l <changed php files>", "run CMS/plugin preview checks"];
  if (framework === "shopify") return ["shopify theme check", "preview theme before publish"];
  if (framework === "static_html") return ["run HTML validation", "run link/canonical smoke test"];
  return ["run project lint/build/test commands", "re-run SEO Copilot page audit"];
}

function buildPatchPlanText({ id, host, site, framework, templates, files, generatedAt, repoPath }) {
  const lines = [
    `# SEO Copilot Framework Patch Plan`,
    "",
    `Plan ID: ${id}`,
    `Generated: ${generatedAt}`,
    `Host: ${host || "all"}`,
    `Framework: ${frameworkLabel(framework)}`,
    `Repository: ${repoPath || site.repositoryPath || site.repoPath || "not configured"}`,
    "",
    "## Files To Review",
    ...(files.length ? files.map((file) => `- ${file}`) : ["- No files inferred yet. Save a site profile and generate tasks first."]),
    "",
    "## Task Plans"
  ];
  templates.forEach((template, index) => {
    lines.push(
      "",
      `### ${index + 1}. ${template.title || template.taskId || "SEO task"}`,
      "",
      `Task ID: ${template.taskId || "—"}`,
      `URL: ${template.url || "—"}`,
      `Category: ${template.category || "seo_task"}`,
      "",
      "Steps:",
      ...((template.steps || []).map((step) => `- ${step}`)),
      "",
      "Code Direction:",
      "```",
      template.code || "No code snippet available.",
      "```",
      "",
      "Verification:",
      ...((template.verification || []).map((step) => `- ${step}`))
    );
  });
  lines.push(
    "",
    "## Integrity",
    "- This file is a dry-run patch plan.",
    "- It does not modify the live repository.",
    "- It is not proof that SEO improved.",
    "- Mark tasks verified only after proof is attached."
  );
  return lines.join("\n");
}

function buildPatchPlanPrBody({ id, host, framework, templates, files }) {
  return [
    "# SEO Patch Plan",
    "",
    `Plan ID: ${id}`,
    `Host: ${host || "all"}`,
    `Framework: ${frameworkLabel(framework)}`,
    `Tasks: ${templates.length}`,
    "",
    "## Scope",
    ...(templates.length ? templates.slice(0, 20).map((item) => `- ${item.taskId || "task"}: ${item.title || "SEO task"} (${item.url || "no URL"})`) : ["- No tasks selected."]),
    "",
    "## Files To Review",
    ...(files.length ? files.map((file) => `- ${file}`) : ["- No files inferred."]),
    "",
    "## Verification Required",
    "- Run build/tests for the target app.",
    "- Re-run SEO Copilot page audit for affected URLs.",
    "- Attach evidenceId, PR URL, deployment URL, GSC/Search Analytics, or Position Tracking proof.",
    "- Do not mark tasks verified from this PR body alone."
  ].join("\n");
}

function templateFor(framework, category, ctx) {
  if (framework === "next_app_router") return nextAppRouterTemplate(category, ctx);
  if (framework === "next_pages_router") return nextPagesRouterTemplate(category, ctx);
  if (framework === "nuxt") return nuxtTemplate(category, ctx);
  if (framework === "wordpress") return wordpressTemplate(category, ctx);
  if (framework === "shopify") return shopifyTemplate(category, ctx);
  if (framework === "static_html") return staticHtmlTemplate(category, ctx);
  return genericTemplate(category, ctx);
}

function nextAppRouterTemplate(category, ctx) {
  const metadata = metadataObject(ctx);
  return commonTemplate(ctx, {
    files: ["src/app/(routes)/page.tsx", "src/app/sitemap.ts", "src/app/robots.ts"],
    code: `export const metadata = ${metadata};

export default function Page() {
  return (
    <main>
      <h1>${escapeJs(h1FromTask(ctx))}</h1>
      <p>${escapeJs(descriptionFromTask(ctx))}</p>
    </main>
  );
}`,
    steps: [
      "Add or update route-level metadata/generateMetadata.",
      "Compare the existing canonical with the approved primary version before proposing changes.",
      "Keep the H1 and primary copy server-rendered.",
      "If this is an indexable page, include it in app sitemap output."
    ]
  });
}

function nextPagesRouterTemplate(category, ctx) {
  return commonTemplate(ctx, {
    files: ["pages/<route>.tsx", "next-sitemap.config.js"],
    code: `import Head from "next/head";

export default function Page() {
  return (
    <>
      <Head>
        <title>${escapeJs(titleFromTask(ctx))}</title>
        <meta name="description" content="${escapeJs(descriptionFromTask(ctx))}" />
        {/* Preserve the approved canonical and robots policy. */}
      </Head>
      <main>
        <h1>${escapeJs(h1FromTask(ctx))}</h1>
      </main>
    </>
  );
}`,
    steps: [
      "Update the page Head tags.",
      "Verify sitemap inclusion only for intended public primary URLs.",
      "Avoid client-only SEO-critical copy."
    ]
  });
}

function nuxtTemplate(category, ctx) {
  return commonTemplate(ctx, {
    files: ["pages/<route>.vue", "nuxt.config.ts"],
    code: `<script setup lang="ts">
useSeoMeta({
  title: "${escapeJs(titleFromTask(ctx))}",
  description: "${escapeJs(descriptionFromTask(ctx))}",
  ogTitle: "${escapeJs(titleFromTask(ctx))}",
  ogDescription: "${escapeJs(descriptionFromTask(ctx))}"
});
// Preserve the existing route-specific canonical and robots policy.
</script>

<template>
  <main>
    <h1>${escapeJs(h1FromTask(ctx))}</h1>
  </main>
</template>`,
    steps: [
      "Review useSeoMeta on the route.",
      "Set route rules only when noindex/redirect is intentional.",
      "Regenerate sitemap if the page should be indexed."
    ]
  });
}

function wordpressTemplate(category, ctx) {
  return commonTemplate(ctx, {
    files: ["Yoast/RankMath page settings", "theme header.php when custom-coded"],
    code: `Title: ${titleFromTask(ctx)}
Meta description: ${descriptionFromTask(ctx)}
Canonical and robots: preserve approved settings
Primary H1: ${h1FromTask(ctx)}`,
    steps: [
      "Open the page/post SEO plugin panel.",
      "Review title and description. Preserve the approved canonical and robots settings.",
      "If the theme hard-codes head tags, remove duplicates from header.php.",
      "Regenerate sitemap through the SEO plugin."
    ]
  });
}

function shopifyTemplate(category, ctx) {
  return commonTemplate(ctx, {
    files: ["templates/page.json or templates/product.json", "sections/*.liquid", "layout/theme.liquid"],
    code: `{% comment %} Add route-specific SEO fields in Shopify admin or Liquid. {% endcomment %}
<title>{{ page_title | escape }}</title>
<meta name="description" content="{{ page_description | escape }}">
<link rel="canonical" href="{{ canonical_url }}">
<h1>${escapeLiquid(h1FromTask(ctx))}</h1>`,
    steps: [
      "Update the page/product SEO title and description in Shopify admin.",
      "Confirm theme.liquid emits one canonical tag.",
      "Keep product/page H1 visible in Liquid-rendered HTML."
    ]
  });
}

function staticHtmlTemplate(category, ctx) {
  return commonTemplate(ctx, {
    files: ["<page>.html", "sitemap.xml", "robots.txt"],
    code: `<head>
  <title>${escapeHtmlSnippet(titleFromTask(ctx))}</title>
  <meta name="description" content="${escapeHtmlSnippet(descriptionFromTask(ctx))}">
  <!-- Preserve the existing canonical and robots directives. -->
</head>
<body>
  <main>
    <h1>${escapeHtmlSnippet(h1FromTask(ctx))}</h1>
  </main>
</body>`,
    steps: [
      "Edit the HTML file directly.",
      "Review sitemap inclusion only for approved public primary URLs.",
      "Compare crawler access against the intended public or restricted scope before proposing changes."
    ]
  });
}

function genericTemplate(category, ctx) {
  return commonTemplate(ctx, {
    files: ["route/page template", "sitemap generator", "robots configuration"],
    code: `Required SEO fields:
- title: ${titleFromTask(ctx)}
- description: ${descriptionFromTask(ctx)}
- canonical / robots: keep the established policy
- h1: ${h1FromTask(ctx)}

Review these placeholders against the approved page brief before editing.`,
    steps: [
      "Review title, meta description and visible headings according to the approved scope.",
      "Add schema/internal links when the task category requires it.",
      "Regenerate sitemap if the page should be indexed."
    ]
  });
}

function commonTemplate(ctx, overrides) {
  return {
    files: overrides.files,
    code: overrides.code,
    steps: [
      "Confirm intent, access and change scope before editing. Preserve private pages, planned exclusions and approved duplicate targets. Never replace a whole template with this excerpt.",
      ...overrides.steps,
      ...categorySteps(ctx.task.category || ctx.category || "")
    ],
    verification: [
      "Run SEO Copilot page audit on the updated URL.",
      "Compare HTTP status, crawler access and selected canonical against the approved page role. Retain intentional exclusions. Verify visible content and accessibility.",
      "If the task claims traffic/ranking impact, attach later GSC/Position Tracking evidence before marking verified.",
      "Attach PR URL, published URL, or evidence ID to the task proof field."
    ]
  };
}

function categorySteps(category) {
  const text = String(category || "").toLowerCase();
  if (/canonical|index|technical|http|redirect|sitemap/.test(text)) {
    return ["Check robots/noindex/canonical/sitemap together; do not fix one signal while leaving another contradictory."];
  }
  if (/content|brief|rewrite|quality|freshness/.test(text)) {
    return ["Review visible copy for the actual search intent. Add answers only for documented user questions and approved UX needs."];
  }
  if (/internal|link/.test(text)) {
    return ["Add contextual internal links with descriptive anchor text from relevant hub/supporting pages."];
  }
  if (/schema|serp|ctr|snippet/.test(text)) {
    return ["Validate snippet/schema changes with the page audit and a rich result/schema validator where applicable."];
  }
  return [];
}

function normalizeFramework(value) {
  const text = String(value || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (/next.*app|app_router/.test(text)) return "next_app_router";
  if (/next.*page|pages_router/.test(text)) return "next_pages_router";
  if (/nuxt|vue/.test(text)) return "nuxt";
  if (/wordpress|wp|rankmath|yoast/.test(text)) return "wordpress";
  if (/shopify|liquid/.test(text)) return "shopify";
  if (/static|html/.test(text)) return "static_html";
  if (FRAMEWORKS.includes(text)) return text;
  return "generic";
}

function normalizeCategory(value) {
  const text = String(value || "").toLowerCase();
  if (/canonical|index|robots|sitemap|http|redirect|technical/.test(text)) return "technical";
  if (/title|description|ctr|snippet|serp/.test(text)) return "serp_snippet";
  if (/schema|structured/.test(text)) return "schema";
  if (/internal|link/.test(text)) return "internal_link";
  if (/content|brief|rewrite|quality|freshness|decay/.test(text)) return "content";
  return "seo_task";
}

function frameworkLabel(framework) {
  return {
    next_app_router: "Next.js App Router",
    next_pages_router: "Next.js Pages Router",
    nuxt: "Nuxt",
    wordpress: "WordPress",
    shopify: "Shopify",
    static_html: "Static HTML",
    generic: "Generic"
  }[framework] || "Generic";
}

function findSite(sites, host) {
  return (Array.isArray(sites) ? sites : []).find((site) => !host || site.host === host || site.canonicalHost === host || normalizeHost(site.origin || site.startUrl) === host) || {};
}

function filterTasks(tasks, host) {
  return (Array.isArray(tasks) ? tasks : []).filter((task) => !host || task.host === host || normalizeHost(task.site) === host || hostFromUrl(task.url) === host);
}

function titleFromTask(ctx) {
  const task = ctx.task || {};
  const keyword = task.keyword || "";
  if (keyword) return toTitleCase(keyword);
  return String(ctx.title || "SEO Page").replace(/^Create landing page for\s*/i, "").replace(/^Rewrite page for\s*/i, "");
}

function h1FromTask(ctx) {
  return titleFromTask(ctx);
}

function descriptionFromTask(ctx) {
  const task = ctx.task || {};
  const text = task.proposedDescription || "[Review a factual, page-specific description here]";
  return String(text).replace(/\s+/g, " ");
}

function metadataObject(ctx) {
  const title = escapeJs(titleFromTask(ctx));
  const description = escapeJs(descriptionFromTask(ctx));
  const canonical = escapeJs(ctx.url || "https://example.com/page");
  return `{
  title: "${title}",
  description: "${description}",
  openGraph: {
    title: "${title}",
    description: "${description}",
    url: "${canonical}"
  }
}`;
}

function toTitleCase(value) {
  return String(value || "").replace(/\b[a-z]/g, (char) => char.toUpperCase());
}

function countBy(rows, field) {
  return rows.reduce((acc, row) => {
    const key = row[field] || "unknown";
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
}

function normalizeHost(value) {
  return String(value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
}

function hostFromUrl(value) {
  try {
    return normalizeHost(new URL(value).hostname);
  } catch (_error) {
    return normalizeHost(value);
  }
}

function escapeJs(value) {
  return String(value || "").replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, " ");
}

function escapeLiquid(value) {
  return String(value || "").replace(/[{}]/g, "");
}

function escapeHtmlSnippet(value) {
  return String(value || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function hashText(text) {
  let hash = 0;
  for (let i = 0; i < String(text).length; i += 1) hash = ((hash << 5) - hash + String(text).charCodeAt(i)) | 0;
  return Math.abs(hash).toString(36);
}

export {
  buildFrameworkFixTemplate,
  buildFrameworkPatchPlan,
  buildPatchHandoffPackage,
  buildFrameworkTemplateSnapshot,
  normalizeFramework
};
