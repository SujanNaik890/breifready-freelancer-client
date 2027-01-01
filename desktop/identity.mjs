import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { Secret, TOTP } from "otpauth";
import QRCode from "qrcode";
const digest = promisify(scrypt);
const secretHash = (s) => createHash("sha256").update(s).digest();
const random = () => randomBytes(24).toString("hex");
const valid = (x) => typeof x === "string" && x.length >= 12 && x.length <= 120;
const roles = ["Client", "Freelancer"];
export function identityService(sql, sessions, ws) {
  sql.exec(
    "CREATE TABLE IF NOT EXISTS verification(id TEXT PRIMARY KEY,role TEXT NOT NULL,secret TEXT NOT NULL,last INTEGER NOT NULL,recovery BLOB NOT NULL,revision INTEGER NOT NULL DEFAULT 1)",
  );
  const attempts = new Map(),
    pending = new Map();
  const remove = (user) => {
    for (const [token, s] of sessions)
      if (s.user === user) sessions.delete(token);
    for (const s of ws.clients)
      if (s.brUser === user) s.close(4001, "Sign in again");
    for (const [k, item] of pending) if (item.user === user) pending.delete(k);
  };
  setInterval(() => {
    const now = Date.now();
    for (const [k, x] of pending) if (x.until < now) pending.delete(k);
    for (const [k, x] of sessions) if (x.expires < now) sessions.delete(k);
    for (const [k, x] of attempts) if (x.until < now) attempts.delete(k);
  }, 60000).unref();
  let running = 0;
  return async (path, b, session, res, send) => {
    const reply = (status, body) =>
      send(status, JSON.stringify(body), "application/json");
    const fail = (
      message = "Check the account, portal and verification details.",
      status = 401,
    ) => reply(status, { message });
    const { user, password, role, code, newPassword } = b || {};
    if (
      typeof user !== "string" ||
      !/^[a-z0-9_-]{3,30}$/.test(user) ||
      !roles.includes(role)
    )
      return fail(
        "Use 3–30 letters, digits, underscores or hyphens and select a portal.",
        400,
      );
    const now = Date.now();
    for (const [key, limit] of [
      [user, 10],
      ["*global", 65],
    ]) {
      let f = attempts.get(key);
      if (!f || f.until < now)
        attempts.set(key, (f = { n: 0, until: now + 60000 }));
      if (++f.n > limit || running >= 4)
        return fail("Too many attempts. Try again in one minute.", 429);
    }
    const account = () =>
      sql
        .prepare(
          "SELECT a.*,v.role,v.secret,v.last,v.recovery,v.revision FROM accounts a LEFT JOIN verification v ON a.id=v.id WHERE a.id=?",
        )
        .get(user);
    const row = account();
    function open() {
      attempts.delete(user);
      const token = randomBytes(32).toString("hex");
      if (session) sessions.delete(session.token);
      sessions.set(token, {
        token,
        user,
        role,
        expires: Date.now() + 8 * 3600000,
      });
      res.setHeader(
        "Set-Cookie",
        "br_session=" +
          token +
          "; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800",
      );
    }
    function step(secret) {
      if (typeof code !== "string" || !/^\d{6}$/.test(code)) return -1;
      const timestamp = Date.now();
      const delta = new TOTP({ secret }).validate({
        token: code,
        timestamp,
        window: 1,
      });
      return delta === null ? -1 : Math.floor(timestamp / 30000) + delta;
    }
    running++;
    try {
      if (path === "/verify") {
        const item = pending.get(b.ticket);
        if (
          !item ||
          item.user !== user ||
          item.role !== role ||
          item.until < Date.now()
        )
          return fail("Setup expired. Start again.", 410);
        if (++item.tries > 5) {
          pending.delete(b.ticket);
          return fail("Restart setup after too many attempts.", 429);
        }
        const stamp = step(item.secret);
        if (stamp < 0)
          return fail(
            "Enter the latest six-digit code from your authenticator.",
          );
        if (row?.secret || !!row !== item.legacy)
          return fail("This login is already registered.", 409);
        const recovery = random();
        sql.exec("BEGIN IMMEDIATE");
        try {
          if (!row)
            sql
              .prepare("INSERT INTO accounts VALUES(?,?,?)")
              .run(user, item.salt, item.hash);
          sql
            .prepare(
              "INSERT INTO verification(id,role,secret,last,recovery) VALUES(?,?,?,?,?)",
            )
            .run(user, role, item.secret, stamp, secretHash(recovery));
          sql.exec("COMMIT");
        } catch (e) {
          sql.exec("ROLLBACK");
          throw e;
        }
        remove(user);
        open();
        return reply(200, { recovery });
      }
      if (path === "/reset" || path === "/change") {
        if (!valid(newPassword) || newPassword !== b.confirm)
          return fail("Use matching passwords of 12–120 characters.", 400);
        if (path === "/change") {
          if (
            !session ||
            session.user !== user ||
            session.role !== role ||
            !row ||
            typeof password !== "string" ||
            password.length > 120 ||
            !timingSafeEqual(row.hash, await digest(password, row.salt, 64))
          )
            return fail("Check your current password.");
        } else {
          if (
            typeof b.recovery !== "string" ||
            !row?.recovery ||
            role !== row.role ||
            !timingSafeEqual(secretHash(b.recovery.trim()), row.recovery)
          )
            return fail("Check your username, portal and recovery key.");
        }
        if (timingSafeEqual(row.hash, await digest(newPassword, row.salt, 64)))
          return fail("Choose a different password.", 400);
        const salt = randomBytes(16),
          hash = await digest(newPassword, salt, 64),
          recovery = random();
        if (account()?.revision !== row.revision)
          return fail("Credentials have changed. Sign in again.", 409);
        sql.exec("BEGIN IMMEDIATE");
        try {
          sql
            .prepare("UPDATE accounts SET salt=?,hash=? WHERE id=?")
            .run(salt, hash, user);
          sql
            .prepare(
              "UPDATE verification SET recovery=?,revision=revision+1 WHERE id=?",
            )
            .run(secretHash(recovery), user);
          sql.exec("COMMIT");
        } catch (e) {
          sql.exec("ROLLBACK");
          throw e;
        }
        remove(user);
        return reply(200, { recovery, reset: true });
      }
      if (
        typeof password !== "string" ||
        password.length < 10 ||
        password.length > 120
      )
        return fail("Check your password length.", 400);
      const salt = row?.salt || randomBytes(16);
      const hash = await digest(password, salt, 64);
      if (path === "/register") {
        if (row)
          return fail(
            "Login unavailable. Sign in or use a different username.",
            409,
          );
        if (!valid(password) || password !== b.confirm)
          return fail("Use matching passwords of 12–120 characters.", 400);
      } else if (!row || !timingSafeEqual(row.hash, hash)) return fail();
      if (row?.secret) {
        if (role !== row.role) return fail();
        if (!code) return reply(200, { challenge: true });
        const last = step(row.secret);
        if (
          last < 0 ||
          !sql
            .prepare(
              "UPDATE verification SET last=? WHERE id=? AND revision=? AND last<?",
            )
            .run(last, user, row.revision, last).changes
        )
          return fail(
            "Enter a fresh six-digit code. If you just used it, wait for the next one.",
          );
        open();
        return reply(200, { ok: true });
      }
      if (pending.size >= 100)
        return fail("Try again when other setups expire.", 429);
      const ticket = random(),
        secret = new Secret({ size: 20 }).base32;
      const totp = new TOTP({ issuer: "BriefReady", label: user, secret });
      const qr = await QRCode.toDataURL(totp.toString(), {
        width: 220,
        margin: 2,
      });
      pending.set(ticket, {
        user,
        role,
        secret,
        salt,
        hash,
        legacy: !!row,
        until: Date.now() + 600000,
        tries: 0,
      });
      return reply(200, { ticket, qr, secret });
    } finally {
      running--;
    }
  };
}
