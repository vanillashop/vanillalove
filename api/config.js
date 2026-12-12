// Vanilla Love - configuração compartilhada (catálogo, receitas e fundo) para todos os funcionários.
// Precisa de um banco Upstash Redis conectado ao projeto na Vercel (Storage).
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const KEY = "vanilla_love_config";

async function redis(cmd) {
  const r = await fetch(URL_, {
    method: "POST",
    headers: { Authorization: "Bearer " + TOKEN, "Content-Type": "application/json" },
    body: JSON.stringify(cmd),
  });
  if (!r.ok) throw new Error("redis " + r.status);
  return (await r.json()).result;
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (!URL_ || !TOKEN) return res.status(503).json({ error: "storage not configured" });
  try {
    if (req.method === "GET") {
      const v = await redis(["GET", KEY]);
      return res.status(200).json(v ? JSON.parse(v) : {});
    }
    if (req.method === "POST") {
      const code = String(req.headers["x-admin-code"] || "");
      if (code !== (process.env.ADMIN_CODE || "120221")) return res.status(401).json({ error: "unauthorized" });
      const b = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
      if (!b || typeof b !== "object" || !b.cat) return res.status(400).json({ error: "bad body" });
      const s = JSON.stringify(b);
      if (s.length > 900000) return res.status(413).json({ error: "too large" });
      await redis(["SET", KEY, s]);
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: "method not allowed" });
  } catch (e) {
    return res.status(500).json({ error: "server error" });
  }
};
