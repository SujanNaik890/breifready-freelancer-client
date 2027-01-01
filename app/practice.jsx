"use client";
import React, { useState, useEffect, useRef, lazy, Suspense } from "react";
import "./i18n";
import Model from "./model";
import { translate } from "./translate";
const Team = lazy(() => import("./team"));
import { useTranslation } from "react-i18next";
import {
  LayoutDashboard,
  FolderKanban,
  MessageSquareText,
  Video,
  Users,
  Settings,
  CircleHelp,
  Search,
  Globe2,
  Bell,
  ChevronDown,
  Plus,
  CalendarDays,
  Menu,
  X,
  ChevronRight,
  CheckCheck,
  Send,
  Mic,
  Square,
  Volume2,
  Languages,
  Copy,
  Download,
  Upload,
  Star,
  FileCheck2,
  FileText,
  Sparkles,
  PenLine,
  BriefcaseBusiness,
  Trash2,
  RefreshCw,
  FolderClosed,
  FileSearch,
} from "lucide-react";
import {
  people,
  langs,
  seed,
  detect,
  lookup,
  analyze,
  score,
  samples,
  labels,
  questions,
  pos,
} from "./engine";
const Call = lazy(() => import("./call"));
const routes = [
  "Dashboard",
  "Projects",
  "Brief analyzer",
  "Messages",
  "Meetings",
  "Find freelancers",
  "Settings",
  "Help center",
];
const icons = [
  LayoutDashboard,
  FolderClosed,
  FileSearch,
  MessageSquareText,
  Video,
  Users,
  Settings,
  CircleHelp,
];
const px = (p) => p.tasks.filter((a) => a.state > 0).length;
const done = (p) => p.tasks.filter((a) => a.state === 2).length;
const percent = (p) => Math.round((px(p) * 100) / (p.tasks.length || 1));
function status(p) {
  return p.cancel
    ? "Canceled"
    : p.approvals.length < 2
      ? p.approvals.length
        ? "In review"
        : "Draft"
      : done(p) === p.tasks.length && p.tasks.length
        ? "Completed"
        : px(p) > done(p)
          ? "In review"
          : "In progress";
}
const date = (d, l = "en", time = false) =>
  d
    ? new Date(
        typeof d === "string"
          ? d + (d.includes("T") ? "+05:30" : "T00:00:00+05:30")
          : d,
      ).toLocaleDateString(l + "-IN", {
        timeZone: "Asia/Kolkata",
        month: "short",
        day: "numeric",
        ...(time ? { hour: "numeric", minute: "2-digit" } : {}),
      })
    : "—";
