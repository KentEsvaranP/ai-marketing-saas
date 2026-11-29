/**
 * Layer 8: the Competitor and Research agents fetch arbitrary URLs, so guard against
 * SSRF (fetching internal/cloud-metadata addresses) and prompt-injected URL schemes.
 * Pure module: no imports, unit tested.
 */
const PRIVATE_V4 = [
  /^0\./, /^10\./, /^127\./, /^169\.254\./, /^172\.(1[6-9]|2\d|3[01])\./,
  /^192\.168\./, /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./, /^198\.1[89]\./, /^22[4-9]\.|^2[3-5]\d\./
];
const BLOCKED_HOSTS = new Set(["localhost", "metadata.google.internal", "metadata", "instance-data"]);

/** Used after DNS resolution too, to defeat DNS-rebinding (public name -> private IP). */
export function isPrivateIp(ip: string): boolean {
  const h = ip.toLowerCase();
  if (/^\d+\.\d+\.\d+\.\d+$/.test(h)) return PRIVATE_V4.some((re) => re.test(h));
  return h === "::1" || h === "::" || /^f[cd]/.test(h) || /^fe[89ab]/.test(h) || h.startsWith("::ffff:");
}

export function isSafePublicUrl(raw: string): { ok: true; url: URL } | { ok: false; reason: string } {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, reason: "Not a valid URL" };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return { ok: false, reason: "Only http(s) URLs are allowed" };
  if (url.username || url.password) return { ok: false, reason: "Credentials in URLs are not allowed" };
  if (url.port && !["80", "443", ""].includes(url.port)) return { ok: false, reason: "Non-standard ports are not allowed" };

  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (BLOCKED_HOSTS.has(host) || host.endsWith(".localhost") || host.endsWith(".internal") || host.endsWith(".local")) {
    return { ok: false, reason: "Internal hosts are not allowed" };
  }
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host) && PRIVATE_V4.some((re) => re.test(host))) {
    return { ok: false, reason: "Private IP addresses are not allowed" };
  }
  if (host.includes(":")) {
    // IPv6 literal: block loopback, link-local, unique-local and v4-mapped
    if (host === "::1" || host === "::" || /^f[cd]/.test(host) || /^fe[89ab]/.test(host) || host.startsWith("::ffff:")) {
      return { ok: false, reason: "Private IP addresses are not allowed" };
    }
  }
  if (/^\d+$/.test(host)) return { ok: false, reason: "Numeric hosts are not allowed" };
  return { ok: true, url };
}
