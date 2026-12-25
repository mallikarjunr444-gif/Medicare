import { describe, expect, it } from "vitest";
import type { Env } from "../src/env";
import { type SmtpConn, sendMail } from "../src/mailer";

const enc = new TextEncoder();
const dec = new TextDecoder();
const stream = (text: string) =>
  new ReadableStream<Uint8Array>({
    start(c) {
      c.enqueue(enc.encode(text));
      c.close();
    },
  });
const sinkTo = (log: string[]) =>
  new WritableStream<Uint8Array>({
    write(chunk) {
      log.push(dec.decode(chunk));
    },
  });
const lines = (...l: string[]) => l.map((x) => x + "\r\n").join("");

/** Builds a fake Gmail: plain socket (greeting, STARTTLS) and TLS socket (auth, send). */
function fakeGmail(tlsReplies: string) {
  const written: string[] = [];
  const tls: SmtpConn = {
    readable: stream(tlsReplies),
    writable: sinkTo(written),
    startTls: () => tls,
    close: async () => {},
  };
  const plain: SmtpConn = {
    readable: stream(lines("220 smtp.gmail.com ESMTP", "250-smtp.gmail.com", "250 STARTTLS", "220 Ready to start TLS")),
    writable: sinkTo(written),
    startTls: () => tls,
    close: async () => {},
  };
  return { open: () => plain, written };
}

const env: Env = {
  DATABASE_URL: "x",
  JWT_SECRET_KEY: "x",
  ENVIRONMENT: "test",
  CORS_ORIGINS: "https://medicare-care.web.app",
  AUTH_COOKIE_NAME: "access_token",
  AUTH_COOKIE_SECURE: "false",
  AUTH_COOKIE_SAMESITE: "lax",
  JWT_EXPIRATION_HOURS: "1",
  GUEST_ACCOUNTS_ENABLED: "false",
  GMAIL_USER: "medicuslabs.com@gmail.com",
  GMAIL_APP_PASSWORD: "abcd efgh ijkl mnop",
};
const msg = { to: "user@example.com", subject: "Reset", text: "Hello" };

describe("sendMail via Gmail SMTP", () => {
  it("authenticates with the app password and sends the message", async () => {
    const tlsReplies = lines("250 ok", "334 VXNlcm5hbWU6", "334 UGFzc3dvcmQ6", "235 2.7.0 Accepted", "250 OK", "250 OK", "354 Go", "250 queued", "221 Bye");
    const f = fakeGmail(tlsReplies);
    expect(await sendMail(env, msg, f.open)).toBe(true);
    const all = f.written.join("");
    expect(all).toContain("STARTTLS");
    expect(all).toContain("AUTH LOGIN");
    expect(all).toContain(btoa("medicuslabs.com@gmail.com"));
    expect(all).toContain(btoa("abcdefghijklmnop"));
    expect(all).toContain("MAIL FROM:<medicuslabs.com@gmail.com>");
    expect(all).toContain("RCPT TO:<user@example.com>");
    expect(all).toContain("Subject: Reset");
    expect(all).toContain(btoa("Hello"));
  });

  it("returns false when Gmail refuses the login", async () => {
    const f = fakeGmail(lines("250 ok", "334 u", "334 p", "535 5.7.8 Username and Password not accepted"));
    expect(await sendMail(env, msg, f.open)).toBe(false);
  });

  it("returns false and never connects when unconfigured", async () => {
    const noGmail = { ...env, GMAIL_USER: undefined };
    expect(
      await sendMail(noGmail, msg, () => {
        throw new Error("must not connect");
      }),
    ).toBe(false);
  });
});
