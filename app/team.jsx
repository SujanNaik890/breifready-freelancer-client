"use client";
import React, { useState, useEffect, useRef, lazy, Suspense } from "react";
import {
  Users,
  Plus,
  FolderClosed,
  MessageSquareText,
  RefreshCw,
  Send,
  Check,
  Video,
  FileText,
  Mic,
  Square,
  Download,
  Upload,
  Settings,
  Volume2,
  Trash2,
} from "lucide-react";
import { langs, labels, pos, questions, score, detect, lookup } from "./engine";
import Model from "./model";
import { Market, Candidate, Compare, Progress, today } from "./market";
import { speakTranslation } from "./translate";
const Call = lazy(() => import("./call"));
const when = (at) =>
  new Date(at).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
const form = (e) => {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget));
};
const server = async (data) => {
  const r = await fetch("/api/team", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(15000),
  });
  const out = await r.json().catch(() => ({}));
  if (r.status === 401) {
    location.reload();
    throw Error("Your session expired. Sign in again.");
  }
  if (!r.ok)
    throw Error(
      out.message ||
        (r.status === 413
          ? "Too much content. Shorten it and retry."
          : "Could not sync. Please retry."),
    );
  return out;
};
const historyChanges = (p, h) => [
  ...["name", "body", "due"]
    .filter((k) => p[k] !== h[k])
    .map((k) => [k, h[k], p[k]]),
  ...p.rows.flatMap((r, i) =>
    r.answer !== h.rows[i].answer || r.status !== h.rows[i].status
      ? [
          [
            labels[i],
            h.rows[i].answer || h.rows[i].status,
            r.answer || r.status,
          ],
        ]
      : [],
  ),
  ...(p.tasks.map((x) => x.title).join("\n") !==
  h.tasks.map((x) => x.title).join("\n")
    ? [
        [
          "Deliverables",
          h.tasks.map((x) => x.title).join(", "),
          p.tasks.map((x) => x.title).join(", "),
        ],
      ]
    : []),
];
const events = {
  progress: "reported progress",
  withdraw: "withdrew a proposal",
  reject: "declined a proposal",
  endMeeting: "closed a meeting",
  accept: "selected a proposal",
  post: "posted the listing",
  offer: "submitted a proposal",
  invite: "invited a freelancer",
  approve: "approved this version",
  message: "sent a message",
  meet: "scheduled a meeting",
  task: "updated a task",
  request: "requested a change",
  revise: "saved a new version",
  file: "shared a file",
  notes: "saved meeting notes",
  rate: "rated delivery",
  pay: "completed the test payment",
  cancel: "closed this project",
  unlist: "withdrew the listing",
  correct: "corrected a translation",
};
export default function Team({
  ctx,
  Analyzer,
  Translated,
  CopyBar,
  Select,
  preference,
  local,
}) {
  const { t, prefs, l, notify, role: portal } = ctx;
  const hiring = portal === "Client";
  const [root, set] = useState(null),
    [p, put] = useState(null),
    [section, page] = useState("Projects"),
    [tab, open] = useState("Brief"),
    [problem, warn] = useState(""),
    [pending, busy] = useState(false),
    [draft, start] = useState(null),
    [chat, write] = useState(""),
    [meeting, join] = useState(null);
  const current = useRef(null),
    lock = useRef(false),
    prefsLoaded = useRef(false),
    stream = useRef(),
    active = useRef(true);
  const me = root?.me;
  function update(next) {
    if (
      next &&
      current.current?.id === next.id &&
      current.current.rev > next.rev
    )
      return;
    current.current = next;
    put(next);
  }
  async function load(id = current.current?.id, force = false) {
    try {
      if (id) {
        const next = await server({
          op: "get",
          id,
          rev: force || current.current?.id !== id ? -1 : current.current?.rev,
        });
        if (
          active.current &&
          !next.unchanged &&
          (force || id === current.current?.id)
        )
          update(next);
      } else {
        const r = await server({ op: "list" });
        if (!active.current) return;
        set(r);
        if (r.me && !prefsLoaded.current) {
          prefsLoaded.current = true;
          preference(r.me.prefs);
        }
      }
      warn("");
    } catch (e) {
      warn(e.message);
    }
  }
  useEffect(() => {
    active.current = true;
    load();
    let reconnect,
      lastSync = Date.now();
    const timer = setInterval(
      () => {
        if (
          !document.hidden &&
          !lock.current &&
          (stream.current?.readyState !== 1 || Date.now() - lastSync > 20000)
        ) {
          lastSync = Date.now();
          load();
        }
      },
      local ? 4000 : 2300,
    );
    const focus = () => load();
    window.addEventListener("focus", focus);
    function connect() {
      const ws = (stream.current = new WebSocket(
        (location.protocol === "https:" ? "wss" : "ws") +
          "://" +
          location.host +
          "/live",
      ));
      ws.onmessage = () => {
        lastSync = Date.now();
        load();
      };
      ws.onopen = () => load();
      ws.onclose = (e) => {
        if (!active.current || stream.current !== ws) return;
        if (e.code === 4001) location.reload();
        else reconnect = setTimeout(connect, 5000);
      };
    }
    if (local && window.WebSocket) connect();
    return () => {
      active.current = false;
      clearInterval(timer);
      clearTimeout(reconnect);
      window.removeEventListener("focus", focus);
      stream.current?.close();
    };
  }, []);
  async function act(op, payload = {}) {
    if (lock.current) {
      notify("Saving, please retry in a moment.");
      return false;
    }
    lock.current = true;
    busy(true);
    try {
      let res;
      try {
        res = await server({ id: p?.id, rev: p?.rev, op, ...payload });
      } catch (e) {
        if (
          op !== "consent" ||
          !/another participant|Concurrent update/.test(e.message)
        )
          throw e;
        const latest = await server({ id: p.id, op: "get" });
        if (latest.id !== current.current?.id) throw e;
        res = await server({ id: p.id, rev: latest.rev, op, ...payload });
      }
      if (op === "profile") {
        prefsLoaded.current = false;
        await load(null);
        page("Projects");
      } else if (op === "new") {
        await load(res.id, true);
        open("Brief");
        page("Project");
      } else if (current.current?.id === res.id) update(res);
      warn("");
      return true;
    } catch (e) {
      notify(e.message);
      await load();
      warn(e.message);
      return false;
    } finally {
      lock.current = false;
      busy(false);
    }
  }
  useEffect(() => {
    if (
      tab === "Messages" &&
      section === "Project" &&
      p?.messages?.some((x) => x.sender !== p.role && !x.read) &&
      !pending
    )
      act("read");
  }, [tab, p?.rev, section]);
  function back() {
    update(null);
    write("");
    join(null);

    page("Projects");
    load(null);
  }
  function edit(original = null) {
    if (
      original?.offer &&
      original.change ===
        "Review the accepted offer in the brief before approving."
    ) {
      original = structuredClone(original);
      original.rows[2].answer = "₹" + original.offer.price;
      original.rows[2].status = "Confirmed";
      original.rows[3].answer = original.due = original.offer.due;
      original.rows[3].status = "Confirmed";
    }
    start(original);
    page("Editor");
  }
  function useAnswer(i, text) {
    const copy = structuredClone(p);
    copy.rows[i].answer = text;
    copy.rows[i].status = "Unclear";
    if (i === 3) copy.due = "";
    edit(copy);
  }
  const translated = (text, always = true, correction) =>
    text ? (
      <Translated
        {...{ text, always, correction }}
        target={prefs.read}
        auto={prefs.auto}
      />
    ) : null;
  const backBtn = (
    <button className="link" onClick={back}>
      <FolderClosed />
      {t("Team projects")}
    </button>
  );
  if (!root)
    return (
      <div className="pane box">
        {problem || "Opening team workspace…"}{" "}
        {problem && (
          <button className="alt" onClick={() => load()}>
            Retry
          </button>
        )}
      </div>
    );
  if (me?.prefs?.portal && portal !== me.prefs.portal)
    return (
      <div className="box pane stack narrow">
        <h2>Open your {me.prefs.portal.toLowerCase()} portal</h2>
        <p>
          This sign-in belongs to an existing {me.prefs.portal.toLowerCase()}{" "}
          profile. Use another account for a different role.
        </p>
        <a className="primary" href={"/" + me.prefs.portal.toLowerCase()}>
          Open my workspace
        </a>
      </div>
    );
  if (!me?.prefs?.portal || section === "Profile")
    return (
      <Profile
        {...{
          t,
          prefs,
          me,
          Select,
          back,
          pending,
          act,
          local,
          portal,
          problem,
        }}
      />
    );
  if (section === "Editor")
    return (
      <div className="stack">
        <div className="between">
          {backBtn}
          <button
            className="alt"
            onClick={() => (p ? page("Project") : back())}
          >
            {t("Cancel")}
          </button>
        </div>
        {problem && <p className="warning">{problem}</p>}
        <Analyzer
          {...ctx}
          ps={p ? [p] : []}
          revision={draft}
          onTeamSave={async (a) => {
            if (
              await act(draft ? "revise" : "new", {
                brief: {
                  version: a.version,
                  body: a.body,
                  name: a.name,
                  tasks: a.tasks,
                  rows: a.rows,
                  due: a.due,
                },
              })
            ) {
              page("Project");
              open("Brief");
            }
          }}
        />
      </div>
    );
  if (!p || section !== "Project")
    return (
      <Market
        {...{
          root,
          problem,
          local,
          client: hiring,
          edit,
          page,
          pending,
          act,
          open,
        }}
        pick={async (id, tab) => {
          await load(id, true);
          if (current.current?.id === id) {
            page("Project");
            open(tab);
            write("");
          }
        }}
      />
    );
  const client = p.role === "Client",
    ready = p.approvals?.length === 2,
    complete = ready && p.tasks.every((x) => x.state === 2);
  const banner = (
    <div className="between wrap">
      {backBtn}
      <span className="chip">
        {t(p.role)} · @{me.handle}
      </span>
    </div>
  );
  if (p.role === "Applicant")
    return (
      <div className="stack">
        {banner}
        <section className="pane box stack">
          <h2>{p.name}</h2>
          <small>Posted by @{p.client}</small>
          {translated(p.listing)}
          {problem && (
            <p role="alert" className="warning">
              {problem}
            </p>
          )}
          {p.offer ? (
            <div className="stack">
              <p>
                <strong>{p.offer.status || "Pending"}</strong> · ₹
                {p.offer.price} · {p.offer.due}
              </p>
              <p>{p.offer.note}</p>
              {p.offer.reason && <blockquote>{p.offer.reason}</blockquote>}
              {!p.closed &&
                (!p.offer.status || p.offer.status === "Pending") && (
                  <button
                    className="alt danger"
                    onClick={() => {
                      if (confirm("Withdraw this proposal permanently?"))
                        act("withdraw");
                    }}
                  >
                    Withdraw proposal
                  </button>
                )}
            </div>
          ) : (
            <form
              className="stack"
              onSubmit={(e) => {
                let v = form(e);
                act("offer", { ...v, price: Number(v.price) });
              }}
            >
              <h3>Apply to this requirement</h3>
              <small>
                The client will see this profile with your proposal. The client
                decides whom to hire.
              </small>
              <Candidate who={me} />
              <label>
                Price (₹)
                <input
                  name="price"
                  type="number"
                  min="1"
                  max="99999999"
                  required
                />
              </label>
              <label>
                {t("Deadline")}
                <input name="due" min={today()} type="date" required />
              </label>
              <label>
                Approach
                <textarea name="note" maxLength={800} required />
              </label>
              <button className="primary" disabled={pending}>
                Send proposal
              </button>
            </form>
          )}
        </section>
      </div>
    );
  if (
    meeting &&
    !p.cancel &&
    !p.meetings.find((a) => a.id === meeting.id)?.ended
  )
    return (
      <Suspense fallback={<p>Opening meeting…</p>}>
        <Call
          {...{
            p,
            meeting,
            client,
            t,
            notify,
            prefs,
            role: p.role,
            team: p.id,
          }}
          progressPanel={<Progress {...{ p, act, pending }} />}
          consentChange={(agree) =>
            act("consent", { meeting: meeting.id, agree })
          }
          go={() => join(null)}
          edit={(fn) => {
            const copy = structuredClone(p);
            fn(copy);
            return act("notes", {
              meeting: meeting.id,
              notes: copy.meetings.find((x) => x.id === meeting.id).notes,
            });
          }}
        />
      </Suspense>
    );
  const changed = p.history.length ? historyChanges(p, p.history.at(-1)) : [];
  const sectionBtn = (n) => (
    <button
      key={n}
      className={tab === n ? "active" : ""}
      onClick={() => {
        open(n);
        join(null);
      }}
    >
      {t(n)}
    </button>
  );
  return (
    <div className="stack">
      {banner}
      <div className="between wrap">
        <h2>{p.name}</h2>
        <small>
          @{p.client} · {p.freelancer ? "@" + p.freelancer : "Unassigned"} · v
          {p.version} ·{" "}
          {p.cancel
            ? "Closed"
            : complete
              ? "Delivered"
              : ready
                ? "In progress"
                : p.approvals.length
                  ? "In review"
                  : p.listing
                    ? "Posted"
                    : p.invited
                      ? "Invited"
                      : "Draft"}
        </small>
      </div>
      <div className="tabs wrap">
        {[
          "Brief",
          "Collaborators",
          "Messages",
          "Tasks",
          "Meetings",
          "Files",
          "History",
        ].map(sectionBtn)}
      </div>
      {problem && <p className="warning">{problem}</p>}
      {p.freelancer &&
        !p.cancel &&
        tab !== "Meetings" &&
        p.meetings.some((m) => !m.ended) && (
          <div className="between wrap box pane">
            <span>
              <strong>Meeting available</strong> ·{" "}
              {p.meetings.filter((m) => !m.ended).at(-1).name}
            </span>
            <button className="alt" onClick={() => open("Meetings")}>
              <Video />
              View meetings
            </button>
          </div>
        )}
      {p.freelancer && <Progress {...{ p, act, pending }} />}
      {p.change && (
        <div className="warning">
          <strong>Change requested</strong>
          <p>{p.change}</p>
        </div>
      )}
      {p.offer && (
        <div className="between wrap">
          <strong>
            {p.approvals?.length === 2 ? "Agreed terms" : "Proposed terms"} · ₹
            {p.offer.price} · {p.offer.due}
          </strong>
          {p.change && !p.receipt && !p.cancel && (
            <button className="alt" onClick={() => edit(p)}>
              Review revision
            </button>
          )}
        </div>
      )}
      {tab === "Brief" && (
        <section className="box pane stack">
          <div className="between wrap">
            <h2>
              {t("Clarity score")} · {score(p.rows)}%
            </h2>
            <CopyBar {...{ t, l, pr: p, notify }} />
          </div>
          <small>
            Original · {langs[p.sourceLanguage]} · {when(p.createdAt)} IST
          </small>
          {translated(p.body)}
          {p.rows.map((r) => (
            <div key={r.i} className="fact">
              <strong>{t(labels[r.i])}</strong>
              <div>
                {translated(r.quote)}
                {r.answer && <blockquote>{translated(r.answer)}</blockquote>}
                {r.status !== "Confirmed" && !p.cancel && (
                  <button
                    className="link left"
                    onClick={() => {
                      write(
                        questions[r.i][pos(prefs.speak)] || questions[r.i][0],
                      );
                      open("Messages");
                    }}
                  >
                    {questions[r.i][pos(l)] || questions[r.i][0]} <Send />
                  </button>
                )}
              </div>
              <span
                className={
                  "chip " + (r.status === "Confirmed" ? "green" : "orange")
                }
              >
                {t(r.status)}
              </span>
            </div>
          ))}
          <details>
            <summary>
              {t("Deliverables")} · {p.tasks.length}
            </summary>
            {p.tasks.map((a, i) => (
              <p key={i}>{a.title}</p>
            ))}
          </details>
          {changed.length > 0 && (
            <details open>
              <summary>Changes since v{p.version - 1}</summary>
              {changed.map(([key, old, n]) => (
                <p key={key}>
                  <strong>{key}</strong> <del>{old || "—"}</del> · {n || "—"}
                </p>
              ))}
            </details>
          )}
          {p.signatures.map((s) => (
            <strong key={s.role}>
              {t(s.role)} · @{s.handle} · {when(s.at)} IST · v{s.version}
            </strong>
          ))}
          {!p.cancel && !p.receipt && (
            <>
              <div className="row wrap">
                <button className="alt" onClick={() => edit(p)}>
                  {t("Edit brief")}
                </button>
                {!p.freelancer ? (
                  <button
                    className="primary"
                    onClick={() => {
                      load(null);
                      open("Collaborators");
                    }}
                  >
                    Invite or post
                  </button>
                ) : (
                  !ready && (
                    <button
                      className="primary"
                      disabled={
                        pending ||
                        !!p.change ||
                        score(p.rows) < 100 ||
                        p.approvals.length !== (client ? 1 : 0)
                      }
                      onClick={() => act("approve", { version: p.version })}
                    >
                      {t("Approve")} v{p.version}
                    </button>
                  )
                )}
              </div>
              {!ready && p.freelancer && (
                <small>
                  Review every value against the source. Resolve missing
                  decisions, save a revision and approve as freelancer first,
                  then as client.
                </small>
              )}
              <form
                className="row wrap"
                onSubmit={(e) => {
                  const f = e.currentTarget;
                  act("request", form(e)).then((ok) => ok && f.reset());
                }}
              >
                <input
                  className="fit"
                  name="text"
                  placeholder="Describe a requested change"
                  maxLength={1000}
                  required
                />
                <button className="alt">Request changes</button>
              </form>
            </>
          )}
        </section>
      )}
      {tab === "Collaborators" && (
        <section className="box pane stack">
          <h2>Collaborators</h2>
          <p>Client · @{p.client}</p>
          {p.freelancer ? (
            <p>Freelancer · @{p.freelancer}</p>
          ) : (
            !p.cancel &&
            client && (
              <>
                <small>
                  Only the title and listing summary are visible to applicants.
                  Accept a proposal to share this project, including its files,
                  history and chat.
                </small>
                {p.invited || p.listing ? (
                  <div className="stack">
                    <p>{p.listing || "Invited @" + p.invited}</p>
                    <button
                      className="alt"
                      onClick={() => {
                        if (confirm("Withdraw this listing and its proposals?"))
                          act("unlist");
                      }}
                    >
                      Withdraw
                    </button>
                  </div>
                ) : (
                  <>
                    <form
                      className="stack"
                      onSubmit={(e) => act("post", form(e))}
                    >
                      <label>
                        Describe the job for other members
                        <textarea maxLength={1200} name="text" required />
                      </label>
                      <button className="primary">Post listing</button>
                    </form>
                    <h3>Invite directly</h3>
                    {!root.people.length && (
                      <small>
                        No other members are available. Invitees need site
                        access and an available team profile.
                      </small>
                    )}
                    {root.people.map((x) => (
                      <div className="between wrap task" key={x.handle}>
                        <div>
                          <strong>
                            {x.name} · @{x.handle}
                          </strong>
                          <small>{x.skills}</small>
                        </div>
                        <button
                          className="alt"
                          onClick={() => act("invite", { handle: x.handle })}
                        >
                          Invite
                        </button>
                      </div>
                    ))}
                  </>
                )}
                {p.offers.length > 0 && (
                  <small>
                    Qualifications and experience are supplied by applicants.
                    Check portfolios before hiring.
                  </small>
                )}
                <Compare {...{ p, act, open, translated, pending }} />
              </>
            )
          )}
          {client && !p.receipt && !p.cancel && (
            <button
              className="alt"
              onClick={() => {
                if (confirm("Close this project and stop further updates?"))
                  act("cancel");
              }}
            >
              Cancel project
            </button>
          )}
        </section>
      )}
      {tab === "Messages" && (
        <TeamChat
          {...{
            p,
            act,
            notify,
            prefs,
            translated,
            t,
            write,
            chat,
            Select,
            useAnswer,
            pending,
          }}
        />
      )}
      {tab === "Tasks" && (
        <section className="box pane stack">
          <h2>
            {t("Submitted")} {p.tasks.filter((x) => x.state > 0).length}/
            {p.tasks.length} · {t("Approved")}{" "}
            {p.tasks.filter((x) => x.state === 2).length}/{p.tasks.length}
          </h2>
          {!ready && (
            <p>
              Both participants must approve this version before work starts.
            </p>
          )}
          {p.tasks.map((task, i) => (
            <div className="between task wrap" key={i}>
              <div>
                {task.title}
                <small>
                  {["To do", "Submitted", "Approved"][task.state]} {task.note}
                </small>
              </div>
              {ready &&
                !p.cancel &&
                !p.change &&
                (!client && !task.state ? (
                  <button
                    className="alt"
                    onClick={() => act("task", { index: i, state: 1 })}
                  >
                    Submit
                  </button>
                ) : client && task.state === 1 ? (
                  <div className="row">
                    <button
                      className="alt"
                      onClick={() => {
                        const note = prompt("What should change?");
                        if (note) act("task", { index: i, state: 0, note });
                      }}
                    >
                      Return
                    </button>
                    <button
                      className="primary"
                      onClick={() => act("task", { index: i, state: 2 })}
                    >
                      {t("Approve")}
                    </button>
                  </div>
                ) : null)}
            </div>
          ))}
          {complete && !p.cancel && !p.change && (
            <>
              <h3>Test checkout</h3>
              <p>₹{p.offer.price} · Internal sandbox only. No money moves.</p>
              {p.receipt ? (
                <>
                  <small>Test receipt · {p.receipt.id}</small>
                  {p.rating ? (
                    <p>Rating · {p.rating}/5</p>
                  ) : (
                    client && (
                      <div className="row">
                        <span>Rate delivery</span>
                        {[1, 2, 3, 4, 5].map((n) => (
                          <button
                            className="alt"
                            key={n}
                            onClick={() => act("rate", { rating: n })}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                    )
                  )}
                </>
              ) : (
                client && (
                  <button className="primary" onClick={() => act("pay")}>
                    Confirm test payment
                  </button>
                )
              )}
            </>
          )}
        </section>
      )}
      {tab === "Files" && (
        <section className="box pane stack">
          <h2>{t("Files")}</h2>
          {!p.cancel && (
            <label>
              Share a file · 5 MB maximum
              <input
                type="file"
                onChange={async (e) => {
                  const f = e.target.files[0];
                  if (f) {
                    let key = await sendFile(p, f, false, notify);
                    if (key) await act("file", { name: f.name, key });
                  }
                }}
              />
            </label>
          )}
          <small>
            Only open files from people you trust. Files are not scanned.
          </small>
          {p.files.map((f) => (
            <a
              className="alt"
              key={f.id}
              href={"/api/files?team=" + p.id + "&id=" + f.id}
              download={f.name}
            >
              <Download />
              {f.name} · @{f.by}
            </a>
          ))}
        </section>
      )}
      {tab === "Meetings" && (
        <section className="box pane stack">
          <div className="between wrap">
            <h2>{t("Meetings")}</h2>
            <a
              className="link"
              href="/meeting-test"
              target="_blank"
              rel="noopener noreferrer"
            >
              Test meeting devices
            </a>
            {!p.cancel && p.freelancer && (
              <button
                disabled={pending}
                className="primary"
                onClick={async () => {
                  if (
                    await act("meet", {
                      name: "Project walkthrough",
                      at: new Date(Date.now() + 19800000)
                        .toISOString()
                        .slice(0, 16),
                    })
                  )
                    join(current.current.meetings.at(-1));
                }}
              >
                <Video />
                Start meeting now
              </button>
            )}
          </div>
          {!p.cancel && p.freelancer ? (
            <form
              className="row wrap"
              onSubmit={(e) => {
                const f = e.currentTarget;
                act("meet", form(e)).then((ok) => ok && f.reset());
              }}
            >
              <input
                className="fit"
                name="name"
                placeholder="Meeting title"
                required
                maxLength={80}
              />
              <label>
                Time (IST)
                <input
                  type="datetime-local"
                  min={new Date(Date.now() + 19800000)
                    .toISOString()
                    .slice(0, 16)}
                  required
                  name="at"
                />
              </label>
              <button className="primary">{t("Schedule meeting")}</button>
            </form>
          ) : (
            <p>Calls require two active participants.</p>
          )}
          {[...p.meetings].reverse().map((m) => (
            <div className="task stack" key={m.id}>
              <div className="between wrap">
                <strong>
                  {m.name} · {m.at.replace("T", " ")} IST
                </strong>
                {!m.ended && !p.cancel && (
                  <button className="alt" onClick={() => join(m)}>
                    <Video />
                    {t("Join")}
                  </button>
                )}
              </div>
              {!m.ended && !p.cancel && (
                <button
                  className="link danger"
                  onClick={() => {
                    if (confirm("Close this room without saving notes?"))
                      act("endMeeting", { meeting: m.id });
                  }}
                >
                  Close meeting
                </button>
              )}
              {m.ended && !m.notes.length && (
                <small>Meeting closed without notes</small>
              )}
              {m.ended && !!m.notes.length && (
                <>
                  <small>
                    Saved notes · Review before incorporating into the brief.
                  </small>
                  <Model
                    task="summary"
                    text={m.notes
                      .map((n) => [n.role, n.type, n.text].join(" · "))
                      .join("\n")}
                    target={prefs.read}
                  />
                  {[
                    "Decision",
                    "Question",
                    "Action",
                    "Scope change",
                    "Caption",
                  ].map((type) => (
                    <React.Fragment key={type}>
                      {m.notes
                        .filter((n) => n.type === type)
                        .map((n, i) => (
                          <blockquote key={i}>
                            <small>
                              {type} · {n.role}
                            </small>
                            {translated(n.text)}
                            {type === "Scope change" &&
                              !p.cancel &&
                              !p.receipt && (
                                <button
                                  className="link"
                                  onClick={() =>
                                    act("request", { text: n.text })
                                  }
                                >
                                  Propose change
                                </button>
                              )}
                          </blockquote>
                        ))}
                    </React.Fragment>
                  ))}
                </>
              )}
            </div>
          ))}
        </section>
      )}
      {tab === "History" && (
        <section className="box pane stack">
          <h2>Version history</h2>
          {[p, ...[...p.history].reverse()].map((x) => (
            <details key={x.version}>
              <summary>
                v{x.version} · {x.name} · {x.approvals.length}/2 approvals
              </summary>
              <p>{x.body}</p>
              {x.rows.map((r) => (
                <p key={r.i}>
                  {labels[r.i]} · {r.answer || r.quote || "—"}
                </p>
              ))}
              {x.signatures.map((s) => (
                <p key={s.role}>
                  @{s.handle} · {when(s.at)} IST
                </p>
              ))}
            </details>
          ))}
          <h3>{t("Recent activity")}</h3>
          {p.events.map((e, i) => (
            <small key={i}>
              @{e.by} {events[e.op] || e.op} · v{e.version} · {when(e.at)} IST
            </small>
          ))}
        </section>
      )}
    </div>
  );
}
function Profile({
  t,
  prefs,
  me,
  Select,
  back,
  pending,
  act,
  local,
  portal,
  problem,
}) {
  const [settings, set] = useState(me?.prefs || prefs);
  return (
    <form
      className="box pane stack narrow"
      onSubmit={(e) => {
        const v = form(e);
        act("profile", {
          ...v,
          portal,
          available: !!v.available,
          prefs: settings,
        });
      }}
    >
      <div className="between">
        <h2>
          {me?.prefs?.portal
            ? portal + " profile"
            : "Set up your " + portal.toLowerCase() + " profile"}
        </h2>
        {me?.prefs?.portal && (
          <button className="link" type="button" onClick={back}>
            {t("Cancel")}
          </button>
        )}
      </div>
      <small>
        {local
          ? "Accounts belong to this computer. Open a separate browser profile for the second account."
          : "Only members who have access to this site can join. Adding a profile does not change site access."}{" "}
        Your name and handle identify you to collaborators. This login is linked
        to the {portal.toLowerCase()} portal.
        {!local && (
          <>
            {" "}
            <a
              className="link"
              target="_blank"
              rel="noopener noreferrer"
              href="https://help.openai.com/en/articles/4936828-resetting-or-changing-your-chatgpt-password"
            >
              Forgot password?
            </a>
          </>
        )}
      </small>
      <label>
        Display name
        <input
          name="name"
          maxLength={60}
          required
          defaultValue={me?.name || ""}
        />
      </label>
      <label>
        Handle · letters, numbers, underscores and hyphens
        <input
          name="handle"
          minLength={3}
          pattern="[a-zA-Z0-9_\\-]+"
          maxLength={30}
          required
          readOnly={!!me}
          defaultValue={me?.handle || ""}
        />
      </label>
      {portal === "Freelancer" && (
        <>
          <label>
            Qualification or relevant training
            <input
              name="qualification"
              required
              maxLength={200}
              placeholder="B.Tech CSE, self-taught designer or certification"
              defaultValue={me?.qualification || ""}
            />
          </label>
          <label>
            Experience
            <input
              name="experience"
              maxLength={140}
              placeholder="2 years building online stores"
              defaultValue={me?.experience || ""}
            />
          </label>
          <label>
            Portfolio · optional
            <input
              type="url"
              name="portfolio"
              maxLength={360}
              placeholder="https://github.com/your-profile"
              defaultValue={me?.portfolio || ""}
            />
          </label>
          <label>
            Skills
            <input
              required
              name="skills"
              maxLength={240}
              defaultValue={me?.skills || ""}
              placeholder="React, Java, UI design"
            />
          </label>
          <label className="row">
            <input
              type="checkbox"
              name="available"
              defaultChecked={me?.available ?? true}
            />
            List my profile as available for work
          </label>
        </>
      )}
      {Object.entries({
        ui: "Interface language",
        read: "Reading language",
        speak: "Speaking language",
        audio: "Audio language",
      }).map(([key, k]) => (
        <label className="between" key={key}>
          {t(k)}
          <Select
            values={langs}
            value={settings[key]}
            onChange={(e) => set({ ...settings, [key]: e.target.value })}
          />
        </label>
      ))}
      <label className="row">
        <input
          type="checkbox"
          checked={settings.auto}
          onChange={(e) => set({ ...settings, auto: e.target.checked })}
        />
        {t("Automatic translation")}
      </label>
      <small>
        On-device translations depend on the browser and language. Verify
        amounts and dates against the originals. Saved content is readable by
        the server.
      </small>
      {problem && (
        <div className="warning" role="alert">
          {problem}
        </div>
      )}
      <button className="primary" disabled={pending}>
        {me?.prefs?.portal
          ? t("Save")
          : "Create " + portal.toLowerCase() + " profile"}
      </button>
    </form>
  );
}
async function sendFile(p, f, audio, notify) {
  if (!f.size || f.size > 5000000)
    return notify("Choose a nonempty file up to 5 MB.");
  try {
    const r = await fetch(
      "/api/files?team=" + p.id + (audio ? "&voice=1" : ""),
      { method: "POST", body: f },
    );
    if (!r.ok) throw Error();
    return (await r.json()).id;
  } catch {
    notify("Upload failed. Retry with a supported file.");
  }
}
function TeamChat({
  p,
  act,
  notify,
  prefs,
  translated,
  t,
  chat,
  write,
  Select,
  useAnswer,
  pending,
}) {
  const [clip, attach] = useState(null),
    [recording, record] = useState(false),
    [fix, correct] = useState(null),
    [limit, more] = useState(40);
  const recorder = useRef(),
    thread = useRef(),
    key = useRef(crypto.randomUUID());
  useEffect(
    () => () => {
      const r = recorder.current;
      if (r) {
        r.ondataavailable = null;
        r.stream.getTracks().forEach((t) => t.stop());
      }
    },
    [],
  );
  useEffect(() => {
    if (thread.current) thread.current.scrollTop = thread.current.scrollHeight;
  }, [p.messages.length]);
  async function mic() {
    if (recording) return recorder.current.stop();
    let st;
    try {
      st = await navigator.mediaDevices.getUserMedia({ audio: true });
      const r = (recorder.current = new MediaRecorder(st));
      r.ondataavailable = (e) => attach(e.data);
      r.onstop = () => {
        st.getTracks().forEach((t) => t.stop());
        record(false);
      };
      r.start();
      record(true);
      setTimeout(() => {
        if (r.state === "recording") r.stop();
      }, 60000);
    } catch {
      st?.getTracks().forEach((t) => t.stop());
      notify("No microphone access. Type a message instead.");
    }
  }
  async function send(e) {
    e.preventDefault();
    const voice = clip ? await sendFile(p, clip, true, notify) : null;
    if (clip && !voice) return;
    if (await act("message", { text: chat, key: key.current, voice })) {
      key.current = crypto.randomUUID();
      write("");
      attach(null);
    }
  }
  const lang = prefs.read;
  return (
    <section className="pane box chat">
      <div className="between wrap">
        <strong>LinguaBridge · {langs[lang]}</strong>
        <small>
          {p.freelancer
            ? "Private project conversation"
            : "Future collaborators will see this history"}
        </small>
      </div>
      <div className="thread" ref={thread} aria-live="polite">
        {p.messages.length > limit && (
          <button className="link" onClick={() => more(limit + 40)}>
            Earlier messages
          </button>
        )}
        {!p.messages.length && <p>Ask a question about this brief.</p>}
        {p.messages.slice(-limit).map((m) => (
          <div
            key={m.sender + m.id}
            className={"bubble " + (m.sender === p.role ? "mine" : "")}
          >
            <small>
              @{m.handle} · {when(m.at)} IST · {m.lang && langs[m.lang]}{" "}
              {m.sender === p.role && (m.read ? "· Read" : "· Sent")}
            </small>
            {m.voice && (
              <audio
                controls
                preload="none"
                src={"/api/files?team=" + p.id + "&id=" + m.voice}
              />
            )}
            {m.text && (
              <>
                {translated(
                  m.text,
                  /[₹$0-9]/.test(m.text),
                  m.corrections?.[lang],
                )}
                <div className="row wrap">
                  <button
                    className="icon"
                    aria-label="Listen"
                    onClick={() =>
                      speakTranslation(
                        m.text,
                        prefs.audio,
                        notify,
                        m.corrections?.[prefs.audio],
                      )
                    }
                  >
                    <Volume2 />
                  </button>
                  {!p.cancel && m.lang !== lang && (
                    <button className="link" onClick={() => correct(m.id)}>
                      Correct
                    </button>
                  )}
                  {!p.receipt && !p.cancel && (
                    <Select
                      aria-label="Use answer"
                      values={{
                        "": "Use in brief",
                        ...Object.fromEntries(labels.map((x, i) => [i, t(x)])),
                      }}
                      value=""
                      onChange={(e) => {
                        if (e.target.value !== "")
                          useAnswer(+e.target.value, m.text);
                      }}
                    />
                  )}
                </div>
                {fix === m.id && (
                  <form
                    className="row wrap"
                    onSubmit={async (e) => {
                      if (await act("correct", { ...form(e), lang, key: m.id }))
                        correct(null);
                    }}
                  >
                    <input
                      name="text"
                      required
                      maxLength={2000}
                      placeholder={"Correction · " + langs[lang]}
                    />
                    <button className="alt">{t("Save")}</button>
                  </form>
                )}
              </>
            )}
          </div>
        ))}
      </div>
      {clip && (
        <div className="between">
          Voice note ready · Add a transcript to translate
          <button className="icon" onClick={() => attach(null)}>
            <Trash2 />
          </button>
        </div>
      )}
      {!p.cancel && (
        <form className="row" onSubmit={send}>
          <button
            className="icon"
            aria-label="Voice note"
            type="button"
            onClick={mic}
          >
            {recording ? <Square color="red" /> : <Mic />}
          </button>
          <input
            required={!clip}
            maxLength={2000}
            value={chat}
            placeholder={
              recording ? "Recording up to 60 seconds" : t("Write a message...")
            }
            onChange={(e) => {
              write(e.target.value);
              key.current = crypto.randomUUID();
            }}
          />
          <button
            aria-label="Send"
            className="primary"
            disabled={pending || recording || (!clip && !chat.trim())}
          >
            <Send />
          </button>
        </form>
      )}
    </section>
  );
}
