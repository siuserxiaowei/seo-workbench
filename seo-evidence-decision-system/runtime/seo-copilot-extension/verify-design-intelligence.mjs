import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { buildDesignCollectionPlan, buildDesignCollectionReceipt, buildDesignIntelligenceSnapshot, validateDesignSource } from "./design-intelligence.mjs";

const root = dirname(fileURLToPath(import.meta.url));
let failed = 0;
function check(label, value) { console.log(`${value ? "PASS" : "FAIL"} ${label}`); if (!value) failed += 1; }

const publicSource = validateDesignSource({ sourceKey: "public-design-rss", name: "Public Design RSS", kind: "rss", url: "https://example.com", fetchUrl: "https://example.com/feed", accessMode: "public_no_login", collectionPolicy: "metadata_plus_deep_link", assetStoragePolicy: "none" });
const popupSource = validateDesignSource({ name: "Popup Design RSS", kind: "rss", url: "https://example.net", fetchUrl: "https://example.net/feed", accessMode: "public_no_login", collectionPolicy: "metadata_plus_deep_link", assetStoragePolicy: "none" });
const paidSource = validateDesignSource({ sourceKey: "paid-design-reference", name: "Paid Design Reference", kind: "public_page", url: "https://example.org", fetchUrl: "https://example.org", accessMode: "paid_license", collectionPolicy: "metadata_plus_deep_link", assetStoragePolicy: "none" });
check("public metadata source is structurally valid", publicSource.ok);
check("popup source derives a stable registry key from its name", popupSource.ok && popupSource.source.sourceKey === "popup-design-rss");
check("paid source cannot use the public metadata collection lane", !paidSource.ok && paidSource.errors.some((item) => item.includes("policy-held")));
const plan = buildDesignCollectionPlan([publicSource.source, { ...publicSource.source, sourceKey: "policy-held", accessMode: "policy_hold", collectionPolicy: "policy_hold" }], { lane: "raw_daily", limit: 50 });
check("bounded plan selects only public policy-allowed source", plan.selected.length === 1 && plan.selected[0].sourceKey === "public-design-rss" && plan.skipped.length === 1);
check("plan declares no network or creative-media authority", plan.integrity.join(" ").includes("not a network run") && plan.integrity.join(" ").includes("creative media"));
const receipt = buildDesignCollectionReceipt({ sourceKey: "public-design-rss", url: "https://example.com/feed", bodyHash: "a".repeat(64), responseState: "observed" });
check("hash-only receipt accepts SHA-256 and never stores media", receipt.ok && receipt.receipt.mediaStored === false && !Object.hasOwn(receipt.receipt, "body"));
check("invalid receipt hash fails closed", !buildDesignCollectionReceipt({ sourceKey: "public-design-rss", bodyHash: "not-a-hash" }).ok);
const snapshot = buildDesignIntelligenceSnapshot({ designSources: [publicSource.source, { ...publicSource.source }], designCollectionReceipts: [receipt.receipt] });
check("snapshot surfaces duplicate source keys for review", snapshot.summary.duplicates === 1 && snapshot.qualityFindings.some((item) => item.type === "duplicate_source_key"));
const api = readFileSync(resolve(root, "workbench-api.mjs"), "utf8");
const popup = readFileSync(resolve(root, "popup.js"), "utf8");
check("Workbench exposes local registry, plan, and receipt endpoints", ["/api/design-intelligence", "/api/design-intelligence/sources", "/api/design-intelligence/plans", "/api/design-intelligence/receipts"].every((route) => api.includes(route)));
check("Popup states the GLOBAL-02 local-only collection boundary", popup.includes("GLOBAL-02 约束已接入") && popup.includes("不发网络请求、不保存页面正文、截图、媒体或设计文件"));
if (failed) process.exit(1);
