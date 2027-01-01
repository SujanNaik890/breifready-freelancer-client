import { analyze, detect, langs } from "./engine";
type Input = Record<string, any>;
type Store = { prepare: (query: string) => any };
type Member = {
  user: string;
  handle: string;
  name: string;
  available: number;
  prefs: string;
  skills: string;
};
const uuid = () => crypto.randomUUID();
const account = (m: Member) => JSON.parse(m.prefs);
const publicPerson = (m: Member) => ({
  qualification: m.prefs ? account(m).qualification : "",
  experience: m.prefs ? account(m).experience : "",
  portfolio: m.prefs ? account(m).portfolio : "",
  name: m.name,
  handle: m.handle,
  skills: m.skills,
  available: !!m.available,
});
export class RequestFailure extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
function check(
  ok: unknown,
  message = "You do not have access to this action.",
  status = 403,
): asserts ok {
  if (!ok) throw new RequestFailure(status, message);
}
function field(v: any, max = 120, min = 1) {
  check(
    typeof v === "string" && v.trim().length >= min && v.length <= max,
    "Check required fields and length limits.",
    400,
  );
  return v;
}
const day = (x: string) =>
  /^\d{4}-\d\d-\d\d$/.test(x) &&
  Number.isFinite(+new Date(x)) &&
  new Date(x).toISOString().slice(0, 10) === x;
