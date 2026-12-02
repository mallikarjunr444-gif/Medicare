import { afterEach, describe, expect, it, vi } from "vitest";
import { emailPsychReport } from "../src/reportMail";
import { buildPsychReport } from "../../../frontend/lib/psychReport";

const env = { EMAIL_API_KEY: "k", EMAIL_FROM: "a@b.co" };
const ctx = (user: Record<string, unknown>) => ({ env, var: { user }, req: { header: () => undefined, raw: new Request("https://x") } }) as any;
const stored = { psychReport: buildPsychReport({ clientStatements: ["I feel <b>anxious</b> and cannot sleep"], triageLevel: 1 }) };

afterEach(() => vi.unstubAllGlobals());

describe("consultation report email", () => {
  const spy = () => {
    const f = vi.fn(async (_url: string, _init: RequestInit) => new Response("{}"));
    vi.stubGlobal("fetch", f);
    return f;
  };
  it("sends only to the account's verified address, with escaped content", async () => {
    const f = spy();
    expect(await emailPsychReport(ctx({ email: "me@x.co", full_name: "Me", email_verified_at: new Date() }), "abc-123", stored)).toBe("sent");
    const body = JSON.parse(f.mock.calls[0][1].body as string);
    expect(body.to).toEqual(["me@x.co"]);
    expect(body.html).toContain("&lt;b&gt;anxious&lt;/b&gt;");
    expect(body.subject).not.toMatch(/psych|anx/i);
  });
  it("never sends to guests or unverified addresses", async () => {
    const f = spy();
    // Context without cookies or bearer token.
    const bare = (user: Record<string, unknown>) => ({ env, var: { user }, req: { header: () => undefined, raw: { headers: new Headers() } } }) as any;
    expect(await emailPsychReport(bare({ email: "g@x.co", is_guest: true, email_verified_at: new Date() }), "s", stored)).toBe("unverified");
    expect(await emailPsychReport(bare({ email: "u@x.co" }), "s", stored)).toBe("unverified");
    expect(f).not.toHaveBeenCalled();
  });
});
