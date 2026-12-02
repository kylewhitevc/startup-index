import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
};

function send(res, status, body, type = "text/plain; charset=utf-8") {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store" });
  res.end(body);
}

/** Serve a directory of static files. Binds 0.0.0.0 so it works behind a preview proxy. */
export function serve({ dir, port = 4173, host = "0.0.0.0" }) {
  const root = path.resolve(dir);
  if (!fs.existsSync(root)) throw new Error(`Nothing to serve: ${root} does not exist. Run \`npm run build\` first.`);

  const server = http.createServer((req, res) => {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    } catch {
      return send(res, 400, "Bad request");
    }

    const candidates = [];
    if (pathname === "/" || pathname === "") candidates.push("/index.html");
    else candidates.push(pathname);
    if (!path.extname(pathname)) {
      candidates.push(`${pathname}.html`);
      candidates.push(`${pathname.replace(/\/$/, "")}/index.html`);
    }

    for (const candidate of candidates) {
      const file = path.resolve(root, "." + candidate);
      // Never serve outside the built directory.
      if (!file.startsWith(root + path.sep) && file !== root) continue;
      if (fs.existsSync(file) && fs.statSync(file).isFile()) {
        const ext = path.extname(file).toLowerCase();
        const body = fs.readFileSync(file);
        res.writeHead(200, { "content-type": MIME[ext] ?? "application/octet-stream", "cache-control": "no-store" });
        return res.end(body);
      }
    }

    return send(res, 404, `Not found: ${pathname}\n\nTry /index.html`);
  });

  server.listen(port, host, () => {
    console.log(`Startup Index serving ${root}`);
    console.log(`  http://localhost:${port}/`);
  });
  return server;
}
