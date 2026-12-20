import { lookup as dnsLookup } from "node:dns/promises";
import { isIP } from "node:net";

const RESULT_STATES = Object.freeze({
  ALLOW: "allow",
  BLOCKED: "blocked",
  NEEDS_DATA: "needs_data"
});

/**
 * Validate one HTTP(S) network target before a crawler or browser navigation.
 * Callers must repeat this check for every redirect target and must connect only
 * to an address returned in resolvedAddresses to avoid a DNS rebinding gap.
 */
export async function evaluateNetworkTarget(input, deps = {}) {
  const requestedUrl = typeof input === "string" ? input : input?.url;
  const allowPrivateNetwork = input?.allowPrivateNetwork === true;
  const testMode = deps.testMode === true;
  const base = {
    state: RESULT_STATES.NEEDS_DATA,
    allowed: false,
    requestedUrl: typeof requestedUrl === "string" ? requestedUrl : null,
    normalizedUrl: null,
    hostname: null,
    hostnameType: null,
    resolvedAddresses: [],
    reasonCode: null,
    reason: null,
    evidence: [],
    testOnlyPrivateNetworkBypass: allowPrivateNetwork && testMode,
    boundary: "This validates one URL and its observed DNS answers. Callers must revalidate every redirect and bind the connection to a validated address to close DNS rebinding and redirect escape paths."
  };

  let parsed;
  try {
    parsed = new URL(String(requestedUrl || ""));
  } catch {
    return needsData(base, "invalid_url", "The target is not a valid absolute URL.");
  }
  if (!isHttpProtocol(parsed.protocol)) {
    return blocked(base, "unsupported_protocol", "Only http: and https: targets are permitted.", [{ kind: "protocol", value: parsed.protocol || null }]);
  }
  if (parsed.username || parsed.password) {
    return blocked(base, "userinfo_not_allowed", "URL userinfo is not permitted for crawl or render targets.");
  }

  const hostname = normalizeHostname(parsed.hostname);
  const normalizedUrl = parsed.href;
  const configuredBase = { ...base, normalizedUrl, hostname };
  if (!hostname) return needsData(configuredBase, "hostname_missing", "The target URL has no hostname.");

  const literalFamily = isIP(hostname);
  if (literalFamily) {
    const address = classifyAddress(hostname);
    const literalBase = {
      ...configuredBase,
      hostnameType: `ipv${literalFamily}_literal`,
      resolvedAddresses: [address],
      evidence: [{ kind: "literal_ip", value: address.address, family: address.family, classification: address.classification }]
    };
    return decideFromAddresses(literalBase, [address], { allowPrivateNetwork, testMode });
  }

  if (isLocalhostName(hostname)) {
    return maybeBypassPrivate({
      ...configuredBase,
      hostnameType: "domain",
      evidence: [{ kind: "hostname", value: hostname, classification: "localhost" }]
    }, "localhost_hostname", "Localhost hostnames are not permitted.", { allowPrivateNetwork, testMode });
  }

  const resolver = typeof deps.resolver === "function" ? deps.resolver : defaultResolver;
  let answers;
  try {
    answers = normalizeResolverAnswers(await resolver(hostname, { all: true, verbatim: true }));
  } catch (error) {
    return needsData({ ...configuredBase, hostnameType: "domain" }, "dns_resolution_failed", "DNS resolution failed; the target was not allowed.", [safeResolverDiagnostic(error)]);
  }
  if (!answers.length) {
    return needsData({ ...configuredBase, hostnameType: "domain" }, "dns_no_addresses", "DNS returned no usable IP addresses; the target was not allowed.");
  }

  const classified = answers.map(({ address }) => classifyAddress(address));
  const domainBase = {
    ...configuredBase,
    hostnameType: "domain",
    resolvedAddresses: classified,
    evidence: classified.map((item) => ({
      kind: "dns_answer",
      value: item.address,
      family: item.family,
      classification: item.classification
    }))
  };
  return decideFromAddresses(domainBase, classified, { allowPrivateNetwork, testMode });
}

/**
 * Production may optionally authorize a small, exact set of private hosts.
 * The allowlist is server-owned; request bodies cannot add entries. DNS is
 * still collected so the returned artifact states exactly what was allowed.
 */
