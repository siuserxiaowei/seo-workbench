import { buildSeoDataCapabilityMatrix } from "./seo-data-connectors.mjs";
const checks = []; const check = (name, ok) => checks.push([name, Boolean(ok)]);
const decline = buildSeoDataCapabilityMatrix({ problem: "organic_decline", configuredConnectors: ["gsc_service_account"] });
check("decline requires collected GSC rather than connector presence", decline.status === "needs_data" && decline.required[0].status === "connector_ready_needs_collection");
check("indexing separates local crawl and GSC inspection", buildSeoDataCapabilityMatrix({ problem: "indexing", availableSurfaces: ["http", "robots", "canonical", "sitemap"] }).status === "needs_data");
check("matrix never invents MCP connectivity", decline.required.every((item) => item.mcp.status === "not_configured"));
check("unknown problem fails closed", buildSeoDataCapabilityMatrix({ problem: "magic" }).status === "blocked");
let failed = 0; for (const [name, ok] of checks) { console.log(`${ok ? "PASS" : "FAIL"} ${name}`); if (!ok) failed += 1; } process.exitCode = failed ? 1 : 0;
