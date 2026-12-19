import { Hono } from "hono/tiny";
import { requireUser } from "../auth";
import type { AppVars, Env } from "../env";
import { fail, iso } from "../http";
import { intParam, readJson } from "../validate";
import { runSafetyEval } from "../safety";

export const admin = new Hono<{ Bindings: Env; Variables: AppVars }>();
admin.use("*", requireUser);
admin.use("*", async (c, next) => {
  if (!c.var.user!.is_superuser) fail(403, "Administrator access required");
  await next();
});

/** Who signed up / signed in on a given day (India time), plus a 14-day tally. Real accounts only, never guests. */
admin.get("/users", async (c) => {
  const day = c.req.query("date");
  if (day !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(day)) fail(400, "date must be YYYY-MM-DD");
  const q = c.var.query;
  const today = (await q("SELECT (now() AT TIME ZONE 'Asia/Kolkata')::date::text AS d"))[0].d as string;
  const d = day ?? today;
  const users = await q(
    `SELECT full_name, email, created_at, last_login_at,
            (created_at AT TIME ZONE 'Asia/Kolkata')::date = $1::date AS is_new
       FROM users
      WHERE NOT is_guest AND $1::date IN ((created_at AT TIME ZONE 'Asia/Kolkata')::date, (last_login_at AT TIME ZONE 'Asia/Kolkata')::date)
      ORDER BY coalesce(last_login_at, created_at) DESC LIMIT 500`, [d]);
  const daily = await q(
    `SELECT g.d::text AS day,
            (SELECT count(*)::int FROM users WHERE NOT is_guest AND (created_at AT TIME ZONE 'Asia/Kolkata')::date = g.d) AS new_users,
            (SELECT count(*)::int FROM users WHERE NOT is_guest AND (last_login_at AT TIME ZONE 'Asia/Kolkata')::date = g.d) AS signed_in
       FROM generate_series($1::date - 13, $1::date, interval '1 day') AS g(d) ORDER BY g.d DESC`, [today]);
  return c.json({
    date: d, daily,
    users: users.map((u) => ({ name: u.full_name, email: u.email, new: u.is_new, created_at: iso(u.created_at), last_login_at: iso(u.last_login_at) })),
  });
});

admin.get("/stats", async (c) => {
  const r = (await c.var.query(
    `SELECT count(*)::int total,
            count(*) FILTER (WHERE collection='medical')::int medical,
            count(*) FILTER (WHERE collection='mental_wellness')::int mental,
            count(*) FILTER (WHERE approved)::int approved FROM knowledge_chunks`,
  ))[0];
  return c.json({
    platform: "MediCare", parent_brand: "Medicus Labs™", timestamp: new Date().toISOString(),
    knowledge_base: {
      total_chunks: r.total, medical_chunks: r.medical, mental_wellness_chunks: r.mental,
      approved_chunks: r.approved, pending_review_chunks: r.total - r.approved, duplicates_filtered: 0,
    },
    languages_supported: ["English", "Kannada (ಕನ್ನಡ)", "Hindi (हिन्दी)"],
    emergency_hotline: "112 (India) / 1800-599-0019 (KIRAN)",
  });
});

admin.get("/knowledge/sources", async (c) => {
  const limit = intParam(c.req.query("limit"), 50, 1, 200, "limit");
  const offset = intParam(c.req.query("offset"), 0, 0, 1_000_000, "offset");
  const where: string[] = [];
  const p: unknown[] = [];
  const add = (sql: string, v: unknown) => { p.push(v); where.push(sql.replace("?", `$${p.length}`)); };
  const col = c.req.query("collection"); if (col) add("collection = ?", col);
  const cat = c.req.query("category"); if (cat) add("category = ?", cat);
  const st = c.req.query("status"); if (st === "approved") where.push("approved"); if (st === "pending") where.push("NOT approved");
  const s = c.req.query("search")?.trim();
  if (s) {
    p.push(`%${s.replace(/[%_\\]/g, "")}%`);
    where.push(`(title ILIKE $${p.length} OR content ILIKE $${p.length})`);
  }
  const w = where.length ? "WHERE " + where.join(" AND ") : "";
  const total = (await c.var.query(`SELECT count(*)::int n FROM knowledge_chunks ${w}`, p))[0].n;
  const rows = await c.var.query(
    `SELECT chunk_id, collection, category, title, left(content,160) AS snippet, source_name, license, approved, origin_url
     FROM knowledge_chunks ${w} ORDER BY chunk_id LIMIT ${limit} OFFSET ${offset}`, p);
  return c.json({ total, limit, offset, chunks: rows.map((r) => ({ ...r, snippet: r.snippet + "...", created_at: null })) });
});

admin.get("/knowledge/sources/:id", async (c) => {
  const r = (await c.var.query("SELECT * FROM knowledge_chunks WHERE chunk_id = $1", [c.req.param("id")]))[0];
  if (!r) fail(404, "Knowledge chunk not found");
  const { tsv: _t, ...rest } = r!;
  return c.json(rest);
});

