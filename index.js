const http = require("http");
const fs = require("fs");
const path = require("path");

const port = process.env.PORT || 3000;
const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = process.env;
const page = fs.readFileSync(path.join(__dirname, "index.html"));
const types = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".mp3": "audio/mpeg", ".mp4": "video/mp4", ".svg": "image/svg+xml" };
const hits = new Map();
const clean = (v, n) => String(v || "").trim().slice(0, n);

http.createServer((req, res) => {
  if (req.method === "POST" && req.url === "/api/join") {
    const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress).split(",")[0];
    const now = Date.now();
    const recent = (hits.get(ip) || []).filter((t) => now - t < 600000);
    recent.push(now);
    hits.set(ip, recent);
    let body = "";
    req.on("data", (c) => { body += c; if (body.length > 5000) req.destroy(); });
    req.on("end", async () => {
      const send = (code, obj) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(obj)); };
      if (recent.length > 5) return send(429, { error: "Too many attempts. Please try again later." });
      try {
        const d = JSON.parse(body);
        if (d.website) return send(200, { ok: true }); // spam trap
        const row = { name: clean(d.name, 120), email: clean(d.email, 200).toLowerCase(), phone: clean(d.phone, 40), country: clean(d.country, 80), marketing_consent: d.consent === true, consent_at: d.consent === true ? new Date().toISOString() : null };
        if (!row.name || !row.country || !/^\S+@\S+\.\S+$/.test(row.email)) return send(400, { error: "Please add your name, a valid email and your country." });
        if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) return send(503, { error: "The guest list is not connected yet." });
        const r = await fetch(`${SUPABASE_URL}/rest/v1/guest_list`, { method: "POST", headers: { "Content-Type": "application/json", apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`, Prefer: "return=minimal" }, body: JSON.stringify(row) });
        if (r.status === 409) return send(200, { ok: true, again: true });
        if (!r.ok) return send(502, { error: "We couldn’t save your details. Please try again." });
        send(200, { ok: true });
      } catch (e) { send(400, { error: "Something went wrong. Please try again." }); }
    });
    return;
  }
  if (req.url.startsWith("/assets/")) {
    const f = path.join(__dirname, "assets", path.basename(req.url.split("?")[0]));
    return fs.readFile(f, (err, data) => {
      if (err) { res.writeHead(404); return res.end("Not found"); }
      res.writeHead(200, { "Content-Type": types[path.extname(f).toLowerCase()] || "application/octet-stream", "Cache-Control": "public, max-age=3600" });
      res.end(data);
    });
  }
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(page);
}).listen(port);
