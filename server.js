const http = require("node:http");
const { randomUUID } = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");

const PORT = Number(process.env.PORT) || 3000;
const UPLOAD_DIR = path.resolve(
  process.env.UPLOAD_DIR || path.join(__dirname, "data", "sites"),
);
const MAX_HTML_BYTES = 2 * 1024 * 1024;
const INDEX_FILE = path.join(__dirname, "index.html");

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function readJson(request) {
  const contentLength = Number(request.headers["content-length"]);
  if (Number.isFinite(contentLength) && contentLength > MAX_HTML_BYTES + 1024) {
    throw new HttpError(413, "File is too large.");
  }

  const chunks = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > MAX_HTML_BYTES + 1024) {
      throw new HttpError(413, "File is too large.");
    }
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError(400, "Invalid request.");
  }
}

function send(response, status, body, contentType = "application/json; charset=utf-8") {
  response.writeHead(status, {
    "Content-Type": contentType,
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  });
  response.end(body);
}

function createServer({ uploadDir = UPLOAD_DIR, indexFile = INDEX_FILE } = {}) {
  return http.createServer(async (request, response) => {
    const url = new URL(request.url, "http://localhost");

    if (request.method === "GET" && url.pathname === "/") {
      try {
        const html = await fs.readFile(indexFile);
        send(response, 200, html, "text/html; charset=utf-8");
      } catch {
        send(response, 500, JSON.stringify({ error: "Website is unavailable." }));
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/sites") {
      try {
        const { html } = await readJson(request);
        if (typeof html !== "string" || !html.trim()) {
          throw new HttpError(400, "Choose an HTML file to publish.");
        }
        if (Buffer.byteLength(html, "utf8") > MAX_HTML_BYTES) {
          throw new HttpError(413, "File is too large.");
        }

        const id = randomUUID();
        await fs.mkdir(uploadDir, { recursive: true });
        await fs.writeFile(path.join(uploadDir, `${id}.html`), html, {
          flag: "wx",
          mode: 0o644,
        });
        send(response, 201, JSON.stringify({ url: `/sites/${id}` }));
      } catch (error) {
        const status = error instanceof HttpError ? error.status : 500;
        const message =
          error instanceof HttpError ? error.message : "Could not publish this file.";
        send(response, status, JSON.stringify({ error: message }));
      }
      return;
    }

    const match = url.pathname.match(/^\/sites\/([0-9a-f-]{36})$/i);
    if (request.method === "GET" && match) {
      try {
        const html = await fs.readFile(path.join(uploadDir, `${match[1]}.html`));
        response.writeHead(200, {
          "Content-Type": "text/html; charset=utf-8",
          "X-Content-Type-Options": "nosniff",
          "Referrer-Policy": "no-referrer",
          "Content-Security-Policy":
            "sandbox allow-scripts allow-forms allow-popups allow-modals allow-downloads; default-src * data: blob: 'unsafe-inline' 'unsafe-eval'",
        });
        response.end(html);
      } catch (error) {
        if (error.code === "ENOENT") {
          send(response, 404, JSON.stringify({ error: "Page not found." }));
        } else {
          send(response, 500, JSON.stringify({ error: "Could not load this page." }));
        }
      }
      return;
    }

    send(response, 404, JSON.stringify({ error: "Not found." }));
  });
}

if (require.main === module) {
  createServer().listen(PORT, () => {
    console.log(`ClassPoint is listening on port ${PORT}`);
  });
}

module.exports = { createServer, MAX_HTML_BYTES };
