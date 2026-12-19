import { describe, expect, it } from "vitest";
import { analyzeUrlLocally } from "../src/urlProtection";

describe("URL and phishing protection", () => {
  it("allows ordinary established HTTPS URLs without evidence", () => {
    const r = analyzeUrlLocally("https://www.ncbI.nlm.nih.gov/pmc/articles/example");
    expect(["safe", "suspicious"]).toContain(r.status);
  });
  it("flags an IP address URL", () => {
    expect(analyzeUrlLocally("http://192.168.1.20/login").categories).toContain("ip-address-url");
  });
  it("flags punycode and homograph-like URLs", () => {
    const r = analyzeUrlLocally("https://xn--paypa1-example.com/login");
    expect(r.categories).toContain("punycode-domain");
  });
  it("flags URL shorteners", () => {
    const r = analyzeUrlLocally("https://bit.ly/3xYzExample");
    expect(r.categories).toContain("url-shortener");
  });
  it("flags lookalike and misleading subdomain patterns", () => {
    const r = analyzeUrlLocally("https://medicar3.example.com/login");
    expect(r.categories).toContain("lookalike-domain");
  });
  it("does not classify a normal public domain merely as suspicious", () => {
    const r = analyzeUrlLocally("https://medicare-care.web.app/consultation");
    expect(r.status).toBe("safe");
  });
  it("flags credential-bearing URLs", () => {
    const r = analyzeUrlLocally("https://user:password@example.com/login");
    expect(r.categories).toContain("credential-in-url");
  });
  it("flags cross-domain redirect parameters", () => {
    const r = analyzeUrlLocally("https://legitimate.example/continue?url=https://evil.example/login");
    expect(r.categories).toContain("cross-domain-redirect");
  });
  it("rejects unsafe schemes", () => {
    expect(analyzeUrlLocally("javascript:alert(1)").categories).toContain("unsafe-scheme");
  });
  it("does not expose or require the full URL as a result field", () => {
    const r = analyzeUrlLocally("https://example.com/private?token=secret");
    expect(JSON.stringify(r)).not.toContain("token=secret");
  });
});
