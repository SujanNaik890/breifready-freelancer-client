"use client";
import React, { useState, useRef, useEffect, lazy, Suspense } from "react";
import {
  AudioLines,
  Volume2,
  Mic,
  Video,
  ScreenShare,
  ScreenShareOff,
  Check,
  RefreshCw,
  Activity,
  ShieldCheck,
  Clipboard,
  MonitorPlay,
  Square,
  Radio,
  Users,
} from "lucide-react";
import { buildLab } from "./meeting-lab";
const Call = lazy(() => import("./call"));
const checks = [
  "Connect two peers",
  "Receive audio and video",
  "Switch to a sample screen",
  "Restore the video feed",
];
const base = { step: 0, ready: false, connected: false, stats: {} };
function Lab({ account, onPair }) {
  const ref = useRef(),
    viewer = useRef(),
    [s, set] = useState(base),
    [action, using] = useState(""),
    [hint, warning] = useState("");
  const [heard, confirm] = useState(false);
  useEffect(() => {
    const close = () => {
      ref.current?.stop();
      ref.current = null;
      set(base);
    };
    window.addEventListener("pagehide", close);
    return () => {
      ref.current?.stop();
      window.removeEventListener("pagehide", close);
    };
  }, []);
  function end() {
    ref.current?.stop();
    ref.current = null;
    set(base);
    using("");
    warning("");
    confirm(false);
  }
  async function start(deviceOnly = false) {
    end();
    const run = (ref.current = buildLab(
      viewer.current,
      (data) => set((v) => ({ ...v, ...data })),
      account,
    ));
    set({ ...base, running: true });
    try {
      await run.start(deviceOnly);
    } catch (e) {
      if (ref.current === run) {
        run.stop();
        set((v) => ({
          ...v,
          running: false,
          error: e.message,
          connected: false,
        }));
      }
    }
  }
  async function handle(fn) {
    const run = ref.current;
    if (!run || action) return;
    using(fn);
    warning("");
    try {
      await run[fn]();
    } catch (e) {
      if (ref.current === run)
        warning(
          e.name === "NotAllowedError"
            ? "Permission was declined or the picker was closed. You can retry."
            : e.name === "NotFoundError"
              ? "Device unavailable. Connect it and try again."
              : e.message,
        );
    } finally {
      if (ref.current === run) using("");
    }
  }
  const stats = s.stats;
  const controls = [
    ["play", Volume2, s.playing ? "Stop tone" : "Test speaker"],
    ["microphone", Mic, s.mic ? "Stop mic" : "Test mic"],
    ["webcam", Video, s.camera ? "Stop camera" : "Test camera"],
    [
      "share",
      s.display ? ScreenShareOff : ScreenShare,
      s.display ? "Stop sharing" : "Share screen",
    ],
  ];
  return (
    <div className="mt-grid">
      <div className="mt-left">
        <section className="mt-stage">
          <video
            playsInline
            muted
            autoPlay
            ref={viewer}
            aria-label={
              s.deviceOnly
                ? "Local device preview"
                : "Video received over the test connection"
            }
          />
          {(!s.running || (!s.stats.frames && !s.deviceOnly)) && (
            <div className="mt-wave">
              <div className="mt-rings">
                <AudioLines />
              </div>
              <h2>
                {s.error
                  ? "Check interrupted"
                  : s.running
                    ? "Connecting…"
                    : "Ready for a test call?"}
              </h2>
              <p>
                {s.error ||
                  "Start with a generated tone and moving image. No camera or microphone needed."}
              </p>
            </div>
          )}
          <span className="mt-tag">
            <i className={s.connected ? "on" : ""} />
            {s.deviceOnly
              ? "Local only"
              : s.connected
                ? "Connected"
                : s.running
                  ? "Connecting"
                  : "Standby"}
          </span>
          {s.running && (
            <span className="mt-tag mt-receiver">
              {s.display
                ? "Shared screen"
                : s.camera
                  ? "Camera"
                  : s.deviceOnly
                    ? "Local preview"
                    : "Receiver preview"}
            </span>
          )}
        </section>
        <div className="mt-controls">
          {controls.map(([fn, Icon, label]) => (
            <button
              key={fn}
              className="alt"
              disabled={
                !s.ready ||
                !!action ||
                (fn === "webcam" && s.display) ||
                (fn === "play" && s.mic)
              }
              onClick={() => handle(fn)}
            >
              <Icon />
              {label}
            </button>
          ))}
        </div>
        {hint && (
          <p className="warning" role="alert">
            {hint}
          </p>
        )}
        {s.mic && (
          <div className="mt-meter">
            <span>Speak into your mic. Watch the level.</span>
            <meter
              min="0"
              max="100"
              value={s.level || 0}
              aria-label="Mic level"
            />
          </div>
        )}
        {s.ready && (
          <label className="row mt-heard">
            <input
              type="checkbox"
              checked={heard}
              onChange={(e) => confirm(e.target.checked)}
            />
            I heard the test tone clearly.
          </label>
        )}
        <section className="box mt-readout">
          <div className="between">
            <h3>
              <Activity />
              Connection quality
            </h3>
            <small>
              {s.deviceOnly
                ? "Local preview only"
                : s.running
                  ? s.moving
                    ? "Receiving media"
                    : "Waiting for packets"
                  : "No active call"}
            </small>
          </div>
          <div className="mt-metrics">
            {[
              ["Round trip", stats.rtt, "ms"],
              ["Audio jitter", stats.jitter, "ms"],
              ["Audio loss", stats.loss, "%"],
              ["Decoded frames", stats.frames, ""],
            ].map(([k, n, u]) => (
              <div key={k}>
                <small>{k}</small>
                <strong>
                  {n == null ? "—" : n}
                  <span>{n != null ? " " + u : ""}</span>
                </strong>
              </div>
            ))}
          </div>
          {s.running && !s.deviceOnly && (
            <small>
              {stats.received ?? 0} audio packets received · {stats.lost ?? "—"}{" "}
              lost · {stats.width || "—"} × {stats.height || "—"} px
            </small>
          )}
        </section>
      </div>
      <div className="mt-right">
        <section className="box mt-panel">
          <div className="between">
            <h2>Automatic check</h2>
            <span className="mt-score">{s.step} / 4</span>
          </div>
          <p>
            {account
              ? "Uses your private signaling channel and two peers in this tab."
              : "Uses two WebRTC peers inside this tab."}
          </p>
          <div className="mt-steps" aria-live="polite">
            {checks.map((text, i) => (
              <div
                key={text}
                className={
                  s.step > i
                    ? "ok"
                    : s.step === i && s.running && !s.deviceOnly
                      ? "checking"
                      : ""
                }
              >
                <span>{s.step > i ? <Check /> : i + 1}</span>
                {text}
              </div>
            ))}
          </div>
          {s.deviceOnly ? (
            <p role="status">
              Your devices are running locally. No connection or network quality
              has been verified.
            </p>
          ) : (
            s.ready && (
              <div className="mt-done">
                {s.connected ? "Media reached the receiver." : "Test stopped."}{" "}
                Use the device controls to check your hardware.
              </div>
            )
          )}
          {(!s.running || s.ready || s.error) && (
            <button
              className="primary"
              disabled={account === null}
              onClick={() => start()}
            >
              {s.step || s.error ? <RefreshCw /> : <Radio />}
              {s.step || s.error ? "Run again" : "Start check"}
            </button>
          )}
          {!s.running && (
            <button className="alt" onClick={() => start(true)}>
              <MonitorPlay />
              Check devices only
            </button>
          )}
          {s.running && (
            <button className="alt" onClick={end}>
              <Square />
              End test
            </button>
          )}
        </section>
        <section className="box mt-panel">
          <h3>
            <Users />
            Try both sides
          </h3>
          <p>
            Open the real meeting interface in two tabs under the same login.
            Use headphones to prevent feedback.
          </p>
          {account ? (
            <button
              className="alt"
              onClick={() => {
                end();
                onPair();
              }}
            >
              Create test room
            </button>
          ) : (
            <a className="link" href="/">
              Sign in for a two-tab test
            </a>
          )}
        </section>
        <div className="mt-note">
          <ShieldCheck />
          Your microphone, camera and screen stay off until you select them.
          This test saves no video or audio.
        </div>
      </div>
    </div>
  );
}
function Paired({ id, client }) {
  const [hint, warn] = useState("");
  const link = "/meeting-test?peer=" + id;
  const role = client ? "Client" : "Freelancer";
  return (
    <div className="stack br-board" style={{ paddingTop: 0 }}>
      <div className="box pane between wrap">
        <div>
          <strong>{role} test window</strong>
          <p>
            {client
              ? "Open the freelancer side, then join in both windows."
              : "Join here and in the client window. Use headphones."}
          </p>
        </div>
        {client && (
          <div className="row wrap">
            <a
              href={link}
              target="_blank"
              rel="noopener noreferrer"
              className="primary"
            >
              Open freelancer side
            </a>
            <button
              className="alt"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(location.origin + link);
                  warn("Copied. Open the link under this same account.");
                } catch {
                  warn("Copy the freelancer link from the button.");
                }
              }}
            >
              <Clipboard />
              Copy link
            </button>
          </div>
        )}
      </div>
      {hint && (
        <div role="status" className="warning">
          {hint}
        </div>
      )}
      <Suspense fallback={<p>Opening test room…</p>}>
        <Call
          rehearsal
          role={role}
          client={client}
          p={{ name: "Private test call" }}
          meeting={{ id }}
          prefs={{ speak: "en", audio: "en", read: "en" }}
          notify={warn}
          t={(x) => x}
          go={() => location.assign("/meeting-test")}
        />
      </Suspense>
    </div>
  );
}
export default function MeetingTest({ local = false }) {
  const [account, auth] = useState(local ? null : true),
    [pair, room] = useState(null);
  useEffect(() => {
    if (local)
      fetch("/session")
        .then((r) => r.json())
        .then((x) => auth(!!x.user))
        .catch(() => auth(false));
    const params = new URLSearchParams(location.search);
    const id = params.get("host") || params.get("peer");
    if (id && /^[a-f0-9-]{36}$/.test(id))
      room({ id, client: params.has("host") });
  }, []);
  return (
    <div className="mt-shell">
      <div className="br-nav">
        <div className="br-container between">
          <a className="br-brand" href="/">
            <img src="/favicon.svg" alt="" width="36" height="36" />
            BriefReady
          </a>
          <a href="/" className="alt">
            Workspaces
          </a>
        </div>
      </div>
      <div className="br-container mt-main">
        <div className="mt-title">
          <div className="br-kicker">Meeting tools</div>
          <h1>{pair && account ? "Two-window test" : "Meeting check"}</h1>
          <p>
            {pair && account
              ? "Use the same account on both sides. Nothing is added to your projects."
              : "Check the connection first, then try your speaker, microphone and screen."}
          </p>
        </div>
        {pair && account ? (
          <Paired {...pair} />
        ) : (
          <Lab
            account={account}
            onPair={() =>
              location.assign("/meeting-test?host=" + crypto.randomUUID())
            }
          />
        )}
      </div>
    </div>
  );
}
