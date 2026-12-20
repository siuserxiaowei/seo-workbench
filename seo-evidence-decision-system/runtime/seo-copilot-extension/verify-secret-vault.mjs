import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  buildDbBackup,
  buildGscOAuthStatus,
  buildSecretVaultStatus,
  completeGscOAuthCallback,
  deleteSecretFromVault,
  getSecretFromVault,
  readSecretVault,
  saveSecretToVault,
  startGscOAuth
} from "./workbench-api.mjs";

const checks = [];
function check(name, ok) {
  checks.push([name, Boolean(ok)]);
}

const dir = mkdtempSync(join(tmpdir(), "seo-secret-vault-"));
process.once("exit", () => {
  try { rmSync(dir, { recursive: true, force: true }); } catch (_error) {}
});
const vaultPath = join(dir, "vault.json");
const masterKey = "test-master-key-that-is-long-enough-for-vault-2026";
const sampleSecret = ["refresh", "secret", "value"].join("-");
const sampleMetadataToken = ["should", "redact"].join("-");

try {
  const unavailable = buildSecretVaultStatus(vaultPath);
  check("vault status exists without master key", unavailable.mode === "secret_vault_status" && unavailable.status === "needs_master_key" && unavailable.boundary.noSecretValuesReturned === true);

let missingMasterRejected = false;
try {
  saveSecretToVault({ provider: "google", name: "gsc_refresh", type: "oauth_refresh_token", secret: sampleSecret }, { path: vaultPath, masterKey: "" });
} catch (error) {
  missingMasterRejected = /SECRET_KEY|master/i.test(error.message || String(error));
}
check("vault rejects save without master key", missingMasterRejected);

const saved = saveSecretToVault({
  provider: "google",
  name: "gsc_refresh",
  type: "oauth_refresh_token",
  secret: sampleSecret,
  metadata: {
    account: "seo@example.com",
    token: sampleMetadataToken,
    note: "safe note with cookie=session"
  }
}, { path: vaultPath, masterKey });
check("vault save returns metadata only", saved.ok && saved.secret.id === "google:gsc_refresh" && saved.secret.encrypted === true && saved.secret.secretPreview === "[stored encrypted]" && !JSON.stringify(saved).includes(sampleSecret));
check("vault file created", existsSync(vaultPath));

const raw = readFileSync(vaultPath, "utf8");
check("vault file does not contain plaintext", !raw.includes(sampleSecret) && !raw.includes(sampleMetadataToken) && !raw.includes("cookie=session") && raw.includes("ciphertext") && raw.includes("aes-256-gcm"));

const vault = readSecretVault(vaultPath);
check("vault stores one encrypted record", vault.secrets.length === 1 && vault.secrets[0].id === "google:gsc_refresh" && vault.secrets[0].metadata.account === "seo@example.com" && !("token" in vault.secrets[0].metadata));

const decrypted = getSecretFromVault("google", "gsc_refresh", { path: vaultPath, masterKey });
check("vault decrypts only through backend helper", decrypted === sampleSecret);

const statusAfterSave = buildSecretVaultStatus(vaultPath);
check("vault status redacts secret values", statusAfterSave.count === 1 && statusAfterSave.secrets[0].secretPreview === "[stored encrypted]" && !JSON.stringify(statusAfterSave).includes(sampleSecret) && statusAfterSave.integrity.join(" ").includes("never return decrypted secret values"));

const backup = buildDbBackup({ tasks: [], gscReadinessSnapshots: [], changeLog: [] }, { generatedAt: "2026-06-19T00:00:00.000Z" });
check("db backup excludes secret vault", !JSON.stringify(backup).includes("secret-vault") && !JSON.stringify(backup).includes(sampleSecret) && backup.integrity.join(" ").includes("Google OAuth refresh tokens"));

const deleted = deleteSecretFromVault({ provider: "google", name: "gsc_refresh" }, { path: vaultPath });
check("vault delete succeeds", deleted.ok && deleted.deleted === true && deleted.boundary.noSecretValueReturned === true);
const afterDelete = readSecretVault(vaultPath);
check("vault delete removes record", afterDelete.secrets.length === 0);

const oauthStatus = buildGscOAuthStatus();
check("oauth status does not return secrets", oauthStatus.mode === "gsc_oauth_status" && oauthStatus.boundary.noSecretValuesReturned === true && !JSON.stringify(oauthStatus).includes("client_secret"));

let oauthStartRejected = false;
try {
  startGscOAuth({ host: "example.com" });
} catch (error) {
  oauthStartRejected = /GOOGLE_CLIENT_ID|GOOGLE_CLIENT_SECRET|SECRET_KEY/i.test(error.message || String(error));
}
check("oauth start rejects missing secure config", oauthStartRejected);

const callbackWithoutMasterKey = await completeGscOAuthCallback({ code: "sample-code", state: "missing-state" });
check("oauth callback rejects missing vault key safely", callbackWithoutMasterKey.ok === false && callbackWithoutMasterKey.boundary.noRefreshTokenReturned === true && callbackWithoutMasterKey.boundary.noAccessTokenReturned === true && callbackWithoutMasterKey.diagnostic.category === "missing_secret_vault_key");

const oauthStatePath = join(dir, "oauth-state.json");
const oauthVaultPath = join(dir, "oauth-vault.json");
const oauthChildOutput = execFileSync(process.execPath, [
  "-e",
  [
    "import('./workbench-api.mjs').then(async (m) => {",
    "  const start = m.startGscOAuth({ host: 'example.com' });",
    "  const callback = await m.completeGscOAuthCallback({ code: 'sample-code', state: 'missing-state' });",
    "  const url = new URL(start.authUrl);",
    "  console.log(JSON.stringify({",
    "    startOk: start.ok,",
    "    hasPkce: url.searchParams.get('code_challenge_method') === 'S256' && Boolean(url.searchParams.get('code_challenge')),",
    "    noVerifierLeak: !start.authUrl.includes('code_verifier') && !JSON.stringify(start).includes('client-secret-for-test'),",
    "    callbackOk: callback.ok,",
    "    callbackCategory: callback.diagnostic.category,",
    "    noRefreshTokenReturned: callback.boundary.noRefreshTokenReturned,",
    "    noAccessTokenReturned: callback.boundary.noAccessTokenReturned",
    "  }));",
    "});"
  ].join("")
], {
  cwd: process.cwd(),
  encoding: "utf8",
  timeout: 15_000,
  env: {
    ...process.env,
    SEO_COPILOT_GOOGLE_CLIENT_ID: "client-id-for-test",
    SEO_COPILOT_GOOGLE_CLIENT_SECRET: "client-secret-for-test",
    SEO_COPILOT_SECRET_KEY: masterKey,
    SEO_COPILOT_SECRET_VAULT: oauthVaultPath,
    SEO_COPILOT_GSC_OAUTH_STATE: oauthStatePath
  }
});
const oauthChild = JSON.parse(oauthChildOutput);
check("oauth start builds PKCE URL without verifier leak", oauthChild.startOk === true && oauthChild.hasPkce === true && oauthChild.noVerifierLeak === true);
check("oauth callback rejects missing state safely", oauthChild.callbackOk === false && oauthChild.noRefreshTokenReturned === true && oauthChild.noAccessTokenReturned === true && oauthChild.callbackCategory === "oauth_callback_failed");
} finally {
  rmSync(dir, { recursive: true, force: true });
}

for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

if (checks.some(([, ok]) => !ok)) process.exit(1);