admin.post("/knowledge/sources/:id/action", async (c) => {
  const b = await readJson(c.req.raw);
  if (b.action !== "approve" && b.action !== "reject") fail(400, "Invalid action: choose approve or reject");
  const rows = await c.var.query("UPDATE knowledge_chunks SET approved = $2 WHERE chunk_id = $1 RETURNING approved", [c.req.param("id"), b.action === "approve"]);
  if (!rows.length) fail(404, "Knowledge chunk not found");
  return c.json({ chunk_id: c.req.param("id"), approved: rows[0].approved, message: `Chunk status updated to ${rows[0].approved ? "Approved" : "Rejected"}` });
});

admin.delete("/knowledge/sources/:id", async (c) => {
  const rows = await c.var.query("DELETE FROM knowledge_chunks WHERE chunk_id = $1 RETURNING collection", [c.req.param("id")]);
  if (!rows.length) fail(404, "Chunk not found");
  return c.json({ deleted: true, chunk_id: c.req.param("id"), collection: rows[0].collection });
});

// Books: the browser extracts text and sends passages; each passage becomes a searchable chunk.
admin.get("/knowledge/books", async (c) => {
  const rows = await c.var.query(
    `SELECT replace(origin_url, 'book:', '') AS book_id, max(source_name) AS book_name, count(*)::int AS chunk_count
     FROM knowledge_chunks WHERE category = 'specialist_book' GROUP BY origin_url ORDER BY max(source_name)`,
  );
  return c.json({ books: rows.map((r) => ({ ...r, collection: "mental_wellness" })) });
});

admin.post("/knowledge/books/upload", async (c) => {
  const b = await readJson(c.req.raw);
  const name = typeof b.book_name === "string" ? b.book_name.trim().slice(0, 200) : "";
  const chunks: unknown = b.chunks;
  if (!name) fail(400, "Book name is required");
  if (!Array.isArray(chunks) || !chunks.length) fail(400, "No passages supplied");
  if ((chunks as unknown[]).length > 2000) fail(400, "Too many passages (max 2000 per book)");
  const passages = (chunks as unknown[]).map((x) => String(x).slice(0, 2000));
  const bookId = crypto.randomUUID();
  for (let i = 0; i < passages.length; i += 200) {
    const batch = passages.slice(i, i + 200);
    // $1 = book name, $2 = book marker; passages follow as (id, title, text) triples.
    const params: unknown[] = [name, `book:${bookId}`];
    const values = batch.map((text, j) => {
      const n = i + j + 1;
      params.push(`book-${bookId}-${n}`, `${name} (passage ${n})`, text);
      const k = params.length;
      return `($${k - 2}, 'mental_wellness', 'specialist_book', $${k - 1}, $${k}, $1, $2, 'Admin-supplied')`;
    });
    await c.var.query(
      `INSERT INTO knowledge_chunks (chunk_id, collection, category, title, content, source_name, origin_url, license) VALUES ${values.join(",")}`,
      params,
    );
  }
  return c.json({ book_id: bookId, book_name: name, chunk_count: passages.length }, 201);
});

admin.delete("/knowledge/books/:id", async (c) => {
  const rows = await c.var.query(
    "DELETE FROM knowledge_chunks WHERE category = 'specialist_book' AND origin_url = $1 RETURNING 1",
    [`book:${c.req.param("id")}`],
  );
  if (!rows.length) fail(404, "Book not found");
  return c.json({ deleted: true, chunk_count: rows.length });
});
admin.post("/knowledge/reindex", async (c) => {
  // Full-text search is indexed automatically by Postgres; nothing to rebuild.
  const n = (await c.var.query("SELECT count(*)::int n FROM knowledge_chunks"))[0].n;
  return c.json({ status: "up_to_date", total_chunks: n, note: "Search index updates automatically; re-run the 'Load Knowledge Base' workflow to re-import the bundled data." });
});
admin.post("/safety/eval", async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const r = runSafetyEval(Number(b?.sample_size) || 20);
  return c.json({ suite: b?.benchmark_suite ?? "ALL", timestamp: new Date().toISOString(), ...r });
});
admin.get("/security/threats", async (c) => {
  const limit = intParam(c.req.query("limit"), 100, 1, 500, "limit");
  const rows = await c.var.query(
    `SELECT id, domain, status, risk_score, categories, scan_status, external_scans, created_at
     FROM url_threat_events ORDER BY created_at DESC LIMIT $1`, [limit],
  ).catch(() => []);
  return c.json({ total: rows.length, threats: rows });
});

admin.get("/security/summary", async (c) => {
  const r = (await c.var.query(
    `SELECT count(*)::int total,
            count(*) FILTER (WHERE status='malicious')::int malicious,
            count(*) FILTER (WHERE status='suspicious')::int suspicious,
            count(*) FILTER (WHERE created_at >= now()-interval '24 hours')::int last_24h,
            max(created_at) AS last_scan
     FROM url_threat_events`,
  ).catch(() => [{}]))[0] as Record<string, unknown>;
  return c.json({
    timestamp: new Date().toISOString(),
    total: r.total ?? 0,
    malicious: r.malicious ?? 0,
    suspicious: r.suspicious ?? 0,
    last_24h: r.last_24h ?? 0,
    last_scan: iso(r.last_scan as Date | string | null),
  });
});
