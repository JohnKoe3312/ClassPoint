const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { after, before, test } = require("node:test");
const { createServer } = require("../server");

let server;
let baseUrl;
let uploadDir;

before(async () => {
  uploadDir = await fs.mkdtemp(path.join(os.tmpdir(), "classpoint-test-"));
  server = createServer({ uploadDir });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  await fs.rm(uploadDir, { recursive: true, force: true });
});

test("publishes an HTML page and serves it with an isolated public response", async () => {
  const html = "<!doctype html><title>Hello</title><h1>My page</h1>";
  const publishResponse = await fetch(`${baseUrl}/api/sites`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ html }),
  });
  assert.equal(publishResponse.status, 201);

  const { url } = await publishResponse.json();
  assert.match(url, /^\/sites\/[0-9a-f-]{36}$/);
  const pageResponse = await fetch(new URL(url, baseUrl));
  assert.equal(pageResponse.status, 200);
  assert.equal(await pageResponse.text(), html);
  assert.match(pageResponse.headers.get("content-security-policy"), /sandbox/);
});

test("rejects empty HTML and does not create a page", async () => {
  const response = await fetch(`${baseUrl}/api/sites`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ html: " " }),
  });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "Choose an HTML file to publish." });
});

test("rejects oversized HTML", async () => {
  const response = await fetch(`${baseUrl}/api/sites`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ html: "x".repeat(2 * 1024 * 1024 + 1) }),
  });
  assert.equal(response.status, 413);
});
