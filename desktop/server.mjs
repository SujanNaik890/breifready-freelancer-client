import * as meeting from "../app/api/meeting/route";
import { modelRequest } from "./local-ai.mjs";
import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { dirname, join } from "node:path";
import { readFileSync, mkdirSync, readdirSync } from "node:fs";
import { identityService } from "./identity.mjs";

import { WebSocketServer } from "ws";
import { env } from "./store.mjs";
import * as team from "../app/api/team/route";
import * as workspace from "../app/api/workspace/route";
import * as room from "../app/api/room/route";
import * as files from "../app/api/files/route";
const base = dirname(process.argv[1]);
const data = process.env.BRIEFREADY_HOME || join(base, "data");
mkdirSync(data, { recursive: true, mode: 0o700 });
const sql = new DatabaseSync(join(data, "projects.sqlite"));
sql.exec(
  "PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS migrations(name TEXT PRIMARY KEY); CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY,salt BLOB,hash BLOB); CREATE TABLE IF NOT EXISTS blobs(key TEXT PRIMARY KEY, mime TEXT,body BLOB);",
);
for (const name of readdirSync(join(base, "db")).sort()) {
  if (
    !name.endsWith(".sql") ||
    sql.prepare("SELECT 1 FROM migrations WHERE name=?").get(name)
  )
    continue;
  sql.exec("BEGIN IMMEDIATE");
  sql.exec(readFileSync(join(base, "db", name), "utf8"));
  sql.prepare("INSERT INTO migrations VALUES (?)").run(name);
  sql.exec("COMMIT");
}
env.DB = {
  prepare(query) {
    const statement = sql.prepare(query);
    return {
      all() {
        return { results: statement.all() };
      },
      bind(...params) {
        return {
          run() {
            return { meta: statement.run(...params) };
          },
          first() {
            return statement.get(...params);
          },
          all() {
            return { results: statement.all(...params) };
          },
        };
      },
    };
  },
  batch(items) {
    return items.map((it) => it.run());
  },
};
env.BUCKET = {
  put(key, body, options) {
    sql
      .prepare("INSERT INTO blobs VALUES(?,?,?)")
      .run(key, options.httpMetadata.contentType, new Uint8Array(body));
  },
  get(key) {
    let obj = sql.prepare("SELECT * FROM blobs WHERE key=?").get(key);
    return obj && { body: obj.body, httpMetadata: { contentType: obj.mime } };
  },
};
const port = Number(process.env.PORT || 4178),
  host = "127.0.0.1:" + port;
const sessions = new Map();
const identity = (req) => {
  const token = req.headers.cookie?.match(
    /(?:^|;\s*)br_session=([a-f0-9]{64})(?:;|$)/,
  )?.[1];
  const session = sessions.get(token);
  if (session && session.expires > Date.now()) return session;
  return null;
};
for (const key of [
  "BR_STUN_URL",
  "BR_TURN_URL",
  "BR_TURN_SECRET",
  "BR_TRANSLATOR_KEY",
  "BR_TRANSLATOR_REGION",
])
  env[key] = process.env[key];
