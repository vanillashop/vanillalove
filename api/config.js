// Vanilla Love - registro de vendas compartilhado entre todos os funcionários.
// Usa o mesmo banco Upstash Redis do api/config.js.
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const KEY = "vanilla_love_sales";

async function redis(cmd) {
  const r = await fetch(URL_, {
    method: "POST",
    headers: { Authorization: "Bearer " + TOKEN, "Content-Type": "application/json" },
    body: JSON.stringify(cmd),
  });
  if (!r.ok) throw new Error("redis " + r.status);
  return (await r.json()).result;
}

const str = (v, n) => String(v == null ? "" : v).slice(0, n);
const num = (v) => (Number.isFinite(+v) ? +v : 0);

function clean(b) {
  if (!b || typeof b !== "object" || typeof b.id !== "string" || b.id.length > 60) return null;
  if (!Array.isArray(b.ls) || b.ls.length > 80) return null;
  return {
    id: str(b.id, 60),
    ts: num(b.ts) || Date.now(),
    emp: str(b.emp, 40),
    pass: str(b.pass, 40),
    cli: str(b.cli, 60),
    par: !!b.par,
    ls: b.ls.map((l) => ({ id: str(l.id, 40), n: str(l.n, 80), p: num(l.p), d: l.d ? 1 : 0, q: num(l.q) })),
    sub: num(b.sub), disc: num(b.disc), tot: num(b.tot), me: num(b.me), bk: num(b.bk),
    sent: b.sent === true ? true : b.sent === false ? false : undefined,
  };
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (!URL_ || !TOKEN) return res.status(503).json({ error: "storage not configured" });
  try {
    if (req.method === "GET") {
      const raw = (await redis(["HGETALL", KEY])) || [];
      const vals = Array.isArray(raw) ? raw.filter((_, i) => i % 2 === 1) : Object.values(raw);
      const sales = vals
        .map((v) => { try { return JSON.parse(v); } catch (e) { return null; } })
        .filter(Boolean)
        .sort((a, b) => b.ts - a.ts)
        .slice(0, 3000);
      return res.status(200).json({ sales });
    }
    if (req.method === "POST") {
      const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
      const s = clean(body);
      if (!s) return res.status(400).json({ error: "bad body" });
      await redis(["HSET", KEY, s.id, JSON.stringify(s)]);
      return res.status(200).json({ ok: true });
    }
    if (req.method === "DELETE") {
      const code = String(req.headers["x-admin-code"] || "");
      if (code !== (process.env.ADMIN_CODE || "120221")) return res.status(401).json({ error: "unauthorized" });
      const q = req.query || {};
      if (q.all) await redis(["DEL", KEY]);
      else if (q.id) await redis(["HDEL", KEY, String(q.id)]);
      else return res.status(400).json({ error: "missing id" });
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: "method not allowed" });
  } catch (e) {
    return res.status(500).json({ error: "server error" });
  }
};
