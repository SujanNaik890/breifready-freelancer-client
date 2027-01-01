"use client";
import React, { useState, useRef, useEffect } from "react";
import { Mic, MicOff, Video, VideoOff, PhoneOff, Send } from "lucide-react";
import { detect, langs } from "./engine";
import { interpret, prepare, releaseModels } from "./interpreter";
import {
  sendSignal,
  voiceConstraints,
  screenOptions,
  attachOffer,
  makeOffer,
  answerOffer,
  switchVideo,
  readQuality,
} from "./rtc";
export default function Call({
  team,
  rehearsal = false,
  consentChange,
  progressPanel,
  meeting: m,
  p,
  role,
  prefs,
  client,
  go,
  notify,
  edit,
  t,
}) {
  const signal = (id, obj) => sendSignal(team, id, obj);
  const [quality, measure] = useState(null),
    [blocked, block] = useState(false);
  const [status, report] = useState("Ready to join"),
    [joined, start] = useState(false),
    [active, connect] = useState(false),
    [mic, voice] = useState(true),
    [cam, video] = useState(true);
  const [consent, agree] = useState(false),
    [theirs, receive] = useState(false),
    [lines, show] = useState([]),
    [text, write] = useState(""),
    [kind, select] = useState("Caption"),
    [mode, audio] = useState("Captions"),
    [listen, record] = useState(false);
  const local = useRef(),
    remote = useRef(),
    peer = useRef(),
    media = useRef(),
    pipe = useRef(),
    rec = useRef(),
    live = useRef({}),
    epoch = useRef(0);
  const [devices, setDevices] = useState([]),
    [camera, chooseCamera] = useState(""),
    [microphone, chooseMic] = useState("");
  const [screen, sharing] = useState(false),
    [theirScreen, presenting] = useState(false),
    [config, configure] = useState(null),
    [incoming, sourceLang] = useState(""),
    [spoken, speakLang] = useState(prefs.speak),
    [target, readLang] = useState(prefs.audio),
    [preparing, waitModel] = useState(false);
  const capture = useRef(),
    sender = useRef(),
    queue = useRef(Promise.resolve()),
    sequence = useRef(0),
    wantSpeech = useRef(false);
  const endpoint = team
    ? "/api/meeting?team=" +
      encodeURIComponent(team) +
      "&id=" +
      encodeURIComponent(m.id)
    : "";
  useEffect(() => {
    if (!active) return;
    let stop = false;
    const timer = setInterval(async () => {
      try {
        const report = await peer.current?.getStats();
        if (!stop && report) measure(readQuality(report));
      } catch {}
    }, 1000);
    return () => {
      stop = true;
      clearInterval(timer);
    };
  }, [active]);
  const [grantValid, setGrant] = useState(true);
  const grant = team ? p.meetings.find((mt) => mt.id === m.id)?.consent : null;
  useEffect(() => {
    if (!team || !consent || !theirs) return;
    const expires =
      Math.min(grant?.Client || 0, grant?.Freelancer || 0) + 3600000;
    if (!grant?.Client || !grant?.Freelancer) return;
    const timer = setTimeout(
      () => {
        setGrant(false);
        agree(false);
        sendInfo({ consent: false });
        notify("Consent expired. Both participants must agree again.");
      },
      Math.max(0, expires - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [consent, theirs, grant?.Client, grant?.Freelancer]);
  const allowed = consent && theirs && active && grantValid;
  useEffect(() => {
    if (!team) return;
    let alive = true;
    fetch(endpoint, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((v) => alive && configure(v))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [endpoint]);
  function sendInfo(obj) {
    if (pipe.current?.readyState === "open")
      pipe.current.send(JSON.stringify(obj));
  }
  useEffect(() => {
    sendInfo({ language: spoken });
  }, [spoken, active]);
  function stopDictation() {
    wantSpeech.current = false;
    rec.current?.abort();
    record(false);
  }
  async function stopShare() {
    const c = capture.current;
    capture.current = null;
    c?.getTracks().forEach((tr) => tr.stop());
    if (local.current) local.current.srcObject = media.current;
    sharing(false);
    sendInfo({ screen: false });
    try {
      await switchVideo(sender.current, media.current?.getVideoTracks()[0]);
    } catch {
      notify("Camera unavailable. Rejoin to resume video.");
    }
  }
  async function share() {
    if (screen) return stopShare();
    if (!navigator.mediaDevices?.getDisplayMedia)
      return notify(
        "Screen sharing is unavailable on this device. Share files in the project instead.",
      );
    const run = epoch.current;
    try {
      const s = await navigator.mediaDevices.getDisplayMedia(screenOptions);
      if (run !== epoch.current || !live.current.active) {
        s.getTracks().forEach((t) => t.stop());
        return;
      }
      const v = s.getVideoTracks()[0];
      capture.current = s;
      v.onended = () => {
        if (capture.current === s) stopShare();
      };
      await switchVideo(sender.current, v, true);
      if (capture.current !== s) return;
      local.current.srcObject = s;
      sharing(true);
      sendInfo({ screen: true });
    } catch (err) {
      if (capture.current) await stopShare();
      notify("Screen sharing was cancelled or blocked.");
    }
  }
  async function enable() {
    waitModel(true);
    try {
      await prepare(incoming, target);
      notify("Browser interpretation is ready.");
    } catch (err) {
      notify(err.message);
    } finally {
      waitModel(false);
    }
  }
  useEffect(() => {
    navigator.mediaDevices
      ?.enumerateDevices?.()
      .then(setDevices)
      .catch(() => {});
  }, []);
  function reset() {
    cleanup();
    start(false);
    agree(false);
    receive(false);
    connect(false);
    report("Ready to join");
    audio("Captions");
    show([]);
    sharing(false);
    presenting(false);
    sourceLang("");
    record(false);
  }
  async function preview() {
    try {
      const run = epoch.current;
      const clip = await navigator.mediaDevices.getUserMedia({
        video: camera ? { deviceId: { exact: camera } } : true,
        audio: false,
      });
      if (!local.current || run !== epoch.current) {
        clip.getTracks().forEach((tr) => tr.stop());
        return;
      }
      media.current?.getTracks().forEach((tr) => tr.stop());
      media.current = clip;
      local.current.srcObject = clip;
      setDevices(await navigator.mediaDevices.enumerateDevices());
      report("Camera preview · Only you");
    } catch {
      notify("Preview unavailable. Try joining with audio only.");
    }
  }
  live.current = {
    allowed,
    mode,
    prefs,
    listen,
    active,
    spoken,
    target,
    config,
    mic,
  };
  function cleanup() {
    epoch.current++;
    measure(null);
    block(false);
    if (local.current) local.current.srcObject = null;
    if (remote.current) {
      remote.current.srcObject = null;
      remote.current.volume = 1;
    }
    sequence.current++;
    wantSpeech.current = false;
    capture.current?.getTracks().forEach((t) => t.stop());
    capture.current = null;
    releaseModels();
    rec.current?.abort();
    pipe.current = null;
    peer.current?.close();
    media.current?.getTracks().forEach((tr) => tr.stop());
    window.speechSynthesis?.cancel();
  }
  useEffect(() => () => cleanup(), []);
  useEffect(() => {
    if (!allowed || !mic) stopDictation();
    if (!allowed) {
      sequence.current++;
      window.speechSynthesis?.cancel();
      if (remote.current) remote.current.volume = 1;
    }
    if (!active && capture.current) stopShare();
  }, [allowed, mic, active]);
  function setup(ch) {
    pipe.current = ch;
    ch.onopen = () => {
      if (ch !== pipe.current) return;
      connect(true);
      report("Connected");
    };
    ch.onclose = () => {
      if (ch !== pipe.current) return;
      connect(false);
      receive(false);
      report("Disconnected. Both participants can reset and rejoin.");
      presenting(false);
      agree(false);
    };
    ch.onmessage = async (e) => {
      if (
        ch !== pipe.current ||
        typeof e.data !== "string" ||
        e.data.length > 5000
      )
        return;
      let msg;
      try {
        msg = JSON.parse(e.data);
      } catch {
        return;
      }
      if (!msg || typeof msg !== "object") return;
      if (typeof msg.screen === "boolean") {
        presenting(msg.screen);
        return;
      }
      if (
        typeof msg.language === "string" &&
        Object.hasOwn(langs, msg.language)
      ) {
        sourceLang(msg.language);
        return;
      }
      if (msg.consent !== undefined) {
        if (msg.consent !== true) {
          sequence.current++;
          window.speechSynthesis?.cancel();
        }
        receive(msg.consent === true);
        return;
      }
      const { allowed, prefs, mode } = live.current;
      if (
        !allowed ||
        typeof msg.text !== "string" ||
        !msg.text ||
        msg.text.length > 600 ||
        !["Decision", "Action", "Question", "Scope change", "Caption"].includes(
          msg.type,
        )
      )
        return;
      const text = msg.text;
      const from =
        typeof msg.lang === "string" && Object.hasOwn(langs, msg.lang)
          ? msg.lang
          : detect(text);
      const to = live.current.target;
      const id = crypto.randomUUID();
      const seq = sequence.current;
      const line = {
        text,
        type: msg.type,
        lang: from,
        role: client ? "Freelancer" : "Client",
        id,
        at: Date.now(),
        to,
      };
      show((a) => [...a, line].slice(-300));
      if (mode === "Original") return;
      const translated = interpret(
        text,
        from,
        to,
        live.current.config?.translator ? endpoint : null,
      ).catch(() => null);
      queue.current = queue.current
        .catch(() => {})
        .then(async () => {
          const out = await translated;
          if (
            !live.current.allowed ||
            seq !== sequence.current ||
            live.current.target !== to ||
            live.current.mode === "Original"
          )
            return;
          show((a) =>
            a.map((x) =>
              x.id === id
                ? {
                    ...x,
                    out: out || "Translation unavailable · check the original",
                  }
                : x,
            ),
          );
          if (!out || !["Translated", "Both"].includes(live.current.mode))
            return;
          if (!window.speechSynthesis) {
            notify("Voice unavailable. Read the translated caption.");
            return;
          }
          const voices = window.speechSynthesis.getVoices();
          const voice = voices.find((v) => v.lang.split(/[-_]/)[0] === to);
          if (!voice && voices.length) {
            notify("No installed voice for this language. Use captions.");
            return;
          }
          const u = new SpeechSynthesisUtterance(out);
          if (voice) u.voice = voice;
          u.lang = voice?.lang || to + "-IN";
          u.onerror = () => {
            if (remote.current) remote.current.volume = 1;
            if (live.current.allowed)
              notify(
                "Speech unavailable. The translated caption remains visible.",
              );
          };
          u.onstart = () => {
            if (live.current.mode === "Translated" && remote.current)
              remote.current.volume = 0.12;
          };
          u.onend = () => {
            if (remote.current) remote.current.volume = 1;
          };
          window.speechSynthesis.speak(u);
        });
    };
  }
  async function join(videoOn) {
    media.current?.getTracks().forEach((tr) => tr.stop());
    media.current = null;
    if (local.current) local.current.srcObject = null;
    const run = ++epoch.current;
    start(true);
    report("Requesting permission…");
    try {
      const st = await navigator.mediaDevices.getUserMedia({
        video: videoOn
          ? {
              ...(camera ? { deviceId: { exact: camera } } : {}),
              width: { ideal: 640 },
              height: { ideal: 400 },
            }
          : false,
        audio: voiceConstraints(microphone),
      });
      if (epoch.current !== run) {
        st.getTracks().forEach((t) => t.stop());
        return;
      }
      media.current = st;
      local.current.srcObject = st;
      video(videoOn);
      voice(true);
      const pc = (peer.current = new RTCPeerConnection({
        iceServers: config?.iceServers || [],
      }));
      if (client) sender.current = attachOffer(pc, st);
      const incomingStream = new MediaStream();
      pc.ontrack = (e) => {
        if (run === epoch.current && remote.current) {
          incomingStream.addTrack(e.track);
          if (remote.current.srcObject !== incomingStream)
            remote.current.srcObject = incomingStream;
          remote.current
            .play()
            .then(() => block(false))
            .catch((e) => {
              if (e.name === "NotAllowedError") block(true);
            });
        }
      };
      pc.onconnectionstatechange = () => {
        if (run !== epoch.current) return;
        if (pc.connectionState === "disconnected")
          report("Connection interrupted. Trying to reconnect…");
        if (
          pc.connectionState === "connected" &&
          pipe.current?.readyState === "open"
        )
          report("Connected");
        if (pc.connectionState === "failed") {
          connect(false);
          receive(false);
          agree(false);
          report(
            "Connection failed. Both participants should reset and rejoin. A relay may be required.",
          );
        }
      };
      report("Waiting for " + (client ? "freelancer" : "client") + "…");
      const id = m.id;
      const token = crypto.randomUUID();
      if (client) {
        setup(pc.createDataChannel("captions"));
        const sdp = await makeOffer(pc);
        if (run !== epoch.current) return;
        await signal(id + "-offer", { token, sdp });
      } else pc.ondatachannel = (e) => setup(e.channel);
      let previous = "";
      const deadline = Date.now() + 105000;
      while (Date.now() < deadline && epoch.current === run) {
        if (pc.connectionState === "connected") break;
        const incoming = await signal(id + (client ? "-answer" : "-offer"));
        if (epoch.current !== run) return;
        if (
          incoming?.sdp &&
          incoming.token !== previous &&
          (!client || incoming.token === token)
        ) {
          previous = incoming.token;
          if (client) await pc.setRemoteDescription(incoming.sdp);
          else {
            const answer = await answerOffer(pc, incoming.sdp, st);
            if (run !== epoch.current) return;
            sender.current = answer.sender;
            await signal(id + "-answer", { token: previous, sdp: answer.sdp });
          }
        }
        await new Promise((resolve) => setTimeout(resolve, 750));
      }
      if (epoch.current === run && pc.connectionState !== "connected") {
        cleanup();
        start(false);
        report("Connection timed out. Try again.");
      }
    } catch (err) {
      if (run === epoch.current) {
        cleanup();
        start(false);
        report(
          err.name === "NotAllowedError"
            ? "Microphone or camera blocked. Allow access in your browser and retry."
            : err.name === "NotFoundError"
              ? "No device available. Connect a microphone or try audio only."
              : err.name === "NotReadableError"
                ? "Another application may be using your device. Close it and retry."
                : err.message ||
                  "Unable to join. Check device permissions and connection.",
        );
      }
    }
  }
  function caption(s, type) {
    if (
      !live.current.allowed ||
      pipe.current?.readyState !== "open" ||
      !s.trim()
    )
      return;
    const line = {
      text: s.slice(0, 600),
      type,
      role,
      lang: live.current.spoken,
      at: Date.now(),
    };
    pipe.current.send(JSON.stringify(line));
    show((a) => [...a, line].slice(-300));
    if (type !== "Caption" || !wantSpeech.current) write("");
  }
  function dictate() {
    if (listen) {
      stopDictation();
      return;
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR)
      return notify("Speech recognition unavailable. Type captions instead.");
    try {
      const speech = (rec.current = new SR());
      speech.lang = spoken + "-IN";
      wantSpeech.current = true;
      speech.continuous = true;
      speech.onresult = (e) => {
        for (let i = e.resultIndex; i < e.results.length; i++)
          if (wantSpeech.current && e.results[i].isFinal)
            caption(e.results[i][0].transcript, "Caption");
      };
      speech.onerror = (e) => {
        wantSpeech.current = false;
        if (e.error !== "aborted")
          notify("Speech unavailable. Use typed captions.");
      };
      speech.onend = () => {
        if (rec.current !== speech) return;
        if (wantSpeech.current && live.current.allowed && live.current.mic) {
          setTimeout(() => {
            if (
              wantSpeech.current &&
              rec.current === speech &&
              live.current.allowed &&
              live.current.mic
            )
              try {
                speech.start();
              } catch {
                stopDictation();
              }
          }, 350);
        } else record(false);
      };
      speech.start();
      record(true);
    } catch {
      notify("Use typed captions on this device.");
    }
  }
  async function finish() {
    const notes = lines.map((n) => {
      if (n.type !== "Caption") return n;
      return {
        ...n,
        type: /[?？]$/.test(n.text)
          ? "Question"
          : /also need|additional|add an|ಕೂಡ|కూడా/i.test(n.text)
            ? "Scope change"
            : n.type,
      };
    });
    if (
      await edit((a) => {
        let mt = a.meetings.find((x) => x.id === m.id);
        mt.ended = true;
        mt.notes = notes;
      }, "saved meeting notes")
    )
      go(4);
  }
  return (
    <div className="stack">
      <section className="box pane stack">
        <div className="between wrap">
          <h2>
            {p.name} · {t(role)}
          </h2>
          <span role="status" className="chip">
            {status}
          </span>
        </div>
        {!joined && (
          <div className="row wrap">
            {["audioinput", "videoinput"].map((kind) => (
              <label key={kind}>
                {kind === "audioinput" ? "Microphone" : "Camera"}
                <select
                  value={kind === "audioinput" ? microphone : camera}
                  onChange={(e) =>
                    kind === "audioinput"
                      ? chooseMic(e.target.value)
                      : chooseCamera(e.target.value)
                  }
                >
                  <option value="">Default device</option>
                  {devices
                    .filter((d) => d.kind === kind && d.deviceId)
                    .map((d, i) => (
                      <option key={d.deviceId} value={d.deviceId}>
                        {d.label || "Device " + (i + 1)}
                      </option>
                    ))}
                </select>
              </label>
            ))}
          </div>
        )}
        <div className={"videos " + (theirScreen ? "br-present" : "")}>
          <video muted playsInline autoPlay ref={local} />
          <video
            aria-label="Other participant"
            playsInline
            autoPlay
            ref={remote}
          />
        </div>
        {blocked && (
          <button
            className="primary"
            onClick={() =>
              remote.current
                .play()
                .then(() => block(false))
                .catch(() => notify("Allow audio playback and retry."))
            }
          >
            Enable incoming sound
          </button>
        )}
        {active && quality && (
          <div className="mt-live">
            <span>Audio · {quality.received} packets</span>
            <span>Jitter · {quality.jitter ?? "—"} ms</span>
            <span>Loss · {quality.loss ?? "—"}%</span>
            <span>Round trip · {quality.rtt ?? "—"} ms</span>
            {quality.width > 0 && (
              <span>
                {quality.width} × {quality.height}
              </span>
            )}
          </div>
        )}
        <small>
          Private WebRTC call · Join the same meeting as the other role. Use
          headphones.{" "}
          {config?.iceServers?.length
            ? "Network assistance configured."
            : "Direct connection only. A shared network may be required."}{" "}
          No video recording.
        </small>
        <div className="row wrap">
          {!joined ? (
            <>
              <button className="alt" onClick={preview}>
                Preview camera
              </button>
              <button className="primary" onClick={() => join(true)}>
                <Video />
                Join with video
              </button>
              <button className="alt" onClick={() => join(false)}>
                Audio only
              </button>
            </>
          ) : (
            <>
              <button
                className="alt"
                disabled={!media.current}
                onClick={() => {
                  media.current
                    .getAudioTracks()
                    .forEach((a) => (a.enabled = !mic));
                  voice(!mic);
                }}
              >
                {mic ? <Mic /> : <MicOff />}
                {mic ? "Mute" : "Unmute"}
              </button>
              <button
                className="alt"
                disabled={screen || !media.current?.getVideoTracks().length}
                onClick={() => {
                  media.current
                    .getVideoTracks()
                    .forEach((a) => (a.enabled = !cam));
                  video(!cam);
                }}
              >
                {cam ? <Video /> : <VideoOff />}
                {cam ? "Stop video" : "Start video"}
              </button>
            </>
          )}
          {active && (
            <button className="primary" onClick={share}>
              {screen ? "Stop sharing" : "Share screen"}
            </button>
          )}
          {joined && (
            <button className="alt" onClick={reset}>
              Reset connection
            </button>
          )}
          <button className="alt danger" onClick={() => go(4)}>
            <PhoneOff />
            Leave
          </button>
        </div>
      </section>
      {progressPanel}
      <section className="box pane stack">
        <h2>LinguaBridge · Captions</h2>
        {team && !config && (
          <small>
            Checking meeting access. If this persists, leave and rejoin.
          </small>
        )}
        <label className="row">
          <input
            type="checkbox"
            disabled={!active || (!!team && !config)}
            checked={consent}
            onChange={async (e) => {
              const value = e.target.checked;
              if (!value) {
                agree(false);
                pipe.current.send(JSON.stringify({ consent: false }));
                window.speechSynthesis?.cancel();
              }
              if (team && !(await consentChange(value))) return;
              if (value && pipe.current.readyState === "open") {
                setGrant(true);
                agree(true);
                pipe.current.send(JSON.stringify({ consent: true }));
              }
            }}
          />
          {rehearsal
            ? "I agree to captions and translation for this test."
            : "I agree to captions, translation and optional saving of these notes for this meeting."}
        </label>
        <small>
          Speech recognition may send audio to your browser provider.
          {config?.translator
            ? "When you agree, unsupported phrases may be sent to Microsoft Translator."
            : window.briefReadyLocalModel
              ? "When you agree, unsupported phrases may use the configured local model."
              : "Translation uses supported phrases and enabled browser models."}{" "}
          Untranslated speech stays in its original language.{" "}
          {allowed
            ? "Both participants agreed."
            : "Both participants must connect and agree."}
        </small>
        {allowed && (
          <>
            <div className="row wrap">
              <label>
                I speak
                <select
                  disabled={listen}
                  value={spoken}
                  onChange={(e) => speakLang(e.target.value)}
                >
                  {Object.entries(langs).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Translate for me
                <select
                  value={target}
                  onChange={(e) => {
                    window.speechSynthesis?.cancel();
                    readLang(e.target.value);
                  }}
                >
                  {Object.entries(langs).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
              <button disabled={!mic} className="alt" onClick={dictate}>
                {listen ? "Stop sharing speech" : "Share speech as captions"} ·{" "}
                {langs[spoken]}
              </button>
              <label>
                Playback{" "}
                <select
                  value={mode}
                  onChange={(e) => {
                    window.speechSynthesis?.cancel();
                    if (remote.current) remote.current.volume = 1;
                    audio(e.target.value);
                  }}
                >
                  {["Original", "Captions", "Translated", "Both"].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
            </div>
            <small>
              Each speaker starts speech captions on their own device. Choose
              Translated to lower the original voice while interpretation plays.
              Captions keep the latest 300 lines.
            </small>
            {incoming && incoming !== target && (
              <button className="alt" disabled={preparing} onClick={enable}>
                {preparing
                  ? "Preparing…"
                  : "Enable browser translation · " +
                    langs[incoming] +
                    " to " +
                    langs[target]}
              </button>
            )}
            <div aria-live="polite" className="br-captions">
              {lines.slice(-10).map((n, i) => (
                <blockquote key={n.id || n.at + "-" + i}>
                  <small>
                    {n.role} · {n.type} · {langs[n.lang]}
                  </small>
                  {n.text}
                  {n.out && n.text !== n.out && (
                    <p>
                      <strong>{langs[n.to]}</strong> · {n.out}
                    </p>
                  )}
                </blockquote>
              ))}
            </div>
            <form
              className="row wrap"
              onSubmit={(e) => {
                e.preventDefault();
                caption(text, kind);
              }}
            >
              <select
                style={{ width: "auto" }}
                aria-label="Note type"
                value={kind}
                onChange={(e) => select(e.target.value)}
              >
                {[
                  "Caption",
                  "Decision",
                  "Action",
                  "Question",
                  "Scope change",
                ].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
              <input
                style={{ flex: 1, minWidth: 120 }}
                maxLength={600}
                placeholder="Type a caption…"
                value={text}
                onChange={(e) => write(e.target.value)}
              />
              <button className="primary">
                <Send />
                {t("Send")}
              </button>
            </form>
            {!rehearsal && (
              <button
                className="primary"
                disabled={!lines.length}
                onClick={finish}
              >
                End and save grouped notes
              </button>
            )}
          </>
        )}
      </section>
    </div>
  );
}
