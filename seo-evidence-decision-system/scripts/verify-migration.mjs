#!/usr/bin/env node

import { createHash } from "node:crypto";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const migrator = resolve(root, "scripts/migrate-decision-record.mjs");
const validator = resolve(root, "scripts/validate-decisions.mjs");
const fixtures = resolve(root, "test-fixtures");
const source = resolve(fixtures, "migration-source-v2.2.json");
const facts = resolve(fixtures, "migration-facts-target-site.json");
const expected = resolve(fixtures, "migration-expected-v2.3.json");
const missingFacts = resolve(fixtures, "migration-facts-missing-context.json");
const conflictingFacts = resolve(fixtures, "migration-facts-tool-library-conflict.json");

let assertions = 0;
let failures = 0;

function report(name, condition, detail = "") {
  assertions += 1;
  console.log(`${condition ? "PASS" : "FAIL"} ${name}`);
  if (!condition) {
    failures += 1;
    if (detail) console.error(detail);
  }
}

function run(args, options = {}) {
  return spawnSync(process.execPath, args, { encoding: "utf8", ...options });
}

function sha256(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function canonical(raw) {
  return JSON.stringify(JSON.parse(raw));
}

for (const path of [migrator, validator, source, facts, expected, missingFacts, conflictingFacts]) {
  report(`required migration surface exists: ${path.slice(root.length + 1)}`, existsSync(path));
}

const sourceBefore = sha256(source);
const stdoutMigration = run([migrator, source, "--facts", facts]);
report("2.2 plus explicit facts migrates to stdout", stdoutMigration.status === 0, `${stdoutMigration.stdout}${stdoutMigration.stderr}`);
report("stdout migration matches the golden 2.3 record", stdoutMigration.status === 0 && canonical(stdoutMigration.stdout) === canonical(readFileSync(expected, "utf8")));
report("migration does not modify the 2.2 source file", sha256(source) === sourceBefore);
const stdoutValidation = run([validator], { input: stdoutMigration.stdout });
report("migrated stdout satisfies the Decision Record 2.3 validator", stdoutValidation.status === 0, `${stdoutValidation.stdout}${stdoutValidation.stderr}`);

const stdinMigration = run([migrator, "--facts", facts], { input: readFileSync(source, "utf8") });
report("stdin input produces the same migrated record", stdinMigration.status === 0 && canonical(stdinMigration.stdout) === canonical(stdoutMigration.stdout), `${stdinMigration.stdout}${stdinMigration.stderr}`);

const tempRoot = mkdtempSync(resolve(tmpdir(), "seo-decision-migration-"));
const outPath = resolve(tempRoot, "migrated.json");
const fileMigration = run([migrator, source, "--facts", facts, "--out", outPath]);
report("explicit --out writes a separate migrated file", fileMigration.status === 0 && existsSync(outPath), `${fileMigration.stdout}${fileMigration.stderr}`);
report("--out remains quiet and preserves source bytes", fileMigration.stdout === "" && sha256(source) === sourceBefore);
report("--out content matches stdout content", existsSync(outPath) && canonical(readFileSync(outPath, "utf8")) === canonical(stdoutMigration.stdout));

const idempotentStdout = run([migrator, expected]);
report("2.3 migration is byte-for-byte idempotent on stdout", idempotentStdout.status === 0 && idempotentStdout.stdout === readFileSync(expected, "utf8"), `${idempotentStdout.stdout}${idempotentStdout.stderr}`);
const idempotentOutPath = resolve(tempRoot, "idempotent.json");
const idempotentOut = run([migrator, expected, "--out", idempotentOutPath]);
report("2.3 migration is byte-for-byte idempotent with --out", idempotentOut.status === 0 && readFileSync(idempotentOutPath, "utf8") === readFileSync(expected, "utf8"), `${idempotentOut.stdout}${idempotentOut.stderr}`);

const noFactsOut = resolve(tempRoot, "must-not-exist-no-facts.json");
const noFacts = run([migrator, source, "--out", noFactsOut]);
let noFactsBody = null;
try { noFactsBody = JSON.parse(noFacts.stdout); } catch {}
report("missing 2.3 facts fails closed with needs_input", noFacts.status === 2 && noFactsBody?.status === "needs_input" && noFactsBody?.migratedRecordWritten === false && ["mode", "modeContext", "reportSummary"].every((path) => noFactsBody.needs_input.some((item) => item.path === path)), `${noFacts.stdout}${noFacts.stderr}`);
report("missing facts never create an --out file", !existsSync(noFactsOut));

const partialOut = resolve(tempRoot, "must-not-exist-partial.json");
const partial = run([migrator, source, "--facts", missingFacts, "--out", partialOut]);
let partialBody = null;
try { partialBody = JSON.parse(partial.stdout); } catch {}
report("partial modeContext lists each required missing fact", partial.status === 2 && ["modeContext.locales", "modeContext.pageTemplates", "modeContext.conversionPaths", "modeContext.evidenceWindow", "modeContext.uiFrozen", "modeContext.authorizedChangeScope"].every((path) => partialBody?.needs_input?.some((item) => item.path === path)), `${partial.stdout}${partial.stderr}`);
report("partial facts never create an --out file", !existsSync(partialOut));

const conflictOut = resolve(tempRoot, "must-not-exist-conflict.json");
const conflict = run([migrator, source, "--facts", conflictingFacts, "--out", conflictOut]);
let conflictBody = null;
try { conflictBody = JSON.parse(conflict.stdout); } catch {}
report("mode conflict fails instead of relabeling target-site evidence", conflict.status === 2 && conflictBody?.needs_input?.some((item) => /cannot preserve a target-site SEO-impact decision/.test(item.reason)), `${conflict.stdout}${conflict.stderr}`);
report("mode conflict never creates an --out file", !existsSync(conflictOut));

const approvalAttack = JSON.parse(readFileSync(facts, "utf8"));
approvalAttack.reportSummary.approval.apply = "approved";
const approvalFactsPath = resolve(tempRoot, "approval-attack.json");
writeFileSync(approvalFactsPath, JSON.stringify(approvalAttack));
const approvalOut = resolve(tempRoot, "must-not-exist-approval.json");
const approval = run([migrator, source, "--facts", approvalFactsPath, "--out", approvalOut]);
let approvalBody = null;
try { approvalBody = JSON.parse(approval.stdout); } catch {}
report("migration rejects invented apply approval", approval.status === 2 && approvalBody?.needs_input?.some((item) => item.path === "reportSummary.approval.apply"), `${approval.stdout}${approval.stderr}`);
report("approval attack never creates an --out file", !existsSync(approvalOut));

const calendarAttack = JSON.parse(readFileSync(facts, "utf8"));
calendarAttack.reportSummary.collection.state = "partial";
calendarAttack.reportSummary.collection.window = { from: "2026-02-31T00:00:00Z", to: "2026-03-31T00:00:00Z" };
calendarAttack.reportSummary.collection.observedCount = 1;
calendarAttack.reportSummary.collection.failedCount = null;
const calendarFactsPath = resolve(tempRoot, "calendar-attack.json");
writeFileSync(calendarFactsPath, JSON.stringify(calendarAttack));
const calendarOut = resolve(tempRoot, "must-not-exist-calendar.json");
const calendar = run([migrator, source, "--facts", calendarFactsPath, "--out", calendarOut]);
let calendarBody = null;
try { calendarBody = JSON.parse(calendar.stdout); } catch {}
report("migration rejects an impossible calendar date", calendar.status === 2 && calendarBody?.needs_input?.some((item) => item.path === "reportSummary.collection.window"), `${calendar.stdout}${calendar.stderr}`);
report("calendar attack never creates an --out file", !existsSync(calendarOut));

const sourceAfter = sha256(source);
report("all negative paths preserve the source file", sourceAfter === sourceBefore);

const sourceAliasRoot = mkdtempSync(resolve(tmpdir(), "seo-decision-source-alias-"));
const sourceAliasPath = resolve(sourceAliasRoot, "source.json");
const factsAliasPath = resolve(sourceAliasRoot, "facts.json");
writeFileSync(sourceAliasPath, readFileSync(source));
writeFileSync(factsAliasPath, readFileSync(facts));
const sourceAliasBefore = sha256(sourceAliasPath);
const sourceAlias = run([migrator, sourceAliasPath, "--facts", factsAliasPath, "--out", sourceAliasPath]);
report("--out cannot overwrite the source file", sourceAlias.status !== 0 && /cannot overwrite or alias the input file/.test(`${sourceAlias.stdout}${sourceAlias.stderr}`));
report("source-alias rejection preserves source bytes", sha256(sourceAliasPath) === sourceAliasBefore);

const factsAliasBefore = sha256(factsAliasPath);
const factsAlias = run([migrator, sourceAliasPath, "--facts", factsAliasPath, "--out", factsAliasPath]);
report("--out cannot overwrite the facts file", factsAlias.status !== 0 && /cannot overwrite or alias the facts file/.test(`${factsAlias.stdout}${factsAlias.stderr}`));
report("facts-alias rejection preserves facts bytes", sha256(factsAliasPath) === factsAliasBefore);

const existingOut = resolve(sourceAliasRoot, "existing.json");
writeFileSync(existingOut, "sentinel\n");
const existingBefore = sha256(existingOut);
const existingRun = run([migrator, sourceAliasPath, "--facts", factsAliasPath, "--out", existingOut]);
report("migration is no-clobber for existing output", existingRun.status !== 0 && /output already exists/.test(`${existingRun.stdout}${existingRun.stderr}`));
report("no-clobber preserves existing output bytes", sha256(existingOut) === existingBefore);

const unsafeIntegerDocument = JSON.parse(readFileSync(source, "utf8"));
unsafeIntegerDocument.decisions[0].scope.totalCount = "__UNSAFE_INTEGER__";
const unsafeIntegerSource = JSON.stringify(unsafeIntegerDocument).replace('"__UNSAFE_INTEGER__"', "9007199254740993");
const unsafeIntegerPath = resolve(sourceAliasRoot, "unsafe-integer.json");
writeFileSync(unsafeIntegerPath, unsafeIntegerSource);
const unsafeOut = resolve(sourceAliasRoot, "unsafe-output.json");
const unsafeRun = run([migrator, unsafeIntegerPath, "--facts", factsAliasPath, "--out", unsafeOut]);
report("migration rejects integers outside the lossless JSON range", unsafeRun.status !== 0 && /outside JavaScript's lossless range/.test(`${unsafeRun.stdout}${unsafeRun.stderr}`));
report("unsafe-integer rejection writes no output", !existsSync(unsafeOut));

const invalidV23Path = resolve(sourceAliasRoot, "invalid-v2.3.json");
writeFileSync(invalidV23Path, '{"schemaVersion":"2.3"}\n');
const invalidV23Out = resolve(sourceAliasRoot, "invalid-v2.3-output.json");
const invalidV23Run = run([migrator, invalidV23Path, "--out", invalidV23Out]);
report("2.3 passthrough validates instead of trusting the version label", invalidV23Run.status !== 0 && /Decision Record 2.3 validation failed/.test(`${invalidV23Run.stdout}${invalidV23Run.stderr}`));
report("invalid 2.3 passthrough writes no output", !existsSync(invalidV23Out));

const locatorSourceRoot = resolve(tempRoot, "locator-source");
const locatorOutRoot = resolve(tempRoot, "locator-output");
cpSync(fixtures, locatorSourceRoot, { recursive: true });
mkdirSync(locatorOutRoot);
const locatorSource = resolve(locatorSourceRoot, "valid-visible-user-benefit.json");
const locatorValidOut = resolve(locatorSourceRoot, "visible-copy.json");
const sameRootRun = run([migrator, locatorSource, "--out", locatorValidOut]);
report("2.3 output is revalidated in its actual artifact root", sameRootRun.status === 0 && existsSync(locatorValidOut), `${sameRootRun.stdout}${sameRootRun.stderr}`);

const relocatedOut = resolve(locatorOutRoot, "relocated-visible-copy.json");
const relocatedRun = run([migrator, locatorSource, "--out", relocatedOut]);
report("migration rejects output whose relative evidence locators break after relocation", relocatedRun.status !== 0 && /invalid at the output location|evidence ledger unavailable/.test(`${relocatedRun.stdout}${relocatedRun.stderr}`), `${relocatedRun.stdout}${relocatedRun.stderr}`);
report("invalid relocated output is never created", !existsSync(relocatedOut));

if (failures) {
  console.error(`FAIL ${failures}/${assertions} migration assertion(s) failed`);
  process.exit(1);
}
console.log(`PASS ${assertions}/${assertions} migration assertions passed`);