const uid = () => crypto.randomUUID();
const avatar = (n = 1, size = 34) => (
  <img
    className="avatar"
    width={size}
    height={size}
    alt={people[n]}
    src={"/p" + n + ".webp"}
  />
);
export function Select({ values, ...props }) {
  return (
    <span className="select">
      <select {...props}>
        {Object.entries(values).map(([v, label]) => (
          <option value={v} key={v}>
            {label}
          </option>
        ))}
      </select>
      <ChevronDown size={15} />
    </span>
  );
}
function Dialog({ title, close, children }) {
  const el = useRef();
  useEffect(() => {
    let d = el.current;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={el}
      onCancel={close}
      onClick={(e) => {
        if (e.target === el.current) close();
      }}
    >
      <section>
        <div className="between">
          <h2>{title}</h2>
          <button aria-label="Close" className="icon" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  );
}
function initial() {
  let data = seed();
  data.projects[0].meetings = [
    { id: "bloom", name: "Homepage design review", at: "2027-01-04T10:30" },
  ];
  data.projects[1].meetings = [
    { id: "finora", name: "Finora sprint planning", at: "2027-01-06T14:00" },
  ];
  return data;
}
const roleOther = (r) => (r === "Client" ? "Freelancer" : "Client");
const defaults = { ui: "en", read: "en", speak: "en", audio: "en", auto: true };
function useWorkspace(notify) {
  const [data, set] = useState(initial),
    [sync, setSync] = useState("loading");
  const v = useRef(0),
    latest = useRef(data),
    saving = useRef(false),
    channel = useRef(),
    inflight = useRef(false);
  async function refresh() {
    if (saving.current || inflight.current) return;
    inflight.current = true;
    try {
      const r = await fetch("/api/workspace?v=" + v.current, {
        cache: "no-store",
      });
      if (!r.ok) throw Error();
      const result = await r.json();
      if (!saving.current && result.v > v.current && result.data) {
        latest.current = result.data;
        set(result.data);
        v.current = result.v;
      }
      setSync("online");
    } catch {
      setSync("offline");
    } finally {
      inflight.current = false;
    }
  }
  useEffect(() => {
    refresh();
    const ch = (channel.current = new BroadcastChannel("briefready"));
    ch.onmessage = refresh;
    const timer = setInterval(() => {
      if (!document.hidden) refresh();
    }, 5000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      ch.close();
      window.removeEventListener("focus", refresh);
    };
  }, []);
  const save = async (fn) => {
    if (saving.current || sync !== "online") {
      notify("Waiting for sync. Please try again.");
      refresh();
      return false;
    }
    saving.current = true;
    const next = structuredClone(latest.current);
    fn(next);
    try {
      const req = await fetch("/api/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ v: v.current, data: next }),
      });
      if (!req.ok)
        throw Error(
          req.status === 409
            ? "Updated elsewhere. Review changes and try again."
            : req.status === 422
              ? "This version changed or needs review. Open the latest project and try again."
              : req.status === 413
                ? "Workspace full. Export this brief before continuing."
                : "Save failed. Please retry.",
        );
      v.current = (await req.json()).v;
      latest.current = next;
      set(next);
      channel.current.postMessage("saved");
      return true;
    } catch (e) {
      notify(e.message);
      return false;
    } finally {
      saving.current = false;
      refresh();
    }
  };
  return { data, sync, save, refresh };
}
export default function Home({ local = false } = {}) {
  const { t, i18n } = useTranslation();
  const [route, nav] = useState(0),
    [menu, setMenu] = useState(false),
    [modal, show] = useState(""),
    [toast, notice] = useState(""),
    timer = useRef();
  function notify(m) {
    notice(m);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => notice(""), 3400);
  }
  const { data, sync, save, refresh } = useWorkspace(notify);
  const [prefs, setPrefs] = useState(defaults),
    [role, roleSet] = useState("Client"),
    [pid, choose] = useState("pr0"),
    [filter, setFilter] = useState("All"),
    [q, search] = useState(""),
    [tab, setTab] = useState("Brief"),
    [revision, setRevision] = useState(null),
    [meeting, setMeet] = useState(null),
    [newMsg, setMsg] = useState(""),
    [file, setFile] = useState(null);
  useEffect(() => {
    const pref =
      JSON.parse(localStorage.getItem("brPrefs") || "null") || defaults;
    preference(pref);
    roleSet(sessionStorage.getItem("brRole") || "Client");
    function key(e) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        show("Search projects...");
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  function preference(change) {
    let n = { ...prefs, ...change };
    setPrefs(n);
    localStorage.setItem("brPrefs", JSON.stringify(n));
    document.documentElement.lang = n.ui;
    i18n.changeLanguage(n.ui);
  }
  const l = prefs.ui,
    ps = data.projects,
    p = ps.find((a) => a.id === pid) || ps[0],
    client = role === "Client",
    allMeetings = ps
      .flatMap((project) => project.meetings.map((m) => ({ ...m, project })))
      .sort((a, b) => a.at.localeCompare(b.at)),
    meetings = allMeetings.filter(
      (m) =>
        !m.ended && new Date(m.at + "+05:30").getTime() > Date.now() - 3600000,
    );
  const unread = (pr) =>
    pr.messages.filter((m) => m.sender !== role && !m.read).length;
  const total = ps.reduce((n, a) => n + unread(a), 0);
  function go(n, pr = null, target = "Brief") {
    if (n === 10) return location.assign("/");
    if (pr) choose(pr.id);
    if (route === 3 && n !== 3) setMsg("");
    setMenu(false);
    show("");
    setFilter("All");
    search("");
    setTab(target);
    setRevision(null);
    nav(n);
    window.scrollTo(0, 0);
  }
  function changeRole(r) {
    if (route === 9) go(4);
    roleSet(r);
    sessionStorage.setItem("brRole", r);
    show("");
    notify(t(r) + " · Private demo");
  }
  const current =
    route === 10
      ? "Team projects"
      : route === 8
        ? p.name
        : route === 9
          ? meeting.name
          : route === 5 && !client
            ? "Find work"
            : routes[route];
  const edit = (fn, message, pr = p) =>
    save((d) => {
      const a = d.projects.find((x) => x.id === pr.id);
      fn(a);
      if (message) {
        d.events.unshift({ title: message, id: a.id, role, at: Date.now() });
        d.events = d.events.slice(0, 60);
        d.seen = false;
      }
    });
  useEffect(() => {
    if (route === 3 && unread(p) && sync === "online")
      edit((a) =>
        a.messages.forEach((m) => {
          if (m.sender !== role) m.read = true;
        }),
      );
  }, [route, p.id, total, role, sync]);
  const close = () => show("");
  const activity = [
    ...data.events,
    {
      title: "shared a new homepage design",
      id: "pr0",
      person: 0,
      at: 1798461900000,
    },
    {
      title: "updated the payment screen",
      id: "pr1",
      person: 3,
      at: 1798461300000,
    },
    {
      title: "completed mobile layouts",
      id: "pr2",
      person: 2,
      at: 1798457700000,
    },
  ];
  const acts = (count) =>
    activity.slice(0, count).map((a, i) => {
      const pr = ps.find((b) => b.id === a.id) || p;
      return (
        <button
          className="event"
          key={i}
          onClick={() => go(a.title === "sent a message" ? 3 : 8, pr)}
        >
          {avatar(a.person ?? (a.role === "Client" ? 1 : pr.person), 37)}
          <span>
            <strong>
              {people[a.person ?? (a.role === "Client" ? 1 : pr.person)]}
            </strong>{" "}
            {a.title}
            <small>{pr.name}</small>
          </span>
          <small>{date(a.at, l, true)}</small>
        </button>
      );
    });
  function join(m) {
    setMeet({ ...m, project: undefined });
    go(9, m.project);
  }
  const meetItem = (m) => (
    <div className="event" key={m.id}>
      <span className="symbol violet">
        <Video />
      </span>
      <span>
        <strong>{m.name}</strong>
        <small>
          {date(m.at, l, true)} · {m.project.name}
        </small>
      </span>
      {m.ended ? (
        <button
          className="alt"
          onClick={() => {
            choose(m.project.id);
            setMeet(m);
            show("Meeting notes");
          }}
        >
          Notes
        </button>
      ) : (
        <button className="alt" onClick={() => join(m)}>
          {t("Join")}
        </button>
      )}
    </div>
  );
  const visible = ps.filter(
    (a) =>
      (filter === "All" ||
        (filter === "Active projects"
          ? !["Completed", "Canceled", "Draft"].includes(status(a))
          : filter === "In review"
            ? status(a) === "In review"
            : status(a) === filter)) &&
      (a.name + " " + people[a.person]).toLowerCase().includes(q.toLowerCase()),
  );
  const stats = [
    [
      FolderKanban,
      "Active projects",
      ps.filter((a) => ["In progress", "In review"].includes(status(a))).length,
      "violet",
      1,
    ],
    [
      FileCheck2,
      "Pending reviews",
      ps.reduce(
        (n, a) =>
          n +
          (a.cancel ? 0 : px(a) - done(a) + (a.approvals.length === 1 ? 1 : 0)),
        0,
      ),
      "orange",
      1,
    ],
    [MessageSquareText, "Unread messages", total, "blue", 3],
    [Video, "Upcoming meetings", meetings.length, "green", 4],
  ];
  const cards = (items) => (
    <div className="cards">
      {items.map((a) => (
        <button
          key={a.id}
          className="project box"
          onClick={() =>
            go(
              8,
              a,
              status(a) === "In review" && a.approvals.length === 2
                ? "Tasks"
                : "Brief",
            )
          }
        >
          <div className="cover">
            {a.cover != null ? (
              <img src={"/c" + a.cover + ".webp"} alt="" />
            ) : (
              <FileText size={50} />
            )}
            <span
              className={
                "badge " +
                (status(a) === "In review"
                  ? "orange"
                  : status(a) === "In progress"
                    ? "green"
                    : "violet")
              }
            >
              <i />
              {t(status(a))}
            </span>
          </div>
          <section>
            <h3>{a.name}</h3>
            <div className="row muted person">
              {avatar(client ? a.person : 1, 24)}
              {people[client ? a.person : 1]}
            </div>
            <div className="between progress">
              <span>{t("Progress")}</span>
              <b>{percent(a)}%</b>
            </div>
            <div className="bar">
              <div style={{ width: percent(a) + "%" }} />
            </div>
            <div className="between meta">
              <span>
                <CalendarDays />
                {a.due
                  ? date(a.due, l)
                  : a.rows[3].answer?.slice(0, 15) || "No date"}
              </span>
              <span>
                <CheckCheck />
                {px(a)}/{a.tasks.length} {t("Tasks").toLowerCase()}
              </span>
            </div>
          </section>
        </button>
      ))}
    </div>
  );
  const projectPicker = (
    <Select
      aria-label="Select project"
      values={Object.fromEntries(ps.map((a) => [a.id, a.name]))}
      value={p.id}
      onChange={(e) => choose(e.target.value)}
    />
  );
  const ctx = {
    p,
    ps,
    data,
    role,
    client,
    save,
    edit,
    show,
    go,
    t,
    l,
    notify,
    prefs,
    projectPicker,
    changeRole,
    choose,
    setMsg,
    newMsg,
    setRevision,
    setTab,
    setFile,
    close,
  };
  const newBrief = (
    <button className="primary" onClick={() => go(2)}>
      <Plus size={20} />
      {t("New brief")}
    </button>
  );
  const switchRole = (
    <div className="switch">
      <button className="link" onClick={() => location.assign("/")}>
        Choose workspace
      </button>
      {local && (
        <button
          className="alt"
          onClick={async () => {
            await fetch("/logout", { method: "POST" });
            localStorage.removeItem("brPrefs");
            sessionStorage.clear();
            location.reload();
          }}
        >
          Sign out
        </button>
      )}
      <label>Private demo · View as</label>
      <div className="tabs">
        {["Client", "Freelancer"].map((r) => (
          <button
            key={r}
            className={role === r ? "active" : ""}
            onClick={() => changeRole(r)}
          >
            {t(r)}
          </button>
        ))}
      </div>
      <small>
        Both roles use your private account. Switch roles in a second tab to
        review from both sides.
      </small>
    </div>
  );
  return (
    <div className="shell">
      {menu && <div className="mask" onClick={() => setMenu(false)} />}
      <aside className={menu ? "open" : ""}>
        <button className="logo" onClick={() => go(0)}>
          <img src="/favicon.svg" width="38" height="38" alt="" />
          BriefReady
        </button>
        <nav>
          {routes.map((name, i) => {
            let Icon = i === 5 && !client ? BriefcaseBusiness : icons[i];
            return (
              <React.Fragment key={name}>
                {[0, 6].includes(i) && (
                  <div className="navlabel">
                    {t(i ? "General" : "Workspace")}
                  </div>
                )}
                {i === 1 && (
                  <button
                    className={route === 10 ? "active" : ""}
                    onClick={() => location.assign("/")}
                  >
                    <Users />
                    {t("Team projects")}
                  </button>
                )}
                <button
                  className={
                    route === i ||
                    (i === 1 && route === 8) ||
                    (i === 4 && route === 9)
                      ? "active"
                      : ""
                  }
                  onClick={() =>
                    go(i, i === 3 ? ps.find((a) => unread(a)) : null)
                  }
                >
                  <Icon />
                  {t(i === 5 && !client ? "Find work" : name)}
                  {i === 3 && total > 0 && <em>{total}</em>}
                </button>
              </React.Fragment>
            );
          })}
        </nav>
        <div className="spacer" />
        <button className="lingua" onClick={() => go(6)}>
          <span>
            <Languages size={19} />
            LinguaBridge
          </span>
          <small>
            {prefs.auto ? t("Automatic translation") : "Translation off"}
            <i className={prefs.auto ? "on" : ""} />
          </small>
        </button>
        <button className="profile" onClick={() => show("Profile")}>
          {avatar(1, 39)}
          <span>
            {route === 10 ? "Team workspace" : "Sujan Naik"}
            <small>
              {route === 10 ? "Account roles" : t(role) + " · Demo"}
            </small>
          </span>
          <ChevronDown size={16} />
        </button>
      </aside>
      <main>
        <header>
          <button
            className="icon mobile"
            aria-label="Menu"
            onClick={() => setMenu(true)}
          >
            <Menu />
          </button>
          <h1>{t(current)}</h1>
          <button
            className="quick"
            aria-label="Search"
            onClick={() => show("Search projects...")}
          >
            <Search size={18} />
            <span>{t("Search projects...")}</span>
            <kbd>⌘ K</kbd>
          </button>
          <div className="language">
            <Globe2 />
            <Select
              aria-label="Language"
              values={langs}
              value={l}
              onChange={(e) =>
                preference({
                  ui: e.target.value,
                  read: e.target.value,
                  speak: e.target.value,
                  audio: e.target.value,
                })
              }
            />
          </div>
          <button
            className="icon bell"
            aria-label="Notifications"
            onClick={() => {
              show("Notifications");
              if (!data.seen) save((d) => (d.seen = true));
            }}
          >
            <Bell />
            {!data.seen && <i />}
          </button>
          <button
            className="icon headpic"
            aria-label="Profile"
            onClick={() => show("Profile")}
          >
            {avatar(1, 37)}
          </button>
        </header>
        <article>
          {sync === "offline" && (
            <div className="warning between">
              Sync unavailable. Changes are paused.
              <button onClick={refresh}>
                <RefreshCw /> Retry
              </button>
            </div>
          )}
          {route === 10 && (
            <Suspense fallback={<p>Opening team projects…</p>}>
              <Team
                {...{
                  ctx,
                  local,
                  Analyzer,
                  Translated,
                  CopyBar,
                  Select,
                  preference,
                }}
              />
            </Suspense>
          )}
          {route === 0 && (
            <>
              <div className="hero">
                <img fetchPriority="high" src="/ridge.webp" alt="" />
                <div>
                  <h2>{t("Welcome back, Sujan!")}</h2>
                  <p>
                    {t("Here’s what’s happening with your projects today.")}
                  </p>
                  {newBrief}
                </div>
              </div>
              <div className="stats">
                {stats.map(([Icon, title, n, color, to]) => (
                  <button
                    key={title}
                    className="stat box"
                    onClick={() => {
                      go(to, to === 3 ? ps.find((a) => unread(a)) : null);
                      if (to === 1)
                        setFilter(color === "violet" ? title : "In review");
                    }}
                  >
                    <span className={"symbol " + color}>
                      <Icon />
                    </span>
                    <div>
                      <b>{n}</b>
                      <span>{t(title)}</span>
                    </div>
                  </button>
                ))}
              </div>
              <div className="between section">
                <h2>{t("Recent projects")}</h2>
                <button className="link" onClick={() => go(1)}>
                  {t("View all")}
                  <ChevronRight />
                </button>
              </div>
              {cards(ps.slice(0, 3))}
              <div className="panes">
                {[
                  [
                    t("Recent activity"),
                    acts(3),
                    () => show("Recent activity"),
                  ],
                  [
                    t("Upcoming meetings"),
                    meetings.slice(0, 3).map(meetItem),
                    () => go(4),
                  ],
                ].map(([title, items, cb]) => (
                  <section key={title} className="box pane">
                    <div className="between">
                      <h2>{title}</h2>
                      <button className="link" onClick={cb}>
                        {t("View all")}
                        <ChevronRight />
                      </button>
                    </div>
                    {items.length ? items : <p>No meetings scheduled.</p>}
                  </section>
                ))}
              </div>
            </>
          )}
          {route === 1 && (
            <>
              <div className="between wrap">
                <input
                  className="fit"
                  placeholder={t("Search projects...")}
                  value={q}
                  onChange={(e) => search(e.target.value)}
                />
                <div className="row">
                  <Select
                    aria-label="Filter"
                    values={Object.fromEntries(
                      [
                        "All",
                        "Active projects",
                        "In progress",
                        "In review",
                        "Draft",
                        "Completed",
                        "Canceled",
                      ].map((x) => [x, t(x)]),
                    )}
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                  />
                  {newBrief}
                </div>
              </div>
              {visible.length ? cards(visible) : <p>No matching projects.</p>}
            </>
          )}
          {route === 2 && (
            <Analyzer
              key={revision?.id || "new"}
              {...ctx}
              revision={revision}
            />
          )}
          {route === 3 && <Chat {...ctx} key={p.id} />}
          {route === 4 && (
            <section className="pane box">
              <div className="between wrap">
                <h2>{t("Meetings")}</h2>
                <button
                  className="primary"
                  onClick={() => show("Schedule meeting")}
                >
                  <Plus />
                  {t("Schedule meeting")}
                </button>
              </div>
              {allMeetings.map(meetItem)}
            </section>
          )}
          {route === 5 && <Market {...ctx} />}
          {route === 6 && (
            <section className="pane narrow box stack">
              <h2>LinguaBridge</h2>
              {[
                ["ui", "Interface language"],
                ["read", "Reading language"],
                ["speak", "Speaking language"],
                ["audio", "Audio language"],
              ].map(([k, name]) => (
                <label className="between" key={k}>
                  {t(name)}
                  <Select
                    values={langs}
                    value={prefs[k]}
                    onChange={(e) => preference({ [k]: e.target.value })}
                  />
                </label>
              ))}
              <label className="between">
                {t("Automatic translation")}
                <input
                  type="checkbox"
                  checked={prefs.auto}
                  onChange={(e) => preference({ auto: e.target.checked })}
                />
              </label>
              <small>
                Saved on this device. The header changes all four languages.
                English, Kannada and Telugu have the most coverage. Other
                languages have partial menus. Translation uses local phrases or
                a supported on-device browser model. Check numbers and dates
                against originals.
              </small>
              {switchRole}
              <p>Private workspace · {sync}</p>
            </section>
          )}
          {route === 7 && (
            <section className="pane box narrow stack">
              <h2>How to use BriefReady</h2>
              {[
                [
                  "Work with another account",
                  "Open Team projects and save a profile. Create a new brief there, then post a summary or choose a freelancer. The second account must have site access. All other dashboard projects are private demo records.",
                ],
                [
                  "Create a brief",
                  "Select New brief and paste the client request. The local analyzer uses rules. Review the quotes, fill the gaps and create a project. Only saved projects sync.",
                ],
                [
                  "Review together",
                  "Use the profile menu to switch between roles in two tabs of your account. Freelancers confirm the scope first. Editing starts a new version. Sample collaborators are fictional.",
                ],
                [
                  "Translate a message",
                  "Select your reading language. Try “Hello”, “How many pages do you need?” or a sample request. Keep the original when a translation is unavailable.",
                ],
                [
                  "Meet privately",
                  "Open the same meeting in two tabs under opposite roles on the same network. Capture only starts after permission. Speech recognition may use your browser provider. Both participants need to agree first.",
                ],
                [
                  "Review delivery",
                  "Freelancers submit tasks. Clients return or accept them. Payments and ratings are demo records only. No money moves.",
                ],
              ].map(([q, a]) => (
                <details key={q}>
                  <summary>{q}</summary>
                  <p>{a}</p>
                </details>
              ))}
              {switchRole}
            </section>
          )}
          {route === 8 && <Project {...ctx} tab={tab} />}
          {route === 9 && (
            <Suspense fallback={<p>Opening meeting…</p>}>
              <Call {...ctx} meeting={meeting} />
            </Suspense>
          )}
        </article>
      </main>
      {modal && (
        <Dialog title={t(modal)} close={close}>
          {modal === "Profile" && (
            <div className="stack">
              {switchRole}
              <button className="alt" onClick={() => go(6)}>
                <Settings />
                {t("Settings")}
              </button>
            </div>
          )}
          {modal === "Search projects..." && (
            <>
              <input
                autoFocus
                placeholder={t(modal)}
                value={q}
                onChange={(e) => search(e.target.value)}
              />
              {ps
                .filter((a) =>
                  (a.name + " " + people[a.person])
                    .toLowerCase()
                    .includes(q.toLowerCase()),
                )
                .map((a) => (
                  <button className="event" key={a.id} onClick={() => go(8, a)}>
                    {avatar(a.person)}
                    {a.name}
                  </button>
                ))}
              {!ps.some((a) =>
                (a.name + " " + people[a.person])
                  .toLowerCase()
                  .includes(q.toLowerCase()),
              ) && <p>No matching projects.</p>}
            </>
          )}
          {["Notifications", "Recent activity"].includes(modal) && acts(30)}
          {modal === "Schedule meeting" && (
            <form
              className="stack"
              onSubmit={async (e) => {
                e.preventDefault();
                const { name, at } = Object.fromEntries(new FormData(e.target));
                if (
                  await edit(
                    (a) => a.meetings.push({ id: uid(), name, at }),
                    "scheduled " + name,
                  )
                )
                  close();
              }}
            >
              {projectPicker}
              <label>
                Meeting name
                <input name="name" required maxLength={70} />
              </label>
              <label>
                Date and time (IST)
                <input type="datetime-local" required name="at" />
              </label>
              <button className="primary">{t("Schedule meeting")}</button>
            </form>
          )}
          {modal === "Meeting notes" && <Notes {...ctx} meeting={meeting} />}
          {modal === "Upload file" && (
            <form
              className="stack"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!file) return;
                let id = await upload(file, notify);
                if (
                  id &&
                  (await edit(
                    (a) => a.files.push({ id, name: file.name }),
                    "uploaded " + file.name,
                  ))
                ) {
                  setFile(null);
                  close();
                }
              }}
            >
              <input
                required
                type="file"
                onChange={(e) => setFile(e.target.files[0])}
              />
              <small>5 MB maximum · Only share files you trust.</small>
              <button className="primary">Upload</button>
            </form>
          )}
        </Dialog>
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
export function Translated({
  text,
  target,
  auto = true,
  always = false,
  correction,
}) {
  const [result, set] = useState(""),
    [manual, ask] = useState(false),
    [show, toggle] = useState(always);
  const from = detect(text),
    on = auto || manual;
  useEffect(() => {
    let canceled = false;
    set("");
    if (from === target || !on) return;
    translate(text, target)
      .then((out) => {
        if (!canceled) set(out);
      })
      .catch(() => {
        if (!canceled) set("!");
      });
    return () => {
      canceled = true;
    };
  }, [text, target, on]);
  const translated = correction || result;
  if (!text) return null;
  if (from === target) return <div className="pre">{text}</div>;
  if (!on)
    return (
      <div className="pre">
        {text}{" "}
        <button className="link" onClick={() => ask(true)}>
          Translate
        </button>
      </div>
    );
  if (!translated || translated === "!")
    return (
      <div className="pre">
        {text}
        <Model task="translate" text={text} target={target} />
        <small>
          {!translated
            ? "Checking translation…"
            : "Translation unavailable · Original shown"}
        </small>
      </div>
    );
  return (
    <div className="pre">
      {translated}
      <small>
        {correction ? "Corrected" : "Translated"} · {langs[target]}{" "}
        {!always && (
          <button className="link" onClick={() => toggle(!show)}>
            {show ? "Hide" : "Show"} original
          </button>
        )}
      </small>
      {(show || always) && <blockquote>{text}</blockquote>}
    </div>
  );
}
function exportText(pr, lang) {
  return [
    pr.name,
    "Original",
    pr.body,
    "",
    ...pr.rows.map((r) =>
      [
        labels[r.i] + " — " + r.status,
        r.quote,
        r.answer,
        r.status === "Confirmed"
          ? ""
          : questions[r.i][pos(lang)] || questions[r.i][0],
      ]
        .filter(Boolean)
        .join("\n"),
    ),
    "",
    "Checklist",
    ...pr.tasks.map((a) => (a.state === 2 ? "[x] " : "[ ] ") + a.title),
    "Clarity " + score(pr.rows) + "%",
    "Version " +
      pr.version +
      " · Approvals: " +
      (pr.approvals.join(", ") || "Pending"),
    ...(pr.history || []).map((h) => JSON.stringify(h)),
  ].join("\n");
}
export function CopyBar({ pr, notify, t, l }) {
  const text = exportText(pr, l);
  return (
    <div className="row wrap">
      <button
        className="alt"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            notify("Copied");
          } catch {
            notify("Use Download to save a copy.");
          }
        }}
      >
        <Copy />
        {t("Copy brief")}
      </button>
      <a
        className="alt"
        download={(pr.name || "Brief") + ".txt"}
        href={"data:text/plain;charset=utf-8," + encodeURIComponent(text)}
      >
        <Download />
        TXT
      </a>
    </div>
  );
}
export function Analyzer({
  guest = false,
  onTeamSave,
  revision: r,
  t,
  l,
  go,
  save,
  notify,
  role,
  prefs,
  ps,
}) {
  const dataProjectVersion = ps.find((a) => a.id === r?.id)?.version;
  const [body, input] = useState(r?.body || ""),
    [rows, update] = useState(r?.rows || null),
    [title, name] = useState(r?.name || ""),
    [due, setDue] = useState(r?.due || ""),
    [list, tasks] = useState(r?.tasks.map((x) => x.title).join("\n") || ""),
    [example, lang] = useState(["en", "kn", "te"].includes(l) ? l : "en");
  const patch = (i, v) => {
    if (i === 3 && v.answer !== undefined && due && v.answer !== due)
      setDue("");
    update(rows.map((a) => (i === a.i ? { ...a, ...v } : a)));
  };
  const pr = {
    ...r,
    name: title.trim(),
    due,
    body,
    rows,
    version: (r?.version || 0) + 1,
    approvals: [],
    tasks: list
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((title) => ({ title, state: 0 })),
  };
  async function create(e) {
    e.preventDefault();
    if (guest) return notify("Open the client portal to save a project.");
    if (!pr.name || !pr.tasks.length)
      return notify("Enter a project name and at least one task.");
    if (r && dataProjectVersion !== r.version)
      return notify(
        "A newer revision exists. Reopen the project before editing.",
      );
    const a = {
      id: uid(),
      person: 0,
      meetings: [],
      files: [],
      messages: [],
      ...pr,
      history: r
        ? [
            ...r.history,
            {
              version: r.version,
              body: r.body,
              due: r.due,
              rows: r.rows,
              approvals: r.approvals,
              times: r.times,
              tasks: r.tasks,
            },
          ]
        : [],
      times: [],
      cancel: false,
      paid: false,
      rating: null,
      proposal: null,
      change: null,
    };
    if (onTeamSave) return onTeamSave(a);
    if (r?.fromMessage) {
      const old = ps.find((x) => x.id === r.id);
      a.history[a.history.length - 1].rows = old.rows;
      delete a.fromMessage;
    }
    if (
      await save((d) => {
        d.projects = [a, ...d.projects.filter((x) => x.id !== a.id)];
        d.events.unshift({
          title: r ? "revised the brief" : "created a project",
          id: a.id,
          role,
          at: Date.now(),
        });
        d.seen = false;
      })
    )
      go(8, a);
  }
  function run() {
    if (!body.trim()) return notify("Paste a project request first.");
    const rr = analyze(body);
    if (due) {
      rr[3].answer = due;
      rr[3].status = "Confirmed";
    }
    update(rr);
    if (!title)
      name(
        /shop|ಅಂಗಡಿ|దుకాణ/i.test(body) && /web|ವೆಬ್|వెబ్/i.test(body)
          ? "Shop website"
          : body.slice(0, 42),
      );
    if (!list)
      tasks(
        rr
          .filter(
            (row) => row.status === "Confirmed" && [0, 1, 4].includes(row.i),
          )
          .map((row) => row.quote)
          .filter((s, i, x) => x.indexOf(s) === i)
          .join("\n") || "Review deliverables",
      );
  }
  return (
    <div className="stack">
      <section className="pane box stack">
        <div className="between wrap">
          <h2>
            {t("Project request")} ·{" "}
            {guest ? "Guest" : onTeamSave ? t("Team projects") : "Private demo"}
          </h2>
          <div className="row">
            <Select
              aria-label="Example language"
              values={{ en: "English", kn: langs.kn, te: langs.te }}
              value={example}
              onChange={(e) => lang(e.target.value)}
            />
            <button
              className="link"
              onClick={() => {
                input(samples[0][pos(example)]);
                update(null);
                tasks("");
              }}
            >
              {t("Use an example")}
            </button>
          </div>
        </div>
        <textarea
          maxLength={6000}
          rows="5"
          placeholder="Paste your client’s message here…"
          value={body}
          onChange={(e) => {
            input(e.target.value);
            update(null);
          }}
        />
        <div className="between wrap">
          <small>
            {body && langs[detect(body)] + " · "}Local rules · Stays on this
            device until saved
          </small>
          <button className="primary" disabled={!body.trim()} onClick={run}>
            <Sparkles />
            {t("Analyze brief")}
          </button>
        </div>
        {rows && detect(body) !== prefs.read && (
          <Translated
            text={body}
            target={prefs.read}
            auto={prefs.auto}
            always
          />
        )}
      </section>
      {rows && (
        <form onSubmit={create} className="stack">
          <section className="box pane">
            <div className="between wrap">
              <h2>
                {t("Clarity score")} · {score(rows)}%
              </h2>
              <CopyBar {...{ pr, t, l, notify }} />
            </div>
            <p>
              {rows.filter((x) => x.status === "Confirmed").length} /{" "}
              {rows.length} decisions clear. Review the original evidence and
              correct any errors. Confirmed items still need both approvals.
            </p>
            <Model
              task="brief"
              text={body}
              target={prefs.read}
              onEvidence={(item) => {
                patch(labels.indexOf(item.category), {
                  answer: item.quote,
                  status: "Unclear",
                });
              }}
            />
            {rows.map((row) => (
              <div className="decision" key={row.i}>
                <div className="between">
                  <strong>
                    {t(labels[row.i])}
                    {row.conflict && (
                      <small>{t("Conflicting")} · Check the original</small>
                    )}
                  </strong>
                  <Select
                    aria-label={labels[row.i]}
                    values={{
                      Confirmed: t("Confirmed"),
                      Unclear: t("Unclear"),
                      Missing: t("Missing"),
                      Conflicting: t("Conflicting"),
                    }}
                    value={row.status}
                    onChange={(e) => {
                      if (
                        e.target.value === "Confirmed" &&
                        !row.quote &&
                        !row.answer.trim()
                      )
                        return notify("Add an answer first.");
                      patch(row.i, { status: e.target.value });
                    }}
                  />
                </div>
                {row.evidence.map((s, i) => (
                  <blockquote key={i}>
                    {s}
                    {row.offsets?.[i] && (
                      <small>
                        Source characters {row.offsets[i][0] + 1}–
                        {row.offsets[i][1]}
                      </small>
                    )}
                  </blockquote>
                ))}
                {(row.status !== "Confirmed" || row.answer || !row.quote) && (
                  <label>
                    {questions[row.i][pos(l)] || questions[row.i][0]}
                    <input
                      maxLength={500}
                      value={row.answer}
                      placeholder={t("Add an answer")}
                      onChange={(e) =>
                        patch(row.i, {
                          answer: e.target.value,
                          status: e.target.value.trim()
                            ? /quickly|asap|soon|tbd|ಬೇಗ|త్వరగా|[?]/i.test(
                                e.target.value,
                              )
                              ? "Unclear"
                              : "Confirmed"
                            : analyze(body)[row.i].status,
                        })
                      }
                    />
                  </label>
                )}
              </div>
            ))}
          </section>
          <section className="pane box stack">
            <h2>{t("Brief")}</h2>
            <label>
              {t("Project name")}
              <input
                required
                maxLength={90}
                value={title}
                onChange={(e) => name(e.target.value)}
              />
            </label>
            <label>
              {t("Deadline")} · optional
              <input
                type="date"
                value={due}
                onChange={(e) => {
                  setDue(e.target.value);
                  if (e.target.value)
                    patch(3, { answer: e.target.value, status: "Confirmed" });
                }}
              />
            </label>
            <label>
              {t("Tasks")} · one per line
              <textarea
                value={list}
                required
                rows={5}
                maxLength={5000}
                onChange={(e) => tasks(e.target.value)}
              />
            </label>
            {r?.offer && (
              <small>
                Review the date and INR amount above. To change the price, edit
                the budget answer using a value such as ₹30000. Each revision
                requires two new approvals.
              </small>
            )}
            {r && (
              <p>
                A revision preserves the previous version and restarts approvals
                and task review.
              </p>
            )}
            {guest ? (
              <CopyBar pr={pr} t={t} l={l} notify={notify} />
            ) : (
              <button className="primary">
                {t(r ? "Save revision" : "Create project")}
              </button>
            )}
          </section>
        </form>
      )}
    </div>
  );
}
function Project(ctx) {
  const {
    t,
    p,
    l,
    role,
    client,
    edit,
    show,
    go,
    tab,
    setTab,
    setRevision,
    prefs,
    setMsg,
    notify,
    changeRole,
  } = ctx;
  const ready = p.approvals.length === 2,
    canApprove = p.approvals.length === (client ? 1 : 0);
  const [reason, setReason] = useState("");
  const revision = () => {
    go(2);
    setRevision(p);
  };
  const invite = () => go(5, p);
  return (
    <div className="stack">
      <div className="between wrap">
        <div className="row wrap">
          <span className="chip">{t(status(p))}</span>
          {avatar(p.person)}
          {people[p.person]} · v{p.version}
        </div>
        <div className="row wrap">
          <button className="alt" onClick={() => show("Profile")}>
            {t(role)}
            <ChevronDown />
          </button>
          <button className="alt" onClick={() => show("Schedule meeting")}>
            <Video />
            {t("Schedule meeting")}
          </button>
        </div>
      </div>
      <div className="tabs wrap">
        {["Brief", "Tasks", "Messages", "Files", "Agreement"].map((x) => (
          <button
            key={x}
            className={x === tab ? "active" : ""}
            onClick={() => {
              if (x === "Messages") go(3, p);
              else setTab(x);
            }}
          >
            {t(x)}
          </button>
        ))}
      </div>
      {tab === "Brief" && (
        <section className="pane box stack">
          <div className="between wrap">
            <h2>
              {t("Clarity score")} · {score(p.rows)}%
            </h2>
            <div className="row wrap">
              <CopyBar {...ctx} pr={p} />
              {!p.cancel && (
                <button className="primary" onClick={revision}>
                  <PenLine />
                  {t("Edit brief")}
                </button>
              )}
            </div>
          </div>
          <Translated
            text={p.body}
            target={prefs.read}
            auto={prefs.auto}
            always
          />
          {p.rows.map((r) => (
            <div className="fact" key={r.i}>
              <strong>{t(labels[r.i])}</strong>
              <div>
                {r.quote && (
                  <Translated
                    text={r.quote}
                    target={prefs.read}
                    auto={prefs.auto}
                    always
                  />
                )}
                {r.answer && (
                  <Translated
                    text={r.answer}
                    target={prefs.read}
                    auto={prefs.auto}
                    always
                  />
                )}
                {r.status !== "Confirmed" && (
                  <button
                    className="link left"
                    onClick={() => {
                      setMsg(
                        questions[r.i][pos(prefs.speak)] || questions[r.i][0],
                      );
                      go(3, p);
                    }}
                  >
                    {questions[r.i][pos(l)] || questions[r.i][0]}{" "}
                    <Send size={16} />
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
          <button className="primary" onClick={() => setTab("Agreement")}>
            Review agreement
          </button>
        </section>
      )}
      {tab === "Agreement" && (
        <section className="pane box stack">
          <h2>Scope agreement · v{p.version}</h2>
          <Translated
            text={p.body}
            target={prefs.read}
            auto={prefs.auto}
            always
          />
          {p.rows
            .filter((r) => r.answer)
            .map((r) => (
              <div key={r.i}>
                {t(labels[r.i])}
                <Translated
                  text={r.answer}
                  target={prefs.read}
                  auto={prefs.auto}
                  always
                />
              </div>
            ))}
          <p>
            {t("Deadline")} ·{" "}
            {p.due || p.rows[3].answer || "See original request"} ·{" "}
            {p.tasks.length} {t("Tasks")}
          </p>
          <details>
            <summary>Review deliverables</summary>
            {p.tasks.map((a, i) => (
              <p key={i}>{a.title}</p>
            ))}
          </details>
          {p.change && (
            <div className="warning">Requested change · {p.change}</div>
          )}
          {p.proposal && (
            <div className="warning">
              Offer · {p.proposal} · Include agreed changes in a revision.
            </div>
          )}
          {["Freelancer", "Client"].map((r, i) => (
            <div className="between" key={r}>
              <strong>{t(r)}</strong>
              {p.approvals.includes(r) ? (
                <span className="chip green">
                  {t("Approved")} {date(p.times?.[i], l, true)}
                </span>
              ) : (
                <span>Pending</span>
              )}
            </div>
          ))}
          {!p.cancel && (
            <>
              {score(p.rows) < 100 && (
                <p>Resolve all unclear and missing details before signing.</p>
              )}
              {canApprove && (
                <button
                  disabled={score(p.rows) < 100 || !!p.change}
                  className="primary"
                  onClick={() =>
                    edit((a) => {
                      a.approvals.push(role);
                      a.times = [...(a.times || []), Date.now()];
                    }, "approved version " + p.version)
                  }
                >
                  {t("Approve")} v{p.version} · {t(role)}
                </button>
              )}
              {!ready && !canApprove && (
                <button
                  className="alt"
                  onClick={() => changeRole(roleOther(role))}
                >
                  Demo · Switch to {t(roleOther(role))}
                </button>
              )}
              <div className="row wrap">
                <button className="alt" onClick={revision}>
                  {t("Edit brief")}
                </button>
                {client && !ready && (
                  <button className="alt" onClick={invite}>
                    {t("Find freelancers")}
                  </button>
                )}
                {client && (
                  <button
                    className="alt"
                    onClick={() => {
                      if (confirm("Cancel this project?"))
                        edit((a) => (a.cancel = true), "canceled the project");
                    }}
                  >
                    Cancel project
                  </button>
                )}
              </div>
              <div className="row wrap">
                <input
                  className="fit"
                  maxLength={300}
                  placeholder="Describe a proposed change"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
                <button
                  className="alt"
                  disabled={!reason.trim()}
                  onClick={() =>
                    edit((a) => (a.change = reason), "requested a change")
                  }
                >
                  Request changes
                </button>
              </div>
            </>
          )}
          {p.history.map((h) => (
            <details key={h.version}>
              <summary>
                Version {h.version} · {h.approvals.join(", ") || "Draft"}
              </summary>
              <p className="pre">{exportText(h, l)}</p>
            </details>
          ))}
        </section>
      )}
      {tab === "Tasks" && (
        <section className="pane box stack">
          <h2>
            {t("Submitted")} {px(p)}/{p.tasks.length} · {t("Approved")}{" "}
            {done(p)}/{p.tasks.length}
          </h2>
          {!ready && (
            <button className="link" onClick={() => setTab("Agreement")}>
              Both roles must approve the agreement first.
            </button>
          )}
          {p.tasks.map((a, i) => (
            <div key={i} className="between wrap task">
              <span>{a.title}</span>
              <div className="row">
                <small>
                  {["To do", t("Submitted"), t("Approved")][a.state]}
                </small>
                {ready &&
                  !p.cancel &&
                  (client && a.state === 1 ? (
                    <>
                      <button
                        className="alt"
                        onClick={() =>
                          edit(
                            (b) => (b.tasks[i].state = 0),
                            "returned " + a.title,
                          )
                        }
                      >
                        Return
                      </button>
                      <button
                        className="primary"
                        onClick={() =>
                          edit(
                            (b) => (b.tasks[i].state = 2),
                            "approved " + a.title,
                          )
                        }
                      >
                        {t("Approve")}
                      </button>
                    </>
                  ) : !client && !a.state ? (
                    <button
                      className="primary"
                      onClick={() =>
                        edit(
                          (b) => (b.tasks[i].state = 1),
                          "submitted " + a.title,
                        )
                      }
                    >
                      Submit
                    </button>
                  ) : null)}
              </div>
            </div>
          ))}
          {status(p) === "Completed" &&
            client &&
            (!p.paid ? (
              <button
                className="primary"
                onClick={() =>
                  edit((a) => (a.paid = true), "marked demo payment complete")
                }
              >
                Simulate payment · No money moves
              </button>
            ) : (
              <div className="row">
                Demo paid · Rate{" "}
                {Array.from({ length: 5 }, (_, i) => (
                  <button
                    className="icon"
                    key={i}
                    aria-label={i + 1 + " stars"}
                    onClick={() =>
                      edit((a) => (a.rating = i + 1), "rated the project")
                    }
                  >
                    <Star fill={p.rating > i ? "orange" : "none"} />
                  </button>
                ))}
              </div>
            ))}
        </section>
      )}
      {tab === "Files" && (
        <section className="box pane stack">
          <button className="primary" onClick={() => show("Upload file")}>
            <Upload />
            Upload file
          </button>
          {!p.files.length && <p>No files shared yet.</p>}
          {p.files.map((f) => (
            <a
              key={f.id}
              className="alt"
              href={"/api/files?id=" + f.id}
              download={f.name}
            >
              <Download />
              {f.name}
            </a>
          ))}
        </section>
      )}
    </div>
  );
}
async function upload(file, notify, voice = false) {
  if (!file.size || file.size > 5000000) {
    notify("Choose a non-empty file up to 5 MB.");
    return;
  }
  try {
    let r = await fetch("/api/files" + (voice ? "?voice=1" : ""), {
      method: "POST",
      body: file,
    });
    if (!r.ok) throw Error();
    return (await r.json()).id;
  } catch {
    notify("Upload failed. Try a smaller file or another format.");
  }
}
function Chat(ctx) {
  const {
    p,
    role,
    t,
    l,
    edit,
    prefs,
    projectPicker,
    notify,
    go,
    show,
    newMsg,
    setMsg,
    setRevision,
  } = ctx;
  const [text, write] = useState(newMsg),
    [read, setRead] = useState(prefs.read),
    [recording, record] = useState(false),
    [voice, attach] = useState(null),
    [corr, correct] = useState(null),
    [fixed, fix] = useState("");
  const recorder = useRef(),
    bottom = useRef(),
    stream = useRef();
  useEffect(() => {
    setRead(prefs.read);
  }, [prefs.read]);
  useEffect(() => {
    setMsg("");
    return () => {
      if (recorder.current) recorder.current.ondataavailable = null;
      stream.current?.getTracks().forEach((tr) => tr.stop());
    };
  }, []);
  useEffect(() => {
    bottom.current.scrollTop = bottom.current.scrollHeight;
  }, [p.messages.length]);
  async function send(e) {
    e.preventDefault();
    if (!text.trim() && !voice) return;
    const id = voice ? await upload(voice, notify, true) : null;
    if (voice && !id) return;
    if (
      await edit(
        (a) =>
          a.messages.push({
            text,
            voice: id,
            at: Date.now(),
            sender: role,
            read: false,
          }),
        "sent a message",
      )
    ) {
      write("");
      attach(null);
    }
  }
  async function audio() {
    if (recording) {
      recorder.current.stop();
      return;
    }
    try {
      const st = (stream.current = await navigator.mediaDevices.getUserMedia({
        audio: true,
      }));
      const r = (recorder.current = new MediaRecorder(st));
      r.ondataavailable = (e) => attach(e.data);
      r.onstop = () => {
        st.getTracks().forEach((tr) => tr.stop());
        record(false);
      };
      r.start();
      record(true);
      setTimeout(() => {
        if (r.state === "recording") r.stop();
      }, 60000);
    } catch {
      stream.current?.getTracks().forEach((tr) => tr.stop());
      notify("Microphone unavailable. Send text instead.");
    }
  }
  const [apply, setApply] = useState(-1);
  return (
    <section className="box pane chat">
      <div className="between wrap">
        {projectPicker}
        <div className="row">
          <button className="alt" onClick={() => go(8, p)}>
            <FileText />
            {t("Brief")}
          </button>
          <button
            aria-label="Schedule meeting"
            className="icon"
            onClick={() => show("Schedule meeting")}
          >
            <Video />
          </button>
          <button className="link" onClick={() => show("Profile")}>
            {t(role)}
            <ChevronDown />
          </button>
        </div>
      </div>
      <div className="between wrap">
        <label className="row">
          <Languages />
          <Select
            aria-label="Read in"
            values={langs}
            value={read}
            onChange={(e) => setRead(e.target.value)}
          />
        </label>
        <small>
          LinguaBridge · {prefs.auto ? "Auto" : "Manual"} · Local phrases &
          browser translation
        </small>
      </div>
      <div ref={bottom} className="thread" aria-live="polite">
        {p.messages.length === 0 && <p>Start a conversation about {p.name}.</p>}
        {p.messages.map((m, i) => (
          <div
            key={m.at}
            className={"bubble " + (role === m.sender ? "mine" : "")}
          >
            <small>
              {t(m.sender)} · {m.text && langs[detect(m.text)]} ·{" "}
              {date(m.at, l, true)}{" "}
              {role === m.sender && (m.read ? " · Read" : " · Sent")}
            </small>
            {m.voice && (
              <audio controls preload="none" src={"/api/files?id=" + m.voice} />
            )}
            {m.text && (
              <>
                <Translated
                  text={m.text}
                  target={read}
                  auto={prefs.auto}
                  correction={m.corrections?.[read]}
                  always={/[₹\d$]/.test(m.text)}
                />
                <div className="row wrap">
                  <button
                    className="icon"
                    title="Listen"
                    onClick={() => {
                      if (!window.speechSynthesis)
                        return notify("Speech synthesis unavailable");
                      const out = new SpeechSynthesisUtterance(
                        m.corrections?.[prefs.audio] ||
                          lookup(m.text, prefs.audio) ||
                          m.text,
                      );
                      out.lang = detect(out.text) + "-IN";
                      out.onerror = () =>
                        notify("No voice available for this language.");
                      speechSynthesis.speak(out);
                    }}
                  >
                    <Volume2 />
                  </button>
                  {read !== detect(m.text) && (
                    <button
                      className="icon"
                      title="Correct translation"
                      onClick={() => {
                        fix(
                          m.corrections?.[read] || lookup(m.text, read) || "",
                        );
                        correct(i);
                      }}
                    >
                      <PenLine />
                    </button>
                  )}
                  <button
                    className="link"
                    onClick={() => setApply(apply === i ? -1 : i)}
                  >
                    Use in brief
                  </button>
                </div>
              </>
            )}
            {i === apply && (
              <Select
                aria-label="Add answer to"
                value=""
                values={{
                  "": "Select a decision",
                  ...Object.fromEntries(labels.map((a, j) => [j, t(a)])),
                }}
                onChange={(e) => {
                  if (e.target.value === "") return;
                  let r = structuredClone(p);
                  r.fromMessage = true;
                  r.rows[+e.target.value].answer = m.text;
                  r.rows[+e.target.value].status = "Unclear";
                  go(2);
                  setRevision(r);
                }}
              />
            )}
          </div>
        ))}
      </div>
      {corr !== null && (
        <Dialog title="Correct translation" close={() => correct(null)}>
          <div className="stack">
            <blockquote>{p.messages[corr].text}</blockquote>
            <label>
              {langs[read]}
              <input
                maxLength={2000}
                value={fixed}
                onChange={(e) => fix(e.target.value)}
              />
            </label>
            <button
              className="primary"
              disabled={!fixed.trim()}
              onClick={async () => {
                if (
                  await edit((a) => {
                    const m = a.messages[corr];
                    m.corrections = { ...m.corrections, [read]: fixed };
                  }, "corrected a translation")
                )
                  correct(null);
              }}
            >
              {t("Save")}
            </button>
          </div>
        </Dialog>
      )}
      {voice && (
        <div className="between">
          Voice note ready · Add a transcript to translate it
          <button className="icon" onClick={() => attach(null)}>
            <Trash2 />
          </button>
        </div>
      )}
      <form onSubmit={send} className="row">
        <button
          type="button"
          aria-label="Voice message"
          onClick={audio}
          className={"icon " + (recording ? "danger" : "")}
        >
          {recording ? <Square /> : <Mic />}
        </button>
        <input
          value={text}
          maxLength={2000}
          placeholder={
            recording ? "Recording · 60s limit" : t("Write a message...")
          }
          onChange={(e) => write(e.target.value)}
        />
        <button
          aria-label={t("Send")}
          className="primary"
          disabled={recording || (!text.trim() && !voice)}
        >
          <Send />
        </button>
      </form>
    </section>
  );
}
function Market({ p, ps, client, edit, t, notify, go, projectPicker }) {
  const [query, find] = useState(""),
    [job, select] = useState(null);
  const roster = [
    [0, "UI/UX · Figma · React", "4.9"],
    [3, "Flutter · Android · Java", "4.8"],
    [2, "Shopify · E-commerce", "4.9"],
    [5, "Python · FastAPI · AI", "4.7"],
    [6, "Web design · Branding", "4.8"],
    [7, "React · Spring Boot", "4.9"],
  ];
  const jobs = ps.filter((x) => !x.cancel && (x.posted || x.invited));
  return (
    <div className="stack">
      <section className="box pane stack">
        <h2>
          {client ? "Invite a freelancer" : "Invitations & open projects"}
        </h2>
        <small>
          Private demo directory · Sample profiles, ratings and proposals stay
          in this workspace.
        </small>
        {client ? (
          <>
            <div className="between wrap">
              {projectPicker}
              <button
                className="primary"
                disabled={p.cancel || p.approvals.length > 0 || p.posted}
                onClick={() =>
                  edit((a) => (a.posted = true), "posted a project")
                }
              >
                {p.posted ? "Posted" : "Post project"}
              </button>
            </div>
            {p.approvals.length > 0 && (
              <div className="between wrap">
                <p>Choose a draft project to invite someone.</p>
                <button className="link" onClick={() => go(2)}>
                  {t("New brief")}
                </button>
              </div>
            )}
            <input
              placeholder="Search by name or skill"
              value={query}
              onChange={(e) => find(e.target.value)}
            />
          </>
        ) : (
          !jobs.length && (
            <p>
              No invitations yet. Use the client view to post a draft project.
            </p>
          )
        )}
      </section>
      {client ? (
        <div className="cards">
          {roster
            .filter(([i, skill]) =>
              (people[i] + skill).toLowerCase().includes(query.toLowerCase()),
            )
            .map(([i, skill, rating]) => (
              <section className="pane box stack" key={i}>
                {avatar(i, 64)}
                <h3>{people[i]}</h3>
                <p>{skill}</p>
                <span className="row">
                  <Star fill="#ffbe42" color="#ffbe42" />
                  {rating} · {i === 5 ? "Busy" : "Available"}
                </span>
                <button
                  className="alt"
                  disabled={
                    p.cancel ||
                    p.approvals.length > 0 ||
                    i === 5 ||
                    p.invited === people[i]
                  }
                  onClick={() =>
                    edit((a) => {
                      a.person = i;
                      a.invited = people[i];
                      a.proposal = null;
                    }, "invited " + people[i])
                  }
                >
                  {p.invited === people[i] ? "Invited" : "Invite"}
                </button>
              </section>
            ))}
        </div>
      ) : (
        jobs.map((a) => (
          <section className="box pane stack" key={a.id}>
            <h3>{a.name}</h3>
            <p>{a.body}</p>
            <div className="row wrap">
              <button className="alt" onClick={() => go(8, a)}>
                Open brief
              </button>
              <button
                className="primary"
                disabled={!!a.proposal || a.approvals.length > 0}
                onClick={() => select(a)}
              >
                {a.proposal || "Send proposal"}
              </button>
            </div>
          </section>
        ))
      )}
      {job && (
        <Dialog title="Propose a price and date" close={() => select(null)}>
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault();
              let { price, deadline } = Object.fromEntries(
                new FormData(e.target),
              );
              if (
                await edit(
                  (a) => (a.proposal = "₹" + price + " · " + deadline),
                  "submitted a proposal",
                  job,
                )
              )
                select(null);
            }}
          >
            <label>
              Price (₹)
              <input
                type="number"
                required
                name="price"
                min="1"
                max="99999999"
              />
            </label>
            <label>
              Delivery date
              <input type="date" name="deadline" required />
            </label>
            <button className="primary">Send proposal</button>
          </form>
        </Dialog>
      )}
    </div>
  );
}
function Notes({ meeting: m, edit, close, prefs, t, go, p }) {
  return (
    <div className="stack">
      <h3>{m.name}</h3>
      {!m.notes?.length ? (
        <p>No transcript saved.</p>
      ) : (
        <>
          {["Decision", "Question", "Action", "Scope change", "Caption"].map(
            (type) => {
              let rows = m.notes.filter((n) => n.type === type);
              return rows.length ? (
                <section key={type}>
                  <strong>
                    {type} · {rows.length}
                  </strong>
                  {rows.map((n, i) => (
                    <blockquote key={i}>
                      <small>{t(n.role)}</small>
                      <Translated
                        text={n.text}
                        target={prefs.read}
                        auto={prefs.auto}
                        always
                      />
                    </blockquote>
                  ))}
                </section>
              ) : null;
            },
          )}
          {m.notes.some((n) => n.type === "Scope change") && (
            <button
              className="primary"
              onClick={async () => {
                if (
                  await edit(
                    (a) =>
                      (a.change = m.notes
                        .filter((n) => n.type === "Scope change")
                        .map((n) => n.text)
                        .join("\n")),
                    "proposed a scope change",
                  )
                )
                  go(8, p, "Agreement");
              }}
            >
              Propose changes for review
            </button>
          )}
        </>
      )}
    </div>
  );
}
