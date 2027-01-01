import { TOTP } from "otpauth";
import { WebSocket } from "ws";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
const folder = mkdtempSync(join(tmpdir(), "br-test-"));
const port = String(25000 + Math.floor(Math.random() * 20000));
const origin = "http://127.0.0.1:" + port;
const launch = () =>
  spawn(
    process.execPath,
    [fileURLToPath(new URL("./server.cjs", import.meta.url))],
    {
      stdio: ["ignore", "pipe", "inherit"],
      env: {
        ...process.env,
        BRIEFREADY_HOME: folder,
        PORT: port,
        BR_TRANSLATOR_KEY: "",
        BR_STUN_URL: "",
        BR_TURN_URL: "turn:relay.example.org:3478",
        BR_TURN_SECRET: randomUUID(),
      },
    },
  );
let server = launch();
let total = 0;
async function req(cookie, path, body, expect = 200, binary = false) {
  const r = await fetch(origin + path, {
    method: body !== undefined ? "POST" : "GET",
    headers: {
      origin,
      cookie,
      "content-type": binary ? "application/octet-stream" : "application/json",
    },
    body: binary ? body : JSON.stringify(body),
  });
  total++;
  const raw = await r.text();
  assert.equal(
    r.status,
    expect,
    path + " " + body?.op + " " + raw.slice(0, 180),
  );
  if (r.headers.get("set-cookie") && path !== "/logout")
    return {
      ...JSON.parse(raw),
      cookie: r.headers.get("set-cookie").split(";")[0],
    };
  return r.headers.get("content-type")?.includes("json")
    ? JSON.parse(raw)
    : raw;
}
const api = (c, b, s) => req(c, "/api/team", b, s);
try {
  await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit").then(() => {
      throw Error("Server stopped");
    }),
  ]);
  assert.ok((await req("", "/")).includes("client.js"));
  await api("", { op: "list" }, 401);
  const users = [],
    identities = [];
  const future = (days) =>
    new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
  for (const path of ["/client", "/freelancer", "/meeting-test"])
    assert.match(await req("", path), /client.js/);
  await req(
    "",
    "/register",
    { user: "bad", role: "Client", password: "bad", confirm: "bad" },
    400,
  );
  for (const user of ["client", "developer", "observer"]) {
    const role = user === "client" ? "Client" : "Freelancer";
    const password = randomUUID();
    const creds = { user, password, role };
    const setup = await req("", "/register", { ...creds, confirm: password });
    assert.ok(setup.qr.startsWith("data:image/png;base64,"));
    await req(
      "",
      "/verify",
      { role, user, ticket: setup.ticket, code: "bad" },
      401,
    );
    const otp = new TOTP({ secret: setup.secret });
    const challenge = {
      role,
      user,
      ticket: setup.ticket,
      code: otp.generate(),
    };
    const { cookie: c, recovery } = await req("", "/verify", challenge);
    identities.push({ ...creds, recovery, otp });
    await req("", "/verify", challenge, 410);
    await req("", "/login", { ...creds, code: challenge.code }, 401);
    await api(
      c,
      { op: "profile", portal: role === "Client" ? "Freelancer" : "Client" },
      403,
    );
    assert.equal((await req(c, "/session")).role, role);
    await api(c, {
      op: "profile",
      name: user,
      handle: user,
      available: true,
      portal: role,
      qualification: "B.Tech CSE",
      skills: "Java",
      prefs: { ui: "en", speak: "kn", read: "te", audio: "en", auto: true },
    });
    users.push(c);
  }
  const [a, b, c] = users;
  const feed = new WebSocket(origin.replace("http", "ws") + "/live", {
    origin,
    headers: { cookie: b },
  });
  await once(feed, "open");
  assert.equal((await api(a, { op: "list" })).people.length, 2);
  const body =
    "ನನಗೆ ನನ್ನ ಅಂಗಡಿಗಾಗಿ ಒಂದು ವೆಬ್‌ಸೈಟ್ ಬೇಕು. ಅದರಲ್ಲಿ ಆನ್‌ಲೈನ್ ಪಾವತಿ ಇರಬೇಕು. ನನ್ನ ಬಜೆಟ್ 30,000 ರೂಪಾಯಿ. ಬೇಗ ಮುಗಿಸಬೇಕು.";
  const brief = {
    body,
    name: "Shop",
    due: future(50),
    tasks: [{ title: "Shop website" }],
    rows: [
      "Shop",
      "Payments",
      "₹30000",
      future(50),
      "Five pages",
      "Freelancer",
      "Client",
      "All tests pass",
    ].map((answer) => ({ status: "Confirmed", answer })),
  };
  const { id } = await api(a, { op: "new", brief });
  let p = await api(a, { op: "get", id });
  async function action(c, op, data = {}, status = 200) {
    const res = await api(c, { id, op, rev: p.rev, ...data }, status);
    if (status === 200) p = res;
    return res;
  }
  await action(c, "get", { rev: -1 }, 403);
  const received = once(feed, "message", { signal: AbortSignal.timeout(4000) });
  await action(a, "invite", { handle: "developer" });
  assert.equal(String((await received)[0]), "refresh");
  feed.close();
  let applicant = await api(b, { id, op: "get" });
  assert.ok(!applicant.body && !applicant.rows);
  await action(b, "offer", {
    price: 30000,
    due: future(55),
    note: "Two rounds of review",
  });
  await action(a, "accept", { handle: "developer" });
  await action(a, "progress", { percent: 40, note: "Unauthorized" }, 403);
  await action(b, "progress", { percent: 101, note: "Too much" }, 400);
  await action(b, "progress", { percent: 37, note: "Prototype ready" });
  assert.equal((await api(a, { op: "list" })).projects[0].progress, 37);
  assert.equal(
    (await api(a, { op: "get", id })).progress.note,
    "Prototype ready",
  );
  await action(a, "approve", { version: 1 }, 409);
  await action(b, "message", {
    key: "clarify",
    text: "మీకు ఎన్ని పేజీలు కావాలి?",
  });
  await action(b, "message", {
    key: "clarify",
    text: "మీకు ఎన్ని పేజీలు కావాలి?",
  });
  assert.equal(p.messages.length, 1);
  assert.equal(p.messages[0].lang, "te");
  await action(a, "read");
  await action(a, "message", { key: "answer", text: "ಐದು ಪುಟಗಳು" });
  assert.equal(p.messages[1].lang, "kn");
  const stale = p.rev;
  brief.version = 2;
  brief.due = brief.rows[3].answer = future(55);
  await action(a, "revise", { brief });
  await action(b, "approve", { version: 2, rev: stale }, 409);
  await action(b, "approve", { version: 2 });
  await action(b, "approve", { version: 2 }, 409);
  await action(a, "approve", { version: 2 });
  assert.equal(p.signatures.length, 2);
  await action(a, "task", { index: 0, state: 1 }, 403);
  await action(b, "task", { index: 0, state: 1 });
  await action(a, "task", {
    index: 0,
    state: 0,
    note: "Please check on mobile",
  });
  await action(b, "task", { index: 0, state: 1 });
  await action(a, "task", { index: 0, state: 2 });
  const path = "/api/files?team=" + id;
  const uploaded = await req(b, path, "hello", 200, true);
  assert.equal(await req(a, path + "&id=" + uploaded.id), "hello");
  await req(c, path + "&id=" + uploaded.id, undefined, 403);
  await action(a, "meet", { name: "Final review", at: future(20) + "T14:30" });
  const meeting = p.meetings[0].id;
  const config = "/api/meeting?team=" + id + "&id=" + meeting;
  const settings = await req(a, config);
  assert.equal(settings.iceServers.length, 1);
  assert.ok(settings.iceServers[0].credential);
  assert.equal(settings.translator, false);
  await req(c, config, undefined, 403);
  await req(b, config, { text: "Hello", from: "en", to: "kn" }, 503);
  const signal = "/api/room?team=" + id + "&id=" + meeting + "-offer";
  await req(a, signal, { token: "demo" });
  assert.equal((await req(b, signal)).token, "demo");
  await req(c, signal, undefined, 403);
  await req(b, signal, { token: "demo" }, 403);
  const personal = "/api/room?id=" + randomUUID() + "-offer";
  await req(a, personal, { token: "test-one" });
  assert.equal(await req(b, personal), null);
  await req(b, personal, { token: "test-two" });
  assert.equal((await req(a, personal)).token, "test-one");
  assert.equal((await req(b, personal)).token, "test-two");
  const reply = signal.replace(/-offer$/, "-answer");
  await req(b, reply, { token: "demo-answer" });
  assert.equal((await req(a, reply)).token, "demo-answer");
  await req(a, reply, { token: "bad" }, 403);
  await req(c, reply, undefined, 403);
  const notes = [
    {
      text: "We also need an Android app.",
      type: "Scope change",
      role: "Client",
    },
  ];
  await action(a, "notes", { meeting, notes }, 409);
  await action(a, "consent", { meeting, agree: true });
  await action(b, "consent", { meeting, agree: true });
  await action(a, "notes", { meeting, notes });
  assert.equal(p.version, 2);
  await req(a, config, undefined, 403);
  await req(b, signal, undefined, 403);
  await action(a, "consent", { meeting, agree: true }, 403);
  await action(b, "request", { text: notes[0].text });
  await action(a, "pay", {}, 403);
  brief.version = 3;
  brief.tasks.push({ title: "Android app" });
  await action(a, "revise", { brief });
  assert.equal(p.approvals.length, 0);
  assert.equal(p.history.at(-1).approvals.length, 2);
  await action(b, "approve", { version: 3 });
  await action(a, "approve", { version: 3 });
  for (const index of [0, 1]) {
    await action(b, "task", { index, state: 1 });
    await action(a, "task", { index, state: 2 });
  }
  await action(b, "pay", {}, 403);
  await action(a, "pay");
  const receipt = p.receipt.id;
  await action(a, "pay");
  assert.equal(p.receipt.id, receipt);
  await action(a, "rate", { rating: 5 });
  await action(a, "rate", { rating: 2 }, 403);
  assert.equal((await api(c, { op: "list" })).projects.length, 0);
  const old = await api(a, { op: "get", id });
  const result = await Promise.all(
    [a, b].map(async (cookie, index) => {
      const r = await fetch(origin + "/api/team", {
        method: "POST",
        headers: { "Content-Type": "application/json", origin, cookie },
        body: JSON.stringify({
          op: "message",
          text: "Hello",
          key: "test-" + index,
          id,
          rev: old.rev,
        }),
      });
      await r.text();
      return r.status;
    }),
  );
  assert.deepEqual(result.sort(), [200, 409]);
  const posted = await api(a, { op: "new", brief });
  const listed = await api(a, {
    op: "post",
    id: posted.id,
    rev: 1,
    text: "Design an online store",
  });
  const view = await api(c, { op: "get", id: posted.id });
  assert.equal(view.listing, "Design an online store");
  assert.ok(!view.body && !view.messages);
  await api(a, { op: "unlist", id: posted.id, rev: listed.rev });
  await api(c, { op: "get", id: posted.id }, 403);
  await api(b, { op: "new", brief }, 403);
  const open = await api(a, { op: "new", brief, listing: "Build a site" });
  const own = (actor, op, data = {}, status = 200) =>
    api(actor, { id: open.id, op, ...data }, status);
  const quote = { price: 25000, due: future(35), note: "Private quotation" };
  await own(c, "offer", { ...quote, price: -1, rev: 1 }, 400);
  await own(c, "offer", { ...quote, rev: 1 });
  const other = await own(b, "get");
  assert.ok(!JSON.stringify(other).includes("Private quotation"));
  await own(b, "offer", { ...quote, price: 30000, rev: 2 });
  const compare = await own(a, "get");
  assert.equal(compare.offers[0].candidate.qualification, "B.Tech CSE");
  assert.deepEqual(
    compare.offers.map((o) => o.price),
    [25000, 30000],
  );
  await own(c, "reject", { rev: 3, handle: "developer" }, 403);
  await own(a, "reject", {
    rev: 3,
    handle: "observer",
    reason: "Budget changed",
  });
  await own(a, "accept", { rev: 4, handle: "observer" }, 409);
  await own(a, "accept", { rev: 4, handle: "developer" });
  const declined = await own(c, "get");
  assert.ok(declined.closed && !declined.messages && !declined.tasks);
  assert.equal(declined.offer.reason, "Budget changed");
  assert.ok(!JSON.stringify(await own(b, "get")).includes("Budget changed"));
  await own(c, "message", { rev: 5, text: "Hi", key: "x" }, 403);
  await own(b, "meet", { rev: 5, at: future(1) + "T00:30", name: "Show work" });
  assert.equal((await own(a, "get")).meetings[0].host, "developer");
  const active = await api(a, { op: "new", brief, listing: "New task" });
  await api(c, { op: "offer", id: active.id, rev: 1, ...quote });
  await api(c, { op: "withdraw", id: active.id, rev: 2 });
  await api(
    a,
    { op: "accept", id: active.id, rev: 3, handle: "observer" },
    409,
  );
  await api(a, { op: "new", brief: { ...brief, tasks: [null] } }, 400);
  await api(
    a,
    { op: "new", brief: { ...brief, due: "2019-01-01" }, listing: "Expired" },
    400,
  );
  await api(
    a,
    { op: "new", brief: { ...brief, rows: [] }, listing: "No budget" },
    400,
  );
  const race = await api(a, {
    op: "new",
    brief,
    listing: "Race for assignment",
  });
  await api(c, { op: "offer", id: race.id, rev: 1, ...quote });
  await api(b, { op: "offer", id: race.id, rev: 2, ...quote });
  const hits = await Promise.all(
    ["observer", "developer"].map(async (handle) => {
      const r = await fetch(origin + "/api/team", {
        method: "POST",
        headers: { origin, "content-type": "application/json", cookie: a },
        body: JSON.stringify({ op: "accept", id: race.id, rev: 3, handle }),
      });
      total++;
      await r.text();
      return r.status;
    }),
  );
  assert.deepEqual(hits.sort(), [200, 409]);
  const winner = await api(a, { op: "get", id: race.id });
  assert.equal(winner.offers.filter((o) => o.status === "Accepted").length, 1);
  const loser = winner.freelancer === "developer" ? c : b;
  assert.equal(
    (await api(loser, { op: "get", id: race.id })).offer.status,
    "Not selected",
  );
  await api(
    loser,
    { op: "progress", id: race.id, rev: 4, percent: 30, note: "Test" },
    403,
  );
  const burstStart = performance.now();
  const burst = await Promise.all(
    Array.from({ length: 40 }, () =>
      api(a, { op: "get", id: race.id, rev: 4 }),
    ),
  );
  assert.ok(burst.every((x) => x.unchanged));
  console.log(
    "40 parallel revalidation requests passed in " +
      Math.round(performance.now() - burstStart) +
      " ms on loopback.",
  );
  const { user, role, password, recovery, otp } = identities[2];
  const fresh = randomUUID();
  const reset = { user, role, recovery, newPassword: fresh, confirm: fresh };
  await req("", "/reset", { ...reset, recovery: "wrong" }, 401);
  await req("", "/reset", { ...reset, confirm: "mismatch" }, 400);
  const updated = await req("", "/reset", reset);
  assert.notEqual(updated.recovery, recovery);
  await api(c, { op: "list" }, 401);
  await req("", "/reset", reset, 401);
  await req("", "/login", { user, role, password }, 401);
  const resetLogin = await req("", "/login", {
    user,
    role,
    password: fresh,
    code: otp.generate({ timestamp: Date.now() + 30000 }),
  });
  assert.equal((await req(resetLogin.cookie, "/session")).user, user);
  for (let i = 0; i < 10; i++)
    await req("", "/reset", { ...reset, user: "ratecheck" }, 401);
  await req("", "/reset", { ...reset, user: "ratecheck" }, 429);
  const login = identities[1];
  await req("", "/login", { ...login, role: "Client" }, 401);
  const replacement = randomUUID();
  await req(b, "/change", {
    user: login.user,
    role,
    password: login.password,
    newPassword: replacement,
    confirm: replacement,
  });
  await api(b, { op: "list" }, 401);
  assert.ok(
    (await req("", "/login", { user: login.user, role, password: replacement }))
      .challenge,
  );
  const signed = await req("", "/login", {
    user: login.user,
    role,
    password: replacement,
    code: login.otp.generate({ timestamp: Date.now() + 30000 }),
  });
  assert.equal(
    (await api(signed.cookie, { op: "list" })).me.handle,
    "developer",
  );
  await req(signed.cookie, "/logout", {});
  await api(signed.cookie, { op: "list" }, 401);
  const stopped = once(server, "exit");
  server.kill();
  await stopped;
  server = launch();
  await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit").then(() => {
      throw Error("Restart failed");
    }),
  ]);
  await api(a, { op: "list" }, 401);
  const { cookie: afterRestart } = await req("", "/login", {
    role: "Client",
    user: identities[0].user,
    password: identities[0].password,
    code: identities[0].otp.generate({ timestamp: Date.now() + 30000 }),
  });
  assert.equal(
    (await api(afterRestart, { op: "get", id })).receipt.id,
    receipt,
  );
  assert.equal(await req(afterRestart, path + "&id=" + uploaded.id), "hello");
  const security = await fetch(origin + "/api/team", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: "https://example.invalid",
      cookie: afterRestart,
    },
    body: JSON.stringify({ op: "list" }),
  });
  total++;
  assert.equal(security.status, 403);
  console.log(
    "PASS · " +
      (total + 2) +
      " HTTP checks across three independent accounts including a concurrent edit, plus a WebSocket refresh",
  );
} finally {
  if (server.exitCode === null) {
    server.kill();
    await once(server, "exit");
  }
  rmSync(folder, { force: true, recursive: true });
}
