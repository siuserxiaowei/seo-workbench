import { classifyNetworkAddress, evaluateNetworkTarget, evaluateNetworkTargetWithServerPolicy } from "./network-target-policy.mjs";

const checks = [];
function check(name, condition) {
  checks.push([name, Boolean(condition)]);
}

const noDns = async () => {
  throw Object.assign(new Error("literal IP must not use DNS"), { code: "UNEXPECTED_DNS" });
};
const publicDns = async () => [{ address: "93.184.216.34", family: 4 }];

for (const url of ["http://2130706433/", "http://0177.0.0.1/", "http://0x7f000001/", "http://127.1/"]) {
  const result = await evaluateNetworkTarget({ url }, { resolver: noDns });
  check(`mixed IPv4 notation is normalized and blocked: ${url}`, result.state === "blocked" && result.reasonCode === "loopback_address" && result.resolvedAddresses[0]?.address === "127.0.0.1");
}

const mappedLoopback = await evaluateNetworkTarget({ url: "http://[::ffff:127.0.0.1]/" }, { resolver: noDns });
check("IPv4-mapped IPv6 loopback is blocked", mappedLoopback.state === "blocked" && mappedLoopback.reasonCode === "loopback_address" && mappedLoopback.resolvedAddresses[0]?.mappedIpv4 === "127.0.0.1");

const compatibleLoopback = await evaluateNetworkTarget({ url: "http://[::127.0.0.1]/" }, { resolver: noDns });
check("IPv4-compatible IPv6 loopback is blocked", compatibleLoopback.state === "blocked" && compatibleLoopback.reasonCode === "loopback_address" && compatibleLoopback.resolvedAddresses[0]?.embeddedIpv4 === "127.0.0.1");

for (const [url, reason] of [
  ["http://[::1]/", "loopback_address"],
  ["http://[::]/", "unspecified_address"],
  ["http://[fe80::1]/", "link_local_address"],
  ["http://[fc00::1]/", "private_address"],
  ["http://[ff02::1]/", "multicast_address"],
  ["http://[2001:db8::1]/", "reserved_address"]
]) {
  const result = await evaluateNetworkTarget({ url }, { resolver: noDns });
  check(`IPv6 range is blocked: ${url}`, result.state === "blocked" && result.reasonCode === reason);
}

for (const url of ["http://localhost/", "http://service.localhost/", "http://localhost./", "http://service.localhost./"]) {
  const result = await evaluateNetworkTarget({ url }, { resolver: publicDns });
  check(`localhost hostname is blocked before DNS: ${url}`, result.state === "blocked" && result.reasonCode === "localhost_hostname" && result.resolvedAddresses.length === 0);
}

const userinfo = await evaluateNetworkTarget({ url: "https://user:secret@example.com/" }, { resolver: publicDns });
check("userinfo is blocked", userinfo.state === "blocked" && userinfo.reasonCode === "userinfo_not_allowed" && !userinfo.reason.includes("secret"));

const nonHttp = await evaluateNetworkTarget({ url: "file:///etc/passwd" }, { resolver: publicDns });
check("non-HTTP protocol is blocked", nonHttp.state === "blocked" && nonHttp.reasonCode === "unsupported_protocol");

const invalid = await evaluateNetworkTarget({ url: "not a URL" }, { resolver: publicDns });
check("invalid URL needs data rather than being allowed", invalid.state === "needs_data" && invalid.reasonCode === "invalid_url" && invalid.allowed === false);

const publicDomain = await evaluateNetworkTarget({ url: "https://example.com/path" }, { resolver: publicDns });
check("public DNS target is allowed with evidence", publicDomain.state === "allow" && publicDomain.allowed === true && publicDomain.reasonCode === "public_http_target" && publicDomain.resolvedAddresses[0]?.classification === "public");

const publicIpv6 = await evaluateNetworkTarget({ url: "https://[2606:4700:4700::1111]/" }, { resolver: noDns });
check("public IPv6 literal is allowed", publicIpv6.state === "allow" && publicIpv6.resolvedAddresses[0]?.classification === "public");