const routes = {
  "/api/meeting": meeting,
  "/api/team": team,
  "/api/workspace": workspace,
  "/api/room": room,
  "/api/files": files,
};
const types = {
  js: "text/javascript",
  css: "text/css",
  svg: "image/svg+xml",
  webp: "image/webp",
  woff2: "font/woff2",
  html: "text/html",
};
const origin = "http://" + host;
const ws = new WebSocketServer({ noServer: true, maxPayload: 512 });
const auth = identityService(sql, sessions, ws);
const server = createServer(async (req, res) => {
  const send = (status, body = "", type = "text/plain; charset=utf-8") => {
    res.statusCode = status;
    res.setHeader("Content-Type", type);
    res.end(body);
  };
  try {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    if (
      req.headers.host !== host ||
      !["GET", "POST"].includes(req.method) ||
      (req.method === "POST" && req.headers.origin !== origin)
    )
      return send(403);
    const url = new URL(req.url, origin),
      path = url.pathname;
    if (
      req.method === "GET" &&
      (["/", "/client", "/freelancer", "/meeting-test"].includes(path) ||
        /^\/[A-Za-z0-9_.-]+\.(js|html|svg|webp|css|woff2)$/.test(path))
    ) {
      const filename = [
        "/",
        "/client",
        "/freelancer",
        "/meeting-test",
      ].includes(path)
        ? "index.html"
        : path.slice(1);
      try {
        return send(
          200,
          readFileSync(join(base, "client", filename)),
          types[filename.split(".").pop()],
        );
      } catch {
        return send(404);
      }
    }
    const session = identity(req);
    if (path === "/session")
      return send(
        200,
        JSON.stringify({
          user: session?.user || null,
          role: session?.role,
          model: !!process.env.BRIEFREADY_MODEL,
        }),
        "application/json",
      );
    const authRoute =
      req.method === "POST" &&
      ["/register", "/login", "/verify", "/reset", "/change"].includes(path);
    if (!session && !authRoute) return send(401);
    const chunks = [];
    let length = 0;
    for await (const part of req) {
      length += part.length;
      if (length > (authRoute ? 4096 : 5100000)) return send(413);
      chunks.push(part);
    }
    const body = Buffer.concat(chunks);
    if (req.method === "POST" && path === "/logout") {
      sessions.delete(session.token);
      for (const sock of ws.clients)
        if (sock.brToken === session.token) sock.close(4001);
      res.setHeader(
        "Set-Cookie",
        "br_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0",
      );
      return send(200);
    }
    if (authRoute) {
      let input;
      try {
        input = JSON.parse(body);
      } catch {
        return send(400);
      }
      return await auth(path, input, session, res, send);
    }
    if (path === "/api/team" && req.method === "POST") {
      let input;
      try {
        input = JSON.parse(body);
      } catch {
        return send(400);
      }
      if (input?.op === "profile" && input.portal !== session.role)
        return send(403);
    }
    if (req.method === "POST" && path === "/model" && session) {
      try {
        return send(
          200,
          JSON.stringify(await modelRequest(JSON.parse(body))),
          "application/json",
        );
      } catch (e) {
        return send(
          400,
          JSON.stringify({ error: e.message }),
          "application/json",
        );
      }
    }
    const handler = routes[path]?.[req.method];
    if (!handler || !session) return send(404);
    const headers = {
      "X-Local-User": session.user,
      "Content-Type": req.headers["content-type"] || "",
      origin,
    };
    const response = await handler(
      new Request(url, {
        method: req.method,
        headers,
        body: req.method === "POST" ? body : undefined,
      }),
    );
    res.statusCode = response.status;
    response.headers.forEach((v, k) => res.setHeader(k, v));
    res.end(Buffer.from(await response.arrayBuffer()));
    if (
      response.ok &&
      path === "/api/team" &&
      !["get", "list"].includes(JSON.parse(body).op)
    ) {
      for (const socket of ws.clients)
        if (socket.readyState === 1 && identity(socket.source))
          socket.send("refresh");
    }
  } catch (e) {
    if (!res.headersSent) send(500, "Request failed.");
    else res.end();
  }
});
server.on("upgrade", (req, socket, head) => {
  if (
    req.url !== "/live" ||
    req.headers.host !== host ||
    req.headers.origin !== origin ||
    !identity(req)
  )
    return socket.destroy();
  ws.handleUpgrade(req, socket, head, (client) => {
    client.source = req;
    const who = identity(req);
    client.brUser = who.user;
    client.brToken = who.token;
    const timeout = setTimeout(
      () => client.close(4001),
      Math.max(0, who.expires - Date.now()),
    );
    client.on("close", () => clearTimeout(timeout));
  });
});
server.listen(port, "127.0.0.1", () =>
  console.log(
    "BriefReady is running at " +
      origin +
      "\nUse a second browser profile for the other account. Press Ctrl+C to stop.",
  ),
);