export async function evaluateNetworkTargetWithServerPolicy(input, deps = {}) {
  const result = await evaluateNetworkTarget(input, deps);
  if (result.allowed || result.state === RESULT_STATES.NEEDS_DATA) return result;
  const allowedHosts = normalizeAllowedHosts(deps.allowedPrivateHosts);
  if (!allowedHosts.has(normalizeHostname(result.hostname))) return result;
  if (!isPrivateNetworkBlock(result.reasonCode)) return result;
  return {
    ...result,
    state: RESULT_STATES.ALLOW,
    allowed: true,
    reasonCode: "server_private_host_allowlist",
    reason: "A server-owned exact-host allowlist authorized this private target.",
    serverPrivateHostAllowlisted: true,
    originalBlockedReason: { reasonCode: result.reasonCode, reason: result.reason },
    boundary: "This private target was explicitly authorized by server configuration. Every redirect and browser subresource must still pass the same policy."
  };
}

export function classifyNetworkAddress(value) {
  return classifyAddress(normalizeIpAddress(value));
}

function decideFromAddresses(base, addresses, options) {
  // Cloud metadata endpoints are a hard block regardless of DNS answer order.
  const blockedAddress = addresses.find((item) => item.classification === "cloud_metadata")
    || addresses.find((item) => item.classification !== "public");
  if (blockedAddress) {
    return maybeBypassPrivate(
      base,
      `${blockedAddress.classification}_address`,
      `The target resolves to a disallowed ${blockedAddress.classification.replaceAll("_", " ")} address (${blockedAddress.address}).`,
      options
    );
  }
  return {
    ...base,
    state: RESULT_STATES.ALLOW,
    allowed: true,
    reasonCode: "public_http_target",
    reason: "The URL uses HTTP(S) and every observed address is public."
  };
}

function maybeBypassPrivate(base, reasonCode, reason, { allowPrivateNetwork, testMode }) {
  if (reasonCode === "cloud_metadata_address") return blocked(base, reasonCode, reason);
  if (allowPrivateNetwork && testMode) {
    return {
      ...base,
      state: RESULT_STATES.ALLOW,
      allowed: true,
      reasonCode: "test_only_private_network_allowed",
      reason: `Test-only private network bypass applied. Original policy result: ${reasonCode}.`,
      originalBlockedReason: { reasonCode, reason }
    };
  }
  return blocked(base, reasonCode, reason);
}

function classifyAddress(address) {
  const family = isIP(address);
  if (!family) return { address, family: null, classification: "invalid" };
  if (family === 4) return classifyIpv4(address);
  return classifyIpv6(address);
}

function classifyIpv4(address) {
  const octets = address.split(".").map(Number);
  const [a, b, c, d] = octets;
  const result = (classification) => ({ address, family: 4, classification });
  if (octets.length !== 4 || octets.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return result("invalid");
  if (a === 0) return result("unspecified");
  if (a === 127) return result("loopback");
  if (a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) return result("private");
  if (isKnownCloudServiceIpv4(a, b, c, d)) return result("cloud_metadata");
  if (a === 169 && b === 254) return result(c === 169 && d === 254 ? "cloud_metadata" : "link_local");
  if (a >= 224 && a <= 239) return result("multicast");
  if (a >= 240) return result("reserved");
  if ((a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19))) return result("reserved");
  if ((a === 192 && b === 0 && c === 0)
    || (a === 192 && b === 0 && c === 2)
    || (a === 192 && b === 31 && c === 196)
    || (a === 192 && b === 52 && c === 193)
    || (a === 192 && b === 88 && c === 99)
    || (a === 192 && b === 175 && c === 48)
    || (a === 198 && b === 51 && c === 100)
    || (a === 203 && b === 0 && c === 113)) return result("reserved");
  return result("public");
}

function classifyIpv6(address) {
  const normalized = expandIpv6(address);
  const result = (classification, extra = {}) => ({ address, family: 6, classification, ...extra });
  if (!normalized) return result("invalid");
  if (normalized.every((part) => part === 0)) return result("unspecified");
  if (normalized.slice(0, 7).every((part) => part === 0) && normalized[7] === 1) return result("loopback");
  if (normalized.slice(0, 5).every((part) => part === 0) && normalized[5] === 0xffff) {
    const mapped = `${normalized[6] >> 8}.${normalized[6] & 0xff}.${normalized[7] >> 8}.${normalized[7] & 0xff}`;
    const mappedClassification = classifyIpv4(mapped);
    return result(mappedClassification.classification, { mappedIpv4: mapped });
  }
  if (normalized.slice(0, 6).every((part) => part === 0)) {
    const embedded = `${normalized[6] >> 8}.${normalized[6] & 0xff}.${normalized[7] >> 8}.${normalized[7] & 0xff}`;
    const embeddedClassification = classifyIpv4(embedded);
    return result(embeddedClassification.classification === "public" ? "reserved" : embeddedClassification.classification, { embeddedIpv4: embedded });
  }
  if (normalized[0] === 0x0064 && normalized[1] === 0xff9b
    && ((normalized.slice(2, 6).every((part) => part === 0)) || normalized[2] === 1)) return result("reserved");
  if (normalized[0] === 0x0100 && normalized[1] === 0 && normalized[2] === 0 && normalized[3] === 0) return result("reserved");
  if (normalized[0] === 0x2001 && normalized[1] <= 0x01ff) return result("reserved");
  if (normalized[0] === 0x2001 && normalized[1] === 0x0db8) return result("reserved");
  if ((normalized[0] & 0xfe00) === 0xfc00) return result("private");
  if ((normalized[0] & 0xffc0) === 0xfe80) return result("link_local");
  if ((normalized[0] & 0xff00) === 0xff00) return result("multicast");
  if ((normalized[0] & 0xfff0) === 0x3ff0) return result("reserved");
  return result("public");
}

