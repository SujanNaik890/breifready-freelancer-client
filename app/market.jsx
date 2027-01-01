"use client";
import React, { useState } from "react";
import {
  BriefcaseBusiness,
  Search,
  Plus,
  Settings,
  FolderOpen,
  Video,
  LineChart,
} from "lucide-react";
import { analyze } from "./engine";
export const today = () =>
  new Date(Date.now() + 19800000).toISOString().slice(0, 10);
export const money = (n) => "₹" + Number(n).toLocaleString("en-IN");
const date = (n) =>
  new Date(n).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
export function Candidate({ who }) {
  if (!who) return null;
  return (
    <div className="br-candidate">
      <strong>{who.name}</strong> · @{who.handle}
      <p>
        {who.qualification}
        {who.experience ? " · " + who.experience : ""}
      </p>
      <p>{who.skills}</p>
      <small>
        {who.rating?.n
          ? Number(who.rating.stars).toFixed(1) +
            " / 5 from " +
            who.rating.n +
            " reviews"
          : "No reviews yet"}{" "}
        {who.portfolio && (
          <a
            target="_blank"
            className="link"
            rel="noopener noreferrer"
            href={who.portfolio}
          >
            View portfolio
          </a>
        )}
      </small>
    </div>
  );
}
export function Market({
  root,
  problem,
  local,
  client,
  edit,
  page,
  pick,
  pending,
  act,
  open,
}) {
  const { me, projects, people } = root;
  const mine = (x) => ["Client", "Freelancer"].includes(x.kind);
  const tabs = client
    ? ["My projects", "Proposals", "Freelancers"]
    : ["Find work", "My proposals", "My projects"];
  const [tab, show] = useState(tabs[0]),
    [q, find] = useState(""),
    [post, showPost] = useState(false);
  const bag =
    tab === "Freelancers"
      ? people
      : projects.filter((x) =>
          tab === "My projects"
            ? mine(x)
            : tab === "Proposals"
              ? x.pending > 0
              : tab === "My proposals"
                ? x.mine
                : !mine(x) && !x.mine,
        );
  const filtered = bag.filter((x) =>
    [x.title, x.name, x.client, x.listing, x.skills, x.qualification]
      .join(" ")
      .toLowerCase()
      .includes(q.toLowerCase()),
  );
  const active = projects.filter(
    (x) => mine(x) && !x.closed && x.total !== x.approved,
  );
  const progressCount = active.filter((x) => x.freelancer).length;
  const count = client
    ? projects.reduce((a, x) => a + (x.pending || 0), 0)
    : projects.filter((x) => x.mine === "Pending").length;
  if (post)
    return (
      <form
        className="box pane stack narrow"
        onSubmit={(e) => {
          e.preventDefault();
          const v = Object.fromEntries(new FormData(e.currentTarget));
          const body = v.summary.trim(),
            rows = analyze(body);
          rows[2] = { ...rows[2], status: "Confirmed", answer: "₹" + v.budget };
          rows[3] = { ...rows[3], status: "Confirmed", answer: v.due };
          const listing =
            body + "\nBudget " + money(v.budget) + " · Due " + v.due;
          act("new", {
            listing,
            brief: {
              body,
              name: v.title.trim(),
              rows,
              due: v.due,
              tasks: (v.tasks.trim() || v.title)
                .split("\n")
                .filter((x) => x.trim())
                .map((title) => ({ title })),
            },
          }).then((ok) => ok && open("Collaborators"));
        }}
      >
        <div className="between">
          <h2>Post a requirement</h2>
          <button
            className="link"
            type="button"
            onClick={() => showPost(false)}
          >
            Cancel
          </button>
        </div>
        <p>
          Freelancers can see your title, description, budget and deadline. Keep
          contact details and private files out of the listing.
        </p>
        <label>
          Project title
          <input
            name="title"
            required
            maxLength={90}
            placeholder="Online store for a bakery"
          />
        </label>
        <label>
          What do you need?
          <textarea
            name="summary"
            rows={5}
            required
            maxLength={1100}
            placeholder="Describe the deliverables and skills you need."
          />
        </label>
        <div className="br-columns">
          <label>
            Budget (₹)
            <input
              type="number"
              min="1"
              max="99999999"
              name="budget"
              required
            />
          </label>
          <label>
            Deadline
            <input type="date" min={today()} name="due" required />
          </label>
        </div>
        <label>
          Private checklist · one task per line
          <textarea
            rows={3}
            maxLength={4000}
            name="tasks"
            placeholder="Draft the storefront&#10;Connect the payment flow"
          />
        </label>
        {problem && (
          <p role="alert" className="warning">
            {problem}
          </p>
        )}
        <button disabled={pending} className="primary">
          Publish requirement
        </button>
      </form>
    );
  return (
    <div className="stack">
      <div className="br-welcome">
        <div className="br-kicker">
          {client ? "Client" : "Freelancer"} workspace
        </div>
        <h1>Welcome, {me.name}</h1>
        <p>
          {progressCount} assigned · {count} pending{" "}
          {count === 1 ? "proposal" : "proposals"}
        </p>
        <div className="row wrap">
          {client ? (
            <>
              <button className="primary" onClick={() => showPost(true)}>
                <Plus />
                Post requirement
              </button>
              <button className="alt" onClick={() => edit()}>
                Draft a brief
              </button>
            </>
          ) : (
            <button className="primary" onClick={() => show("Find work")}>
              <Search />
              Browse work
            </button>
          )}
          <button className="alt" onClick={() => page("Profile")}>
            <Settings />
            Profile
          </button>
        </div>
      </div>
      <div className="between wrap">
        <div className="tabs wrap">
          {tabs.map((n) => (
            <button
              key={n}
              className={n === tab ? "active" : ""}
              onClick={() => {
                find("");
                show(n);
              }}
            >
              {n}
            </button>
          ))}
        </div>
        <input
          className="fit"
          type="search"
          aria-label="Search"
          value={q}
          onChange={(e) => find(e.target.value)}
          placeholder={
            tab === "Freelancers" ? "Search skills or names" : "Search projects"
          }
        />
      </div>
      {problem && (
        <p role="alert" className="warning">
          {problem}
        </p>
      )}
      <section className="box pane">
        {filtered.length === 0 ? (
          <div className="teamEmpty">
            <span className="symbol violet">
              <FolderOpen />
            </span>
            <h2>
              {q
                ? "No matches"
                : tab === "My projects"
                  ? "No projects yet"
                  : tab === "Find work"
                    ? "No open requirements"
                    : tab === "Freelancers"
                      ? "No available freelancers"
                      : "No proposals yet"}
            </h2>
            <p>
              {q
                ? "Try another search."
                : client
                  ? "Post a requirement or start a private brief to invite a freelancer."
                  : "Your work board updates when clients post requirements or invite you."}
            </p>
          </div>
        ) : (
          filtered.map((x) =>
            tab === "Freelancers" ? (
              <div className="task" key={x.handle}>
                <Candidate who={x} />
                <small>
                  To invite this freelancer, open a draft and select
                  Collaborators.
                </small>
              </div>
            ) : (
              <button
                className="br-entry"
                key={x.id}
                onClick={() =>
                  pick(
                    x.id,
                    tab === "Proposals"
                      ? "Collaborators"
                      : x.freelancer && x.approvals === 2
                        ? "Tasks"
                        : "Brief",
                  )
                }
              >
                <span className="br-piece">
                  <BriefcaseBusiness />
                </span>
                <span className="br-entrytitle">
                  <strong>{x.title}</strong>
                  <small>
                    @{x.client} · {date(x.updated)} IST
                  </small>
                  {!mine(x) && x.listing && (
                    <span className="pre">{x.listing}</span>
                  )}
                  {mine(x) && x.lastUpdate && <span>{x.lastUpdate}</span>}
                  {x.meeting && !x.closed && (
                    <small>
                      <Video /> {x.meeting.replace("T", " ")} IST
                    </small>
                  )}
                </span>
                <span className="br-entrymeta">
                  <b>
                    {x.closed
                      ? "Closed"
                      : x.total && x.approved === x.total
                        ? "Delivered"
                        : x.freelancer
                          ? x.approvals === 2
                            ? "In progress"
                            : "Brief review"
                          : x.mine ||
                            (!mine(x)
                              ? x.kind
                              : x.pending
                                ? x.pending + " awaiting review"
                                : x.listing
                                  ? "Posted"
                                  : "Draft")}
                  </b>
                  {x.freelancer && (
                    <>
                      <progress
                        value={
                          x.approved === x.total
                            ? 100
                            : (x.progress ??
                              Math.round((x.approved * 100) / x.total))
                        }
                        max={100}
                      />
                      <small>
                        {x.approved === x.total
                          ? 100
                          : (x.progress ??
                            Math.round((x.approved * 100) / x.total))}
                        % · {x.approved}/{x.total} approved
                      </small>
                    </>
                  )}
                </span>
              </button>
            ),
          )
        )}
      </section>
      <small className="br-foot">
        {local ? "This computer" : "Private site"} · @{me.handle} ·{" "}
        {problem ? "Sync interrupted" : "Auto-refresh on"} · Latest 150 projects
      </small>
    </div>
  );
}
export function Progress({ p, act, pending }) {
  const approved = p.tasks.filter((x) => x.state === 2).length;
  const percent =
    approved === p.tasks.length
      ? 100
      : (p.progress?.percent ?? Math.round((approved * 100) / p.tasks.length));
  const report =
    p.role === "Freelancer" &&
    !p.cancel &&
    !p.receipt &&
    approved !== p.tasks.length;
  return (
    <section className="box pane br-progress">
      <div className="between wrap">
        <div className="row">
          <LineChart /> <strong>Project progress · {percent}%</strong>
        </div>
        <small>
          {approved} of {p.tasks.length} tasks approved
        </small>
      </div>
      <progress
        value={percent}
        max={100}
        aria-label="Reported project progress"
      />
      <div aria-live="polite">
        {p.progress ? (
          <>
            <p>{p.progress.note}</p>
            <small>
              Reported by @{p.freelancer} · {date(p.progress.at)} IST
            </small>
          </>
        ) : (
          <small>
            Until your freelancer reports progress, the percentage follows
            approved tasks.
          </small>
        )}
      </div>
      {report && (
        <details>
          <summary>Share a progress update</summary>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              const f = e.currentTarget;
              const v = Object.fromEntries(new FormData(f));
              act("progress", {
                note: v.note,
                percent: Number(v.percent),
              }).then((ok) => {
                if (ok) {
                  f.reset();
                  f.parentElement.open = false;
                }
              });
            }}
          >
            <label>
              Estimated completion (%)
              <input
                name="percent"
                type="number"
                required
                min="0"
                max="100"
                defaultValue={percent}
              />
            </label>
            <label>
              What changed?
              <textarea
                required
                name="note"
                maxLength={500}
                placeholder="Homepage complete. Waiting for product photos."
              />
            </label>
            <button className="primary" disabled={pending}>
              Post update
            </button>
          </form>
        </details>
      )}
      {p.updates?.length > 0 && (
        <details>
          <summary>Update history</summary>
          {p.updates.map((u) => (
            <div key={u.at} className="task">
              <strong>
                v{u.version} · {u.percent}%
              </strong>{" "}
              · {date(u.at)} IST<p>{u.note}</p>
            </div>
          ))}
        </details>
      )}
    </section>
  );
}
export function Compare({ p, act, open, translated, pending }) {
  const [order, sort] = useState("recent"),
    [reason, explain] = useState(null);
  const entries = [...p.offers].sort((a, b) =>
    order === "cost"
      ? a.price - b.price
      : order === "date"
        ? a.due.localeCompare(b.due)
        : b.at - a.at,
  );
  return (
    <div className="stack">
      <div className="between wrap">
        <h3>Proposals · {entries.length}</h3>
        {entries.length > 1 && (
          <select
            className="fit"
            aria-label="Sort proposals"
            value={order}
            onChange={(e) => sort(e.target.value)}
          >
            <option value="recent">Newest first</option>
            <option value="cost">Lowest price</option>
            <option value="date">Earliest delivery</option>
          </select>
        )}
      </div>
      {entries.map((o) => (
        <div key={o.handle} className="task stack">
          <div className="between wrap">
            <Candidate
              who={o.candidate || { name: "Freelancer", handle: o.handle }}
            />
            <div>
              <strong>{money(o.price)}</strong>
              <p>Delivery · {o.due}</p>
            </div>
          </div>
          {translated(o.note)}
          {o.status && o.status !== "Pending" ? (
            <small>
              {o.status} {o.reason}
            </small>
          ) : reason === o.handle ? (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                act("reject", {
                  handle: o.handle,
                  reason: new FormData(e.currentTarget).get("reason"),
                }).then((ok) => ok && explain(null));
              }}
            >
              <label>
                Reason shared with this applicant · optional
                <input name="reason" maxLength={300} />
              </label>
              <div className="row">
                <button className="alt danger" disabled={pending}>
                  Confirm rejection
                </button>
                <button
                  type="button"
                  className="link"
                  onClick={() => explain(null)}
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <div className="row wrap">
              <button
                className="primary"
                disabled={pending}
                onClick={() => {
                  if (
                    confirm(
                      "Share this project's full history with @" +
                        o.handle +
                        " for " +
                        money(o.price) +
                        " and close other proposals?",
                    )
                  )
                    act("accept", { handle: o.handle }).then(
                      (ok) => ok && open("Brief"),
                    );
                }}
              >
                Accept proposal
              </button>
              <button className="alt danger" onClick={() => explain(o.handle)}>
                Reject
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
