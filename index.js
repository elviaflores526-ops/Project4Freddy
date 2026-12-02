const http = require("http");
const fs = require("fs");
const path = require("path");

const port = process.env.PORT || 3000;
const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = process.env;
const page = fs.readFileSync(path.join(__dirname, "index.html"));

function clean(v, max) {
  return String(v || "").trim().slice(0, max);
}

http
  .createServer((req, res) => {
    if (req.method === "POST" && req.url === "/api/join") {
      let body = "";
      req.on("data", (c) => {
        body += c;
        if (body.length > 5000) req.destroy();
      });
      req.on("end", async () => {
        const send = (code, obj) => {
          res.writeHead(code, { "Content-Type": "application/json" });
          res.end(JSON.stringify(obj));
        };
        try {
          const d = JSON.parse(body);
          const row = {
            name: clean(d.name, 120),
            email: clean(d.email, 200),
            phone: clean(d.phone, 40),
            country: clean(d.country, 80),
          };
          if (!row.name || !/^\S+@\S+\.\S+$/.test(row.email)) {
            return send(400, { error: "Please enter your name and a valid email." });
          }
          const r = await fetch(`${SUPABASE_URL}/rest/v1/guest_list`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              apikey: SUPABASE_PUBLISHABLE_KEY,
              Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
              Prefer: "return=minimal",
            },
            body: JSON.stringify(row),
          });
          if (!r.ok) return send(502, { error: "We couldn't save your details. Please try again." });
          send(200, { ok: true });
        } catch (e) {
          send(400, { error: "Something went wrong. Please try again." });
        }
      });
      return;
    }
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(page);
  })
  .listen(port);
