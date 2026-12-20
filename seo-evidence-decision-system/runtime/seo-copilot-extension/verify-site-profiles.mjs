import { matchSiteProfile, normalizeSiteProfile, upsertSiteProfile } from "./workbench-api.mjs";

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const alphane = normalizeSiteProfile({
  name: "Alphane",
  url: "https://alphane.ai/en/ai-roleplay-app",
  framework: "nextjs",
  competitors: "character.ai, janitorai.com",
  gscProperty: "sc-domain:alphane.ai",
  repositoryPath: "/Users/mac/Documents/GitHub/alphane-new-web"
});

check("profile normalizes host", alphane.host === "alphane.ai");
check("profile keeps origin", alphane.origin === "https://alphane.ai");
check("profile creates sitemap default", alphane.sitemapUrls.includes("https://alphane.ai/sitemap.xml"));
check("profile parses competitors", alphane.competitors.length === 2);
check("profile keeps repository path", alphane.repositoryPath === "/Users/mac/Documents/GitHub/alphane-new-web");

let sites = upsertSiteProfile([], alphane);
check("profile upserts new site", sites.length === 1);

const updated = normalizeSiteProfile({
  name: "Alphane AI",
  host: "alphane.ai",
  origin: "https://alphane.ai",
  framework: "nextjs",
  competitors: ["character.ai"]
});
sites = upsertSiteProfile(sites, updated);
check("profile upsert updates existing host", sites.length === 1 && sites[0].name === "Alphane AI");

const watcha = normalizeSiteProfile({
  name: "Watcha",
  url: "https://watcha.cn/",
  framework: "unknown"
});
sites = upsertSiteProfile(sites, watcha);
check("second site stays isolated", sites.length === 2);

const matchedRoot = matchSiteProfile(sites, { url: "https://alphane.ai/en/slow-burn-ai-roleplay" });
check("root host matches profile", matchedRoot && matchedRoot.host === "alphane.ai");

const matchedSubdomain = matchSiteProfile(sites, { url: "https://www.watcha.cn/path" });
check("www host matches non-www profile", matchedSubdomain && matchedSubdomain.host === "watcha.cn");

const noMatch = matchSiteProfile(sites, { url: "https://example.org/" });
check("unknown host does not match", noMatch === null);

let invalidRejected = false;
try {
  normalizeSiteProfile({});
} catch (error) {
  invalidRejected = error.message.includes("host or URL");
}
check("invalid profile rejected", invalidRejected);

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) {
  process.exitCode = 1;
}