function scope(input: Input, version: number) {
  const body = field(input.body, 6000),
    name = field(input.name, 90),
    due = field(input.due || "", 10, 0);
  check(!due || day(due), "Choose a valid date.", 400);
  check(
    input.tasks?.length &&
      input.tasks.length <= 100 &&
      Array.isArray(input.tasks),
    "Add between 1 and 100 tasks.",
    400,
  );
  const tasks = input.tasks.map((a: Input) => ({
    title: field(a?.title, 1000),
    state: 0,
  }));
  const rows = analyze(body).map((r, i) => {
    const answer = field(input.rows?.[i]?.answer || "", 2000, 0);
    const status = input.rows?.[i]?.status;
    check(
      ["Confirmed", "Missing", "Unclear", "Conflicting"].includes(status),
      "Review all decisions.",
      400,
    );
    check(
      status !== "Confirmed" || r.quote || answer.trim(),
      "Confirmed decisions need evidence.",
      400,
    );
    return { ...r, answer, status };
  });
  if (due)
    check(
      rows[3].answer === due,
      "The deadline and the deadline answer must agree.",
      400,
    );
  return {
    body,
    name,
    due,
    rows,
    tasks,
    version,
    sourceLanguage: detect(body),
    createdAt: Date.now(),
    approvals: [],
    times: [],
    signatures: [],
    change: "",
  };
}
const paidComplete = (a: Input) => a.tasks.every((t: Input) => t.state === 2);
export async function memberFor(db: Store, user: string) {
  return (await db
    .prepare("SELECT * FROM members WHERE user=?")
    .bind(user)
    .first()) as Member | null;
}
export async function projectAccess(db: Store, user: string, id: string) {
  const viewer = await memberFor(db, user);
  if (!viewer) return null;
  const p = await db
    .prepare("SELECT * FROM shared WHERE id=? AND (client=? OR freelancer=?)")
    .bind(id, viewer.handle, viewer.handle)
    .first();
  if (!p) return null;
  return {
    data: JSON.parse(p.content),
    role: p.client === viewer.handle ? "Client" : "Freelancer",
  };
}
const pendingOffer = (o: Input) => !o.status || o.status === "Pending";
function visible(row: Input, me: string) {
  const client = row.client === me,
    worker = row.freelancer === me;
  const a = JSON.parse(row.content);
  if (client || worker)
    return {
      ...a,
      events: client
        ? a.events
        : a.events.filter((e: Input) => e.by === me || e.by === row.client),
      role: client ? "Client" : "Freelancer",
      rev: row.version,
      client: row.client,
      freelancer: row.freelancer,
      invited: row.invited,
      listing: row.listing,
      offers: client
        ? a.offers
        : a.offers.filter((o: Input) => o.handle === me),
    };
  const offer = a.offers.find((o: Input) => o.handle === me);
  const closed =
    !!row.freelancer || (!row.listing && row.invited !== me) || !!a.cancel;
  check(!closed || offer);
  return {
    id: row.id,
    rev: row.version,
    name: row.title,
    client: row.client,
    role: "Applicant",
    closed,
    listing: closed
      ? "This opportunity is closed."
      : row.listing || "Private invitation",
    invited: row.invited === me,
    offer,
  };
}
export async function teamRequest(db: Store, user: string, b: Input) {
  check(
    b && typeof b === "object" && typeof b.op === "string",
    "Invalid action.",
    400,
  );
  const me = await memberFor(db, user);
  const previous = me && account(me);
  const portal = previous?.portal || b.portal;
  if (b.op === "list" && !me) return { me: null };
  check(
    portal === "Client" ||
      portal === "Freelancer" ||
      (me && !previous.portal && b.op === "list"),
    "Choose a client or freelancer account.",
    400,
  );
  if (previous?.portal && b.portal)
    check(previous.portal === b.portal, "Use your registered portal.");
  const hiring = portal === "Client";
  if (b.op !== "list" && b.op !== "profile")
    check(previous?.portal, "Complete your profile to continue.");
  if (b.op === "profile") {
    const handle = me?.handle || field(b.handle, 30, 3).toLowerCase();
    check(
      /^[a-z0-9_-]+$/.test(handle),
      "Use letters, numbers, underscores or hyphens in your handle.",
      400,
    );
    const name = field(b.name, 60),
      skills = field(b.skills || "", 240, 0);
    const prefs = b.prefs || {};
    for (const k of ["ui", "speak", "read", "audio"])
      check(Object.hasOwn(langs, prefs[k]), "Invalid language", 400);
    const qualification = field(b.qualification || "", 200, hiring ? 0 : 1);
    const experience = field(b.experience || "", 140, 0);
    const portfolio = field(b.portfolio || "", 360, 0);
    if (portfolio)
      check(
        URL.canParse(portfolio) &&
          new URL(portfolio).protocol === "https:" &&
          !new URL(portfolio).username &&
          !new URL(portfolio).password,
        "Enter an HTTPS portfolio link.",
        400,
      );
    if (!hiring) check(skills.trim(), "Add a skill before applying.", 400);
    const settings = JSON.stringify({
      portal,
      qualification,
      experience,
      portfolio,
      ui: prefs.ui,
      speak: prefs.speak,
      read: prefs.read,
      audio: prefs.audio,
      auto: !!prefs.auto,
    });
    if (me) {
      const result = await db
        .prepare(
          "UPDATE members SET name=?,skills=?,available=?,prefs=? WHERE user=? AND prefs=?",
        )
        .bind(
          name,
          skills,
          +(!hiring && !!b.available),
          settings,
          user,
          me.prefs,
        )
        .run();
      check(
        result.meta.changes,
        "Profile changed. Refresh and try again.",
        409,
      );
    } else {
      const r = await db
        .prepare(
          "INSERT OR IGNORE INTO members (user,handle,name,skills,available,prefs) VALUES(?,?,?,?,?,?)",
        )
        .bind(user, handle, name, skills, +(!hiring && !!b.available), settings)
        .run();
      check(r.meta.changes, "Handle taken. Pick another one.", 409);
    }
    return { ok: true };
  }

  check(me, "Create a team profile first.");
  const h = me.handle;
  if (b.op === "list") {
    if (!previous.portal)
      return {
        me: { ...publicPerson(me), prefs: previous },
        people: [],
        projects: [],
      };
    const projects = await db
      .prepare(
        `
      SELECT id,title,updated,client,freelancer,invited,listing,version,
        json_extract(content,'$.cancel') AS closed,
        json_extract(content,'$.progress.percent') AS progress,
        json_extract(content,'$.progress.note') AS lastUpdate,
        json_array_length(content,'$.tasks') AS total,
        json_array_length(content,'$.approvals') AS approvals,
        (SELECT count(*) FROM json_each(content,'$.tasks') WHERE json_extract(value,'$.state')=2) AS approved,
        (SELECT count(*) FROM json_each(content,'$.offers') WHERE coalesce(json_extract(value,'$.status'),'Pending')='Pending') AS pending,
        (SELECT coalesce(json_extract(value,'$.status'),'Pending') FROM json_each(content,'$.offers') WHERE json_extract(value,'$.handle')=?) AS mine,
        (SELECT min(json_extract(value,'$.at')) FROM json_each(content,'$.meetings') WHERE coalesce(json_extract(value,'$.ended'),0)=0) AS meeting
      FROM shared WHERE client=? OR freelancer=? OR
      (?=1 AND (invited=? OR listing IS NOT NULL OR EXISTS
      (SELECT 1 FROM json_each(content,'$.offers') WHERE json_extract(value,'$.handle')=?)))
      ORDER BY updated DESC LIMIT 150`,
      )
      .bind(h, h, h, +!hiring, h, h)
      .all();
    const members = hiring
      ? await db
          .prepare(
            "SELECT * FROM members WHERE available=1 AND handle<>? AND json_extract(prefs,'$.portal')='Freelancer' ORDER BY name LIMIT 150",
          )
          .bind(h)
          .all()
      : { results: [] };
    const ratings = hiring
      ? await db
          .prepare(
            "SELECT freelancer,avg(json_extract(content,'$.rating')) AS stars,count(*) AS n FROM shared WHERE json_extract(content,'$.rating') IS NOT NULL GROUP BY freelancer",
          )
          .all()
      : { results: [] };
    return {
      me: { ...publicPerson(me), prefs: previous },
      people: members.results.map((x: Member) => ({
        ...publicPerson(x),
        rating: ratings.results.find((r: Input) => r.freelancer === x.handle),
      })),
      projects: projects.results.map((p: Input) => {
        const kind =
          p.client === h
            ? "Client"
            : p.freelancer === h
              ? "Freelancer"
              : p.invited === h
                ? "Invitation"
                : "Open";
        const base = {
          kind,
          id: p.id,
          title: p.title,
          updated: p.updated,
          client: p.client,
          invited: p.invited === h,
          mine: p.mine,
          listing: p.listing,
        };
        return ["Client", "Freelancer"].includes(kind)
          ? {
              ...base,
              freelancer: p.freelancer,
              pending: p.client === h ? p.pending : 0,
              closed: p.closed,
              approved: p.approved,
              total: p.total,
              approvals: p.approvals,
              progress: p.progress,
              lastUpdate: p.lastUpdate,
              meeting: p.meeting,
            }
          : base;
      }),
    };
  }
  if (b.op === "new") {
    check(hiring);
    check(
      b.brief && typeof b.brief === "object",
      "Enter a project brief.",
      400,
    );
    const listing = b.listing ? field(b.listing, 1200) : null;
    if (listing) {
      const price = Number(
        String(b.brief.rows?.[2]?.answer || "").replace(/[₹, ]/g, ""),
      );
      check(
        Number.isInteger(price) &&
          price > 0 &&
          price <= 99999999 &&
          day(b.brief.due) &&
          b.brief.due >=
            new Date(Date.now() + 19800000).toISOString().slice(0, 10),
        "Enter a valid budget and upcoming deadline.",
        400,
      );
    }
    const a = {
      ...scope(b.brief, 1),
      id: uuid(),
      history: [],
      offers: [],
      messages: [],
      events: [],
      files: [],
      meetings: [],
      cancel: false,
    };
    await db
      .prepare(
        "INSERT INTO shared (id,client,title,version,updated,content,listing) VALUES(?,?,?,1,?,?,?)",
      )
      .bind(a.id, h, a.name, Date.now(), JSON.stringify(a), listing)
      .run();
    return { id: a.id };
  }
  const id = field(b.id, 50);
  const row = await db
    .prepare("SELECT * FROM shared WHERE id=?")
    .bind(id)
    .first();
  check(row, "Project not found.", 404);
  const client = h === row.client,
    worker = h === row.freelancer,
    member = client || worker;
  const role = client ? "Client" : "Freelancer";
  const liveListing = (row.invited === h || row.listing) && !row.freelancer;
  check(
    member ||
      (!hiring &&
        (liveListing ||
          JSON.parse(row.content).offers.some((v: Input) => v.handle === h))),
  );
  if (b.op === "get")
    return row.version === Number(b.rev)
      ? { unchanged: true }
      : visible(row, h);
  const a = JSON.parse(row.content),
    now = Date.now(),
    op = b.op;
  if (
    op === "message" &&
    member &&
    a.messages.some((m: Input) => m.sender === role && m.id === b.key)
  )
    return visible(row, h);
  if (op === "pay" && client && a.receipt) return visible(row, h);
  check(
    b.rev === row.version,
    "Updated by another participant. Review the latest version and retry.",
    409,
  );
  check(!a.cancel, "This project is closed.", 409);
  if (!member) {
    check(!hiring && liveListing);
    if (op === "withdraw") {
      const own = a.offers.find((x: Input) => x.handle === h);
      check(own && pendingOffer(own), "This proposal is already closed.", 409);
      own.status = "Withdrawn";
      own.decidedAt = now;
    } else {
      check(op === "offer");
      check(a.offers.length < 150, "This listing is full.", 409);
      check(
        !a.offers.some((x: Input) => x.handle === h),
        "You already submitted a proposal.",
        409,
      );
      check(
        Number.isInteger(b.price) &&
          b.price > 0 &&
          b.price <= 99999999 &&
          day(b.due) &&
          b.due >= new Date(now + 19800000).toISOString().slice(0, 10),
        "Enter a valid price and delivery date.",
        400,
      );
      const rating = await db
        .prepare(
          "SELECT avg(json_extract(content,'$.rating')) AS stars,count(*) AS n FROM shared WHERE freelancer=? AND json_extract(content,'$.rating') IS NOT NULL",
        )
        .bind(h)
        .first();
      a.offers.push({
        candidate: { ...publicPerson(me), rating },
        status: "Pending",
        handle: h,
        price: b.price,
        due: b.due,
        note: field(b.note, 800),
        at: now,
      });
    }
  } else
    switch (op) {
      case "invite": {
        check(client && !row.freelancer && !row.listing && !row.invited);
        const target = field(b.handle, 30);
        check(
          target !== h &&
            (await db
              .prepare(
                "SELECT 1 FROM members WHERE handle=? AND available=1 AND json_extract(prefs,'$.portal')='Freelancer'",
              )
              .bind(target)
              .first()),
          "Choose an available freelancer.",
          400,
        );
        row.invited = target;
        row.listing = null;
        for (const o of a.offers) if (pendingOffer(o)) o.status = "Closed";
        break;
      }
      case "post":
        check(client && !row.freelancer && !row.invited && !row.listing);
        row.listing = field(b.text, 1200);
        row.invited = null;
        break;
      case "unlist":
        check(client && !row.freelancer);
        row.listing = null;
        row.invited = null;
        for (const o of a.offers) if (pendingOffer(o)) o.status = "Closed";
        break;
      case "reject": {
        check(client && !row.freelancer);
        const o = a.offers.find((v: Input) => v.handle === b.handle);
        check(o && pendingOffer(o), "This proposal is no longer pending.", 409);
        o.status = "Rejected";
        o.decidedAt = now;
        o.reason = field(b.reason || "", 300, 0);
        break;
      }
      case "accept": {
        check(client && !row.freelancer);
        const offer = a.offers.find((v: Input) => v.handle === b.handle);
        check(
          offer && pendingOffer(offer),
          "This proposal is no longer pending.",
          409,
        );
        check(
          offer.due >= new Date(now + 19800000).toISOString().slice(0, 10),
          "This proposal has expired. Request a new quote.",
          409,
        );
        for (const o of a.offers)
          if (pendingOffer(o)) {
            o.status = o === offer ? "Accepted" : "Not selected";
            o.decidedAt = now;
          }
        row.freelancer = offer.handle;
        row.invited = null;
        row.listing = null;
        a.offer = offer;
        a.change = "Review the accepted offer in the brief before approving.";
        break;
      }
      case "cancel":
        check(client && !a.receipt);
        for (const o of a.offers) if (pendingOffer(o)) o.status = "Closed";
        a.cancel = true;
        row.invited = null;
        row.listing = null;
        break;
      case "revise": {
        check(
          !a.receipt && b.brief?.version === a.version + 1,
          "Start from the latest unpaid version.",
          409,
        );
        const {
          body,
          name,
          rows,
          due,
          version,
          tasks,
          times,
          approvals,
          signatures,
          createdAt,
          change,
        } = a;
        a.history.push({
          body,
          name,
          rows,
          due,
          version,
          tasks,
          times,
          approvals,
          signatures,
          createdAt,
          change,
          offer: a.offer,
        });
        a.progress = null;
        Object.assign(a, scope(b.brief, version + 1));
        if (a.offer) {
          const price = Number(String(a.rows[2].answer).replace(/[₹, ]/g, ""));
          check(
            a.due && Number.isInteger(price) && price > 0 && price <= 99999999,
            "Enter a delivery date and an INR amount such as ₹30000 in the budget answer.",
            400,
          );
          a.rows[2].answer = "₹" + price;
          a.offer = { ...a.offer, price, due: a.due };
        }
        break;
      }
      case "request":
        check(!a.receipt);
        a.change = field(b.text, 1000);
        break;
      case "approve":
        check(
          row.freelancer &&
            !a.change &&
            b.version === a.version &&
            a.approvals.length === (client ? 1 : 0),
          "The freelancer approves first. Pending changes require a new version.",
          409,
        );
        check(
          a.rows.every((r: Input) => r.status === "Confirmed"),
          "Resolve all open decisions.",
          400,
        );
        check(
          !a.offer ||
            (a.due === a.offer.due && a.rows[2].answer === "₹" + a.offer.price),
          "Include the selected price and date in a revision.",
          409,
        );
        a.approvals.push(role);
        a.times.push(now);
        a.signatures.push({ role, handle: h, at: now, version: a.version });
        break;
      case "progress": {
        check(worker && !a.receipt && !paidComplete(a));
        check(
          Number.isInteger(b.percent) && b.percent >= 0 && b.percent <= 100,
          "Enter 0 to 100 percent.",
          400,
        );
        a.progress = {
          percent: b.percent,
          note: field(b.note, 500),
          at: now,
          version: a.version,
        };
        a.updates = [a.progress, ...(a.updates || [])].slice(0, 100);
        break;
      }
      case "task": {
        check(
          a.approvals.length === 2 && !a.change && Number.isInteger(b.index),
        );
        const task = a.tasks[b.index];
        check(
          task &&
            ((worker && task.state === 0 && b.state === 1) ||
              (client && task.state === 1 && [0, 2].includes(b.state))),
        );
        task.state = b.state;
        task.note = field(b.note || "", 400, 0);
        task.at = now;
        break;
      }
      case "message": {
        const text = field(b.text || "", 2000, b.voice ? 0 : 1);
        const voice = b.voice ? field(b.voice, 36) : null;
        if (voice) check(/^[a-f0-9-]{36}$/.test(voice));
        a.messages.push({
          id: field(b.key, 48),
          text,
          voice,
          sender: role,
          handle: h,
          at: now,
          lang: detect(text),
          read: false,
        });
        break;
      }
      case "read":
        for (const msg of a.messages)
          if (msg.sender !== role && !msg.read) msg.read = now;
        break;
      case "correct": {
        const m = a.messages.find((x: Input) => x.id === b.key);
        check(m && Object.hasOwn(langs, b.lang));
        m.corrections = { ...m.corrections, [b.lang]: field(b.text, 2000) };
        break;
      }
      case "file":
        check(/^[a-f0-9-]{36}$/.test(b.key));
        a.files.push({ id: b.key, name: field(b.name, 240), by: h, at: now });
        break;
      case "meet":
        check(row.freelancer);
        check(
          /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(b.at) &&
            Number.isFinite(+new Date(b.at)),
          "Select a time.",
          400,
        );
        check(
          day(b.at.slice(0, 10)) &&
            +new Date(b.at + ":00+05:30") >= now - 120000,
          "Pick a current or upcoming time in IST.",
          400,
        );
        check(
          !a.meetings.some((v: Input) => !v.ended && v.at === b.at),
          "A meeting already exists at this time.",
          409,
        );
        a.meetings.push({
          host: h,
          id: uuid(),
          at: b.at,
          name: field(b.name, 80),
          consent: {},
        });
        break;
      case "endMeeting": {
        const mt = a.meetings.find((v: Input) => v.id === b.meeting);
        check(mt && !mt.ended && row.freelancer);
        mt.ended = true;
        mt.notes = [];
        mt.consent = {};
        break;
      }
      case "consent":
      case "notes": {
        const m = a.meetings.find((x: Input) => x.id === b.meeting);
        check(m && !m.ended && row.freelancer);
        if (op === "consent") {
          m.consent[role] = b.agree === true ? now : 0;
          break;
        }
        check(
          ["Client", "Freelancer"].every((k) => m.consent[k] > now - 3600000),
          "Both participants must consent within the last hour.",
          409,
        );
        check(
          Array.isArray(b.notes) && b.notes.length > 0 && b.notes.length <= 300,
          "Invalid notes.",
          400,
        );
        m.notes = b.notes.map((n: Input) => ({
          text: field(n?.text, 600),
          type: field(n.type, 30),
          role: field(n.role, 16),
        }));
        m.ended = true;
        m.consent = {};
        break;
      }
      case "pay":
        check(
          client &&
            a.approvals.length === 2 &&
            !a.change &&
            paidComplete(a) &&
            a.offer,
        );
        a.receipt = {
          id: uuid(),
          amount: a.offer.price,
          at: now,
          mode: "Sandbox only",
        };
        break;
      case "rate":
        check(
          client &&
            a.receipt &&
            !a.rating &&
            Number.isInteger(b.rating) &&
            b.rating >= 1 &&
            b.rating <= 5,
        );
        a.rating = b.rating;
        break;
      default:
        throw new RequestFailure(400, "Unknown project action.");
    }
  if (!["read", "consent"].includes(op))
    a.events = [{ by: h, op, at: now, version: a.version }, ...a.events].slice(
      0,
      100,
    );
  const raw = JSON.stringify(a);
  check(
    new TextEncoder().encode(raw).length <= 1200000,
    "Project size limit reached. Export and start a new project.",
    413,
  );
  const result = await db
    .prepare(
      "UPDATE shared SET title=?,freelancer=?,listing=?,invited=?,updated=?,version=version+1,content=? WHERE id=? AND version=?",
    )
    .bind(
      a.name,
      row.freelancer,
      row.listing,
      row.invited,
      now,
      raw,
      id,
      row.version,
    )
    .run();
  check(result.meta.changes, "Concurrent update. Refresh and retry.", 409);
  return visible({ ...row, content: raw, version: row.version + 1 }, h);
}