const multiAnswer = await evaluateNetworkTarget({ url: "https://mixed.example/" }, {
  resolver: async () => [
    { address: "93.184.216.34", family: 4 },
    { address: "10.1.2.3", family: 4 }
  ]
});
check("one private answer blocks a multi-answer DNS name", multiAnswer.state === "blocked" && multiAnswer.reasonCode === "private_address" && multiAnswer.resolvedAddresses.length === 2);

const metadata = await evaluateNetworkTarget({ url: "http://metadata.example/latest/meta-data" }, {
  resolver: async () => [{ address: "169.254.169.254", family: 4 }]
});
check("cloud metadata DNS target is blocked distinctly", metadata.state === "blocked" && metadata.reasonCode === "cloud_metadata_address");

for (const address of ["169.254.170.2", "169.254.0.23", "168.63.129.16", "100.100.100.200"]) {
  const cloudService = await evaluateNetworkTarget({ url: `http://cloud-service-${address.replaceAll(".", "-")}.example/` }, {
    resolver: async () => [{ address, family: 4 }]
  });
  check(`known cloud-local service address is blocked: ${address}`, cloudService.state === "blocked" && cloudService.reasonCode === "cloud_metadata_address");
}

for (const address of ["169.254.169.254", "169.254.170.2", "169.254.0.23", "168.63.129.16", "100.100.100.200"]) {
  const hostname = `allowlisted-metadata-${address.replaceAll(".", "-")}.example`;
  const serverAllowlistedMetadata = await evaluateNetworkTargetWithServerPolicy({ url: `http://${hostname}/latest/meta-data/` }, {
    resolver: async () => [{ address, family: 4 }],
    allowedPrivateHosts: [hostname]
  });
  check(`server private-host allowlist cannot authorize cloud metadata: ${address}`,
    serverAllowlistedMetadata.state === "blocked"
      && serverAllowlistedMetadata.allowed === false
      && serverAllowlistedMetadata.reasonCode === "cloud_metadata_address"
      && serverAllowlistedMetadata.serverPrivateHostAllowlisted !== true);
}

const allowlistedMetadataLiteral = await evaluateNetworkTargetWithServerPolicy({ url: "http://169.254.169.254/latest/meta-data/" }, {
  resolver: noDns,
  allowedPrivateHosts: ["169.254.169.254"]
});
check("server private-host allowlist cannot authorize a metadata IP literal",
  allowlistedMetadataLiteral.state === "blocked"
    && allowlistedMetadataLiteral.reasonCode === "cloud_metadata_address"
    && allowlistedMetadataLiteral.serverPrivateHostAllowlisted !== true);

const mixedPrivateAndMetadata = await evaluateNetworkTargetWithServerPolicy({ url: "http://mixed-internal.example/" }, {
  resolver: async () => [
    { address: "10.10.0.8", family: 4 },
    { address: "169.254.169.254", family: 4 }
  ],
  allowedPrivateHosts: ["mixed-internal.example"]
});
check("metadata remains a hard block when an allowlisted host returns an ordinary private answer first",
  mixedPrivateAndMetadata.state === "blocked"
    && mixedPrivateAndMetadata.reasonCode === "cloud_metadata_address"
    && mixedPrivateAndMetadata.resolvedAddresses.length === 2
    && mixedPrivateAndMetadata.serverPrivateHostAllowlisted !== true);

const testBypassCannotAuthorizeMetadata = await evaluateNetworkTarget({
  url: "http://169.254.169.254/latest/meta-data/",
  allowPrivateNetwork: true
}, { resolver: noDns, testMode: true });
check("test-only generic private-network bypass cannot authorize cloud metadata",
  testBypassCannotAuthorizeMetadata.state === "blocked"
    && testBypassCannotAuthorizeMetadata.reasonCode === "cloud_metadata_address");

const scopedLinkLocal = await evaluateNetworkTarget({ url: "https://scoped.example/" }, {
  resolver: async () => [{ address: "fe80::1%en0", family: 6 }]
});
check("scoped IPv6 link-local resolver answer is blocked", scopedLinkLocal.state === "blocked" && scopedLinkLocal.reasonCode === "link_local_address");

const resolverFailure = await evaluateNetworkTarget({ url: "https://failure.example/" }, {
  resolver: async () => { throw Object.assign(new Error("internal resolver details"), { code: "SERVFAIL" }); }
});
check("resolver failure stays needs_data", resolverFailure.state === "needs_data" && resolverFailure.reasonCode === "dns_resolution_failed" && resolverFailure.allowed === false && !JSON.stringify(resolverFailure).includes("internal resolver details"));

