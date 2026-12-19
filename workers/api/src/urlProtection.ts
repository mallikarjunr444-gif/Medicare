import type { Env } from "./env";
import { sha256Hex } from "./crypto";

export type ThreatStatus = "safe" | "suspicious" | "malicious" | "unknown";
export interface UrlScanResult {
  status: ThreatStatus;
  risk_score: number;
  categories: string[];
  findings: string[];
  domain: string | null;
  url_hash: string;
  scan_status: "completed" | "partial" | "error";
  external_scans: string[];
}

const SHORTENERS = new Set([
  "bit.ly", "tinyurl.com", "t.co", "goo.gl", "ow.ly", "is.gd", "buff.ly", "rebrand.ly",
  "cutt.ly", "shorturl.at", "tiny.cc", "rb.gy", "lnkd.in",
]);
const REDIRECT_PARAMS = /(?:^|[_-])(url|uri|redirect|redirect_uri|next|continue|return|dest|destination|checkout|out)(?:$|[_-])/i;
const BRAND_TOKENS = ["medicare", "medicus", "google", "firebase", "paypal", "microsoft", "apple"];
const OWNED_DOMAINS = new Set([
  "medicare.com", "medicare.gov", "firebaseapp.com", "google.com", "paypal.com", "microsoft.com", "apple.com",
]);

function hostFromUrl(input: string): { url: URL | null; domain: string | null } {
  try {
    const url = new URL(input);
    if (!/^https?:$/.test(url.protocol)) return { url: null, domain: null };
    return { url, domain: url.hostname.toLowerCase().replace(/\.$/, "") };
  } catch {
    return { url: null, domain: null };
  }
}

function registeredLikeLabel(domain: string): string | null {
  const labels = domain.split(".");
  return labels.length >= 2 ? labels[labels.length - 2] : labels[0] ?? null;
}

function levenshtein(a: string, b: string): number {
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const saved = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = saved;
    }
  }
  return dp[b.length];
}

export function analyzeUrlLocally(input: string): Omit<UrlScanResult, "url_hash" | "external_scans"> & { url_hash?: string } {
  const categories = new Set<string>();
  const findings: string[] = [];
  let risk = 0;
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > 2048) {
    return { status: "unknown", risk_score: 80, categories: ["invalid-url"], findings: ["The URL is missing or exceeds the supported length."], domain: null, scan_status: "completed" };
  }
  const { url, domain } = hostFromUrl(trimmed);
  if (!url || !domain) {
    return { status: "suspicious", risk_score: 70, categories: ["unsafe-scheme"], findings: ["Only HTTP and HTTPS URLs are supported."], domain: null, scan_status: "completed" };
  }
  if (url.username || url.password) {
    risk += 35; categories.add("credential-in-url"); findings.push("The URL includes embedded credentials.");
  }
  if (/^xn--/.test(domain) || domain.includes("xn--")) {
    risk += 45; categories.add("punycode-domain"); findings.push("The domain contains internationalized/punycode labels.");
  }
  if (SHORTENERS.has(domain) || domain.split(".").some((v) => SHORTENERS.has(v))) {
    risk += 25; categories.add("url-shortener"); findings.push("The link uses a URL-shortening service.");
  }
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(domain) || domain.includes("[") || domain.includes(":")) {
    risk += 30; categories.add("ip-address-url"); findings.push("The URL uses an IP address instead of a domain name.");
  }
  const ownedDomains = new Set([
    "medicare-care.web.app",
    "medicare-care.firebaseapp.com",
    "medicus-labs.web.app",
    "medicus-labs.firebaseapp.com",
  ]);
  const owned = ownedDomains.has(domain);
  const labels = domain.split(".");
  if (!owned) {
    for (const brand of BRAND_TOKENS) {
      for (const candidate of labels) {
        if (candidate !== brand && candidate.length >= 4 && levenshtein(candidate, brand) <= 1) {
          risk += 35;
          categories.add("lookalike-domain");
          findings.push(`The domain resembles the well-known brand name “${brand}”.`);
          break;
        }
      }
    }
    for (const brand of BRAND_TOKENS) {
      if (labels.slice(0, -2).some((v) => v.includes(brand)) && !labels[labels.length - 2]?.includes(brand)) {
        risk += 25;
        categories.add("misleading-subdomain");
        findings.push("A recognizable brand name appears only inside a subdomain.");
        break;
      }
    }
  }
  for (const [key, value] of url.searchParams) {
    if (REDIRECT_PARAMS.test(key) && /^https?:\/\//i.test(value)) {
      risk += 20; categories.add("redirect-parameter"); findings.push("The URL contains an external redirect parameter.");
      try {
        const destination = new URL(value);
        if (destination.hostname.toLowerCase() !== domain) {
          risk += 15; categories.add("cross-domain-redirect"); findings.push("The redirect parameter points to another domain.");
        }
      } catch { /* ignore invalid nested values */ }
    }
  }
  if (/\\|%2f|%5c/i.test(trimmed)) {
    risk += 20; categories.add("encoded-path"); findings.push("The URL contains encoded slash or backslash sequences.");
  }
  const status: ThreatStatus = risk >= 60 ? "malicious" : risk >= 25 ? "suspicious" : "safe";
  return {
    status,
    risk_score: Math.min(risk, 100),
    categories: [...categories],
    findings,
    domain,
    scan_status: "completed",
  };
}

