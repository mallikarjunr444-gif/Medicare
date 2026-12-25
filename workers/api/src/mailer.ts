import { connect } from "cloudflare:sockets";
import type { Env } from "./env";

type Msg = { to: string; subject: string; text: string };

/** The socket surface the SMTP client uses (matches cloudflare:sockets); injectable for tests. */
export interface SmtpConn {
  readable: ReadableStream<Uint8Array>;
  writable: WritableStream<Uint8Array>;
  startTls(): SmtpConn;
  close(): Promise<void>;
}
export type SmtpOpen = (host: string, port: number) => SmtpConn;

const enc = new TextEncoder();
const dec = new TextDecoder();
const b64 = (bytes: Uint8Array): string => {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
};
const clean = (s: string): string => s.replace(/[\r\n]+/g, " ").trim();

/**
 * Transactional email. Gmail SMTP when GMAIL_USER + GMAIL_APP_PASSWORD are set, otherwise any
 * Resend-compatible HTTP API (EMAIL_API_KEY + EMAIL_FROM). Returns false (never throws, never logs
 * the message) when unconfigured or the provider refuses.
 */
const openGmail: SmtpOpen = (host, port) =>
  connect({ hostname: host, port }, { secureTransport: "starttls", allowHalfOpen: false }) as unknown as SmtpConn;

export async function sendMail(env: Env, msg: Msg, open: SmtpOpen = openGmail): Promise<boolean> {
  try {
    if (env.GMAIL_USER && env.GMAIL_APP_PASSWORD) return await sendViaGmail(env, msg, open);
    if (!env.EMAIL_API_KEY || !env.EMAIL_FROM) return false;
    const r = await fetch(env.EMAIL_API_URL || "https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${env.EMAIL_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ from: env.EMAIL_FROM, to: [msg.to], subject: msg.subject, text: msg.text }),
    });
    return r.ok;
  } catch {
    return false;
  }
}

/** Reads CRLF-terminated SMTP replies (multi-line replies use "NNN-" until a final "NNN "). */
class Replies {
  private reader: ReadableStreamDefaultReader<Uint8Array>;
  private buf = "";
  constructor(stream: ReadableStream<Uint8Array>) {
    this.reader = stream.getReader();
  }
  async read(): Promise<number> {
    let code = 0;
    for (;;) {
      const line = await this.line();
      const m = /^(\d{3})([ -])/.exec(line);
      if (!m) throw new Error("smtp: bad reply");
      code = Number(m[1]);
      if (m[2] === " ") return code;
    }
  }
  private async line(): Promise<string> {
    for (;;) {
      const i = this.buf.indexOf("\n");
      if (i >= 0) {
        const line = this.buf.slice(0, i).replace(/\r$/, "");
        this.buf = this.buf.slice(i + 1);
        return line;
      }
      const { value, done } = await this.reader.read();
      if (done || !value) throw new Error("smtp: closed");
      this.buf += dec.decode(value, { stream: true });
    }
  }
}

/** One SMTP session to Gmail: STARTTLS on 587, AUTH LOGIN with an app password, one DATA send. */
async function sendViaGmail(env: Env, msg: Msg, open: SmtpOpen): Promise<boolean> {
  const user = clean(env.GMAIL_USER!);
  const pass = env.GMAIL_APP_PASSWORD!.replace(/\s+/g, "");
  let sock = open("smtp.gmail.com", 587);
  let writer = sock.writable.getWriter();
  let replies = new Replies(sock.readable);
  const send = (line: string) => writer.write(enc.encode(line + "\r\n"));
  const expect = async (ok: number[]) => {
    const code = await replies.read();
    if (!ok.includes(code)) throw new Error(`smtp: unexpected ${code}`);
  };
  const deadline = new Promise<never>((_, reject) => setTimeout(() => reject(new Error("smtp: timeout")), 20_000));
  const session = (async () => {
    await expect([220]);
    await send("EHLO medicare");
    await expect([250]);
    await send("STARTTLS");
    await expect([220]);
    sock = sock.startTls();
    writer = sock.writable.getWriter();
    replies = new Replies(sock.readable);
    await send("EHLO medicare");
    await expect([250]);
    await send("AUTH LOGIN");
    await expect([334]);
    await send(b64(enc.encode(user)));
    await expect([334]);
    await send(b64(enc.encode(pass)));
    await expect([235]);
    await send(`MAIL FROM:<${user}>`);
    await expect([250]);
    await send(`RCPT TO:<${clean(msg.to)}>`);
    await expect([250, 251]);
    await send("DATA");
    await expect([354]);
    await writer.write(enc.encode(buildMessage(user, msg) + "\r\n.\r\n"));
    await expect([250]);
    await send("QUIT");
    return true;
  })();
  try {
    return await Promise.race([session, deadline]);
  } catch {
    return false;
  } finally {
    await sock.close().catch(() => {});
  }
}

/** RFC 5322 message: ASCII headers, UTF-8 body as base64 (safe for any text, dot-stuffing not needed). */
function buildMessage(from: string, msg: Msg): string {
  const subject = clean(msg.subject);
  const encSubject = /^[\x20-\x7e]*$/.test(subject) ? subject : `=?UTF-8?B?${b64(enc.encode(subject))}?=`;
  const body = (b64(enc.encode(msg.text)).match(/.{1,76}/g) ?? []).join("\r\n");
  return [
    `From: MediCare <${from}>`,
    `To: ${clean(msg.to)}`,
    `Subject: ${encSubject}`,
    `Date: ${new Date().toUTCString()}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    body,
  ].join("\r\n");
}

export const appUrl = (env: Env): string => (env.APP_URL || env.CORS_ORIGINS.split(",")[0] || "").trim().replace(/\/$/, "");
