import assert from "node:assert/strict";
import { Miniflare } from "miniflare";
import { globSync, readFileSync } from "node:fs";
const mf = new Miniflare({
  host: "127.0.0.1",
  modules: globSync("dist/server/**/*.js")
    .sort((a, b) =>
      a === "dist/server/index.js" ? -1 : b === "dist/server/index.js" ? 1 : 0,
    )
    .map((path) => ({ path, type: "ESModule", contents: readFileSync(path) })),
  compatibilityFlags: ["nodejs_compat"],
  compatibilityDate: "2026-05-15",
  d1Databases: ["DB"],
});
try {
  const root = "http://127.0.0.1:8789";
  const request = (path, cookie = "", body, content = "application/json") =>
    mf.dispatchFetch(root + path, {
      headers: { cookie, origin: root, "content-type": content },
      body,
      method: body ? "POST" : "GET",
    });
  const session = async () => {
    let r = await request("/client");
    assert.equal(r.status, 200);
    assert.match(await r.text(), /Continue as /);
    return r.headers.get("set-cookie").split(";")[0];
  };
  const a = await session(),
    b = await session();
  assert.notEqual(a, b);
  const path = "/api/room?id=test-offer";
  assert.equal(
    (await request(path, a, JSON.stringify({ test: 42 }))).status,
    200,
  );
  assert.equal((await (await request(path, a)).json()).test, 42);
  assert.equal(await (await request(path, b)).json(), null);
  for (const size of [12, 520000, 5000000]) {
    let buf = Buffer.alloc(size, 37);
    let res = await request("/api/files", a, buf, "application/octet-stream");
    console.log("file", size, res.status);
    assert.equal(res.status, 200);
    const url = "/api/files?id=" + (await res.json()).id;
    assert.equal((await request(url, b)).status, 404);
    let download = await request(url, a);
    console.log("read", download.status);
    assert.equal(download.status, 200);
    assert(buf.equals(Buffer.from(await download.arrayBuffer())));
  }
  console.log("PASS");
} finally {
  await mf.dispose();
}