async function googleSafeBrowsing(env: Env, url: string): Promise<{ hit: boolean; categories: string[] }> {
  if (!env.GSB_API_KEY) return { hit: false, categories: [] };
  try {
    const r = await fetch(`https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${encodeURIComponent(env.GSB_API_KEY)}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        client: { clientId: "medicare", clientVersion: "1.0" },
        threatInfo: {
          threatTypes: ["MALWARE", "SOCIAL_ENGINEERING", "UNWANTED_SOFTWARE", "POTENTIALLY_HARMFUL_APPLICATION"],
          platformTypes: ["ANY_PLATFORM"],
          threatEntryTypes: ["URL"],
          threatEntries: [{ url }],
        },
      }),
    });
    if (!r.ok) return { hit: false, categories: [] };
    const data = await r.json() as { matches?: { threatType?: string }[] };
    return { hit: !!data.matches?.length, categories: [...new Set((data.matches ?? []).map((m) => m.threatType ?? "THREAT"))] };
  } catch {
    return { hit: false, categories: [] };
  }
}

async function urlhausLookup(env: Env, url: string): Promise<{ hit: boolean }> {
  if (env.URLHAUS_ENABLED !== "true") return { hit: false };
  try {
    const r = await fetch("https://urlhaus-api.abuse.ch/v1/url/", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ url }),
    });
    if (!r.ok) return { hit: false };
    const data = await r.json() as { query_status?: string };
    return { hit: data.query_status === "ok" };
  } catch {
    return { hit: false };
  }
}

export async function scanUrl(env: Env, input: string, externalConsent: boolean): Promise<UrlScanResult> {
  const local = analyzeUrlLocally(input);
  const urlHash = await sha256Hex(input.trim());
  let status = local.status;
  let risk = local.risk_score;
  const categories = new Set(local.categories);
  const findings = [...local.findings];
  const externalScans: string[] = [];
  if (externalConsent && env.URL_SCAN_EXTERNAL_ENABLED === "true") {
    if (env.GSB_API_KEY) {
      externalScans.push("Google Safe Browsing");
      const gsb = await googleSafeBrowsing(env, input.trim());
      if (gsb.hit) {
        status = "malicious"; risk = Math.max(risk, 95);
        gsb.categories.forEach((c) => categories.add(c)); findings.push("Google Safe Browsing reported this URL as a threat.");
      }
    }
    if (env.URLHAUS_ENABLED === "true") {
      externalScans.push("URLhaus");
      const haus = await urlhausLookup(env, input.trim());
      if (haus.hit) {
        status = "malicious"; risk = Math.max(risk, 98);
        categories.add("malware-hosting"); findings.push("URLhaus reported this URL as malicious.");
      }
    }
  }
  return {
    status,
    risk_score: Math.min(risk, 100),
    categories: [...categories],
    findings,
    domain: local.domain,
    url_hash: urlHash,
    scan_status: externalConsent && env.URL_SCAN_EXTERNAL_ENABLED === "true" ? "completed" : "partial",
    external_scans: externalScans,
  };
}