const resolverEmpty = await evaluateNetworkTarget({ url: "https://empty.example/" }, { resolver: async () => [] });
check("empty resolver response stays needs_data", resolverEmpty.state === "needs_data" && resolverEmpty.reasonCode === "dns_no_addresses");

const invalidAnswers = await evaluateNetworkTarget({ url: "https://invalid-answers.example/" }, { resolver: async () => [{ address: "not-an-ip", family: 4 }] });
check("invalid resolver answers stay needs_data", invalidAnswers.state === "needs_data" && invalidAnswers.reasonCode === "dns_no_addresses");

const productionBypassAttempt = await evaluateNetworkTarget({ url: "http://127.0.0.1/", allowPrivateNetwork: true }, { resolver: noDns });
check("private-network bypass is ignored outside explicit test mode", productionBypassAttempt.state === "blocked" && productionBypassAttempt.testOnlyPrivateNetworkBypass === false);

const testBypass = await evaluateNetworkTarget({ url: "http://127.0.0.1/", allowPrivateNetwork: true }, { resolver: noDns, testMode: true });
check("private-network bypass requires request flag and injected test mode", testBypass.state === "allow" && testBypass.reasonCode === "test_only_private_network_allowed" && testBypass.originalBlockedReason?.reasonCode === "loopback_address");

const testModeWithoutFlag = await evaluateNetworkTarget({ url: "http://127.0.0.1/" }, { resolver: noDns, testMode: true });
check("test mode alone does not bypass policy", testModeWithoutFlag.state === "blocked" && testModeWithoutFlag.reasonCode === "loopback_address");

const serverAllowlistedPrivate = await evaluateNetworkTargetWithServerPolicy({ url: "http://intranet.example/" }, {
  resolver: async () => [{ address: "10.10.0.8", family: 4 }],
  allowedPrivateHosts: ["intranet.example"]
});
check("server-owned exact-host allowlist can authorize a private target", serverAllowlistedPrivate.state === "allow"
  && serverAllowlistedPrivate.reasonCode === "server_private_host_allowlist"
  && serverAllowlistedPrivate.originalBlockedReason?.reasonCode === "private_address");

const requestCannotAllowlistPrivate = await evaluateNetworkTargetWithServerPolicy({ url: "http://intranet.example/", allowedPrivateHosts: ["intranet.example"] }, {
  resolver: async () => [{ address: "10.10.0.8", family: 4 }]
});
check("request input cannot create a private-host allowlist", requestCannotAllowlistPrivate.state === "blocked" && requestCannotAllowlistPrivate.reasonCode === "private_address");

const requestCannotEnableTestBypass = await evaluateNetworkTarget({ url: "http://127.0.0.1/", allowPrivateNetwork: true }, { resolver: noDns, testMode: false });
check("request input cannot enable the private-network test bypass", requestCannotEnableTestBypass.state === "blocked" && requestCannotEnableTestBypass.reasonCode === "loopback_address");

const wildcardDoesNotAuthorize = await evaluateNetworkTargetWithServerPolicy({ url: "http://intranet.example/" }, {
  resolver: async () => [{ address: "10.10.0.8", family: 4 }],
  allowedPrivateHosts: ["*.example"]
});
check("server private allowlist uses exact hosts rather than wildcards", wildcardDoesNotAuthorize.state === "blocked");

check("address classifier distinguishes private and public", classifyNetworkAddress("192.168.1.2").classification === "private" && classifyNetworkAddress("8.8.8.8").classification === "public");
check("address classifier normalizes scoped IPv6", classifyNetworkAddress("fe80::1%en0").classification === "link_local");
check("IANA documentation ranges are reserved", classifyNetworkAddress("192.0.2.1").classification === "reserved" && classifyNetworkAddress("2001:db8::1").classification === "reserved");

for (const [name, ok] of checks) console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
console.log(JSON.stringify({
  total: checks.length,
  passed: checks.filter(([, ok]) => ok).length,
  failed: checks.filter(([, ok]) => !ok).length,
  network: "No external network calls; all DNS behavior is dependency-injected."
}, null, 2));
if (checks.some(([, ok]) => !ok)) process.exit(1);
