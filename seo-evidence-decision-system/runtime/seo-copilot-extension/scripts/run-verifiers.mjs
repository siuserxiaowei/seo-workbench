import { execFileSync } from "node:child_process";
import { resolveManifestSelection } from "../verifier-manifest.mjs";
const args = process.argv.slice(2);
const equalsSuite = args.find((arg) => arg.startsWith("--suite="))?.slice(8);
const separateSuiteIndex = args.indexOf("--suite");
const separateSuite = separateSuiteIndex >= 0 ? args[separateSuiteIndex + 1] : null;
if (separateSuiteIndex >= 0 && (!separateSuite || separateSuite.startsWith("--"))) throw new Error("--suite requires a registered suite name.");
const suite = equalsSuite || separateSuite || "full";
const includePrivileged = args.includes("--include-privileged");
const selection = resolveManifestSelection({ suite });
if (selection.privileged.length && !includePrivileged) throw new Error(`Suite ${suite} includes local-permission verifier(s); pass --include-privileged.`);
let failed = 0;
for (const file of selection.files) { try { execFileSync(process.execPath, [file], { stdio: "inherit" }); } catch { failed += 1; } }
if (!selection.files.length) throw new Error("No verifier was selected.");
process.exitCode = failed ? 1 : 0;
