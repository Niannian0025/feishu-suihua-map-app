const http = require("http");
const fs = require("fs");
const path = require("path");
const { buildMapData } = require("./map-data-builder");

const PORT = Number(process.env.PORT || 4173);
const ROOT = __dirname;

function send(res, status, body, type = "text/plain; charset=utf-8") {
  res.writeHead(status, {
    "Content-Type": type,
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
  });
  res.end(body);
}

function serveFile(req, res) {
  const urlPath = decodeURIComponent(new URL(req.url, `http://localhost:${PORT}`).pathname);
  const file = urlPath === "/" ? "index.html" : urlPath.slice(1);
  const full = path.resolve(ROOT, file);
  if (!full.startsWith(ROOT) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
    send(res, 404, "Not found");
    return;
  }
  const ext = path.extname(full).toLowerCase();
  const types = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".css": "text/css; charset=utf-8",
  };
  send(res, 200, fs.readFileSync(full), types[ext] || "application/octet-stream");
}

const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, `http://localhost:${PORT}`).pathname;
  if (pathname === "/api/map-data") {
    buildMapData().then((payload) => {
      send(res, 200, JSON.stringify(payload), "application/json; charset=utf-8");
    }).catch((err) => {
      send(res, 500, JSON.stringify({ error: err.message }), "application/json; charset=utf-8");
    });
    return;
  }
  serveFile(req, res);
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Feishu map app listening on http://0.0.0.0:${PORT}`);
});