function expandIpv6(address) {
  const withoutZone = String(address).split("%")[0].toLowerCase();
  if (!withoutZone.includes(":")) return null;
  let source = withoutZone;
  const ipv4Match = source.match(/(?:^|:)(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (ipv4Match) {
    const mapped = classifyIpv4(ipv4Match[1]);
    if (mapped.classification === "invalid") return null;
    const parts = ipv4Match[1].split(".").map(Number);
    source = source.slice(0, -ipv4Match[1].length) + `${((parts[0] << 8) | parts[1]).toString(16)}:${((parts[2] << 8) | parts[3]).toString(16)}`;
  }
  if ((source.match(/::/g) || []).length > 1) return null;
  const [leftText, rightText] = source.split("::");
  const left = leftText ? leftText.split(":") : [];
  const right = rightText ? rightText.split(":") : [];
  const missing = source.includes("::") ? 8 - left.length - right.length : 0;
  const parts = [...left, ...Array.from({ length: missing }, () => "0"), ...right];
  if (parts.length !== 8 || parts.some((part) => !/^[0-9a-f]{1,4}$/.test(part))) return null;
  return parts.map((part) => Number.parseInt(part, 16));
}

function normalizeResolverAnswers(value) {
  const candidates = Array.isArray(value) ? value : value ? [value] : [];
  const seen = new Set();
  const answers = [];
  for (const candidate of candidates) {
    const address = typeof candidate === "string" ? candidate : candidate?.address;
    const normalized = normalizeIpAddress(address);
    if (!isIP(normalized) || seen.has(normalized)) continue;
    seen.add(normalized);
    answers.push({ address: normalized, family: isIP(normalized) });
  }
  return answers;
}

async function defaultResolver(hostname) {
  return dnsLookup(hostname, { all: true, verbatim: true });
}

function isHttpProtocol(protocol) {
  return protocol === "http:" || protocol === "https:";
}

function isLocalhostName(hostname) {
  return hostname === "localhost" || hostname.endsWith(".localhost");
}

function normalizeAllowedHosts(value) {
  const rows = value instanceof Set ? [...value] : Array.isArray(value) ? value : [];
  return new Set(rows.map((item) => normalizeHostname(item)).filter(Boolean));
}

function isPrivateNetworkBlock(reasonCode) {
  return /^(?:localhost_hostname|(?:loopback|private|link_local|unspecified)_address)$/.test(String(reasonCode || ""));
}

function stripIpv6Brackets(value) {
  return value.startsWith("[") && value.endsWith("]") ? value.slice(1, -1) : value;
}

function normalizeHostname(value) {
  const hostname = stripIpv6Brackets(String(value || "")).toLowerCase();
  return isIP(hostname) ? hostname : hostname.replace(/\.+$/, "");
}

function normalizeIpAddress(value) {
  return stripIpv6Brackets(String(value || "")).toLowerCase().split("%")[0];
}

function isKnownCloudServiceIpv4(a, b, c, d) {
  return (a === 169 && b === 254 && c === 170 && d === 2)
    || (a === 169 && b === 254 && c === 0 && d === 23)
    || (a === 168 && b === 63 && c === 129 && d === 16)
    || (a === 100 && b === 100 && c === 100 && d === 200);
}

function blocked(base, reasonCode, reason, evidence = base.evidence || []) {
  return { ...base, state: RESULT_STATES.BLOCKED, allowed: false, reasonCode, reason, evidence };
}

function needsData(base, reasonCode, reason, diagnostics = []) {
  return { ...base, state: RESULT_STATES.NEEDS_DATA, allowed: false, reasonCode, reason, diagnostics };
}

function safeResolverDiagnostic(error) {
  const code = typeof error?.code === "string" ? error.code : null;
  return { kind: "resolver_error", code, message: "DNS resolver did not provide usable target evidence." };
}

export { RESULT_STATES as NETWORK_TARGET_STATES };
