import {
  answerOffer,
  attachOffer,
  makeOffer,
  readQuality,
  screenOptions,
  sendSignal,
  switchVideo,
  voiceConstraints,
} from "./rtc";
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export function buildLab(preview, update, account) {
  let closed = false,
    ctx,
    source,
    tx,
    rx,
    sender,
    input,
    display,
    timer,
    osc,
    tone,
    screenBusy = false,
    channel,
    toneTimeout,
    sampleTrack,
    camera;
  const tracks = new Set(),
    timers = new Map(),
    started = performance.now();
  const guarded = (patch) => {
    if (!closed) update(patch);
  };
  const check = () => {
    if (closed) throw Error("Test ended.");
  };
  function keep(track) {
    if (closed) track.stop();
    check();
    tracks.add(track);
    return track;
  }
  function stop() {
    if (closed) return;
    closed = true;
    clearTimeout(toneTimeout);
    clearInterval(timer);
    timers.forEach((t) => clearInterval(t));
    preview.muted = true;
    preview.pause();
    preview.srcObject = null;
    tracks.forEach((t) => t.stop());
    tx?.close();
    rx?.close();
    osc?.stop();
    ctx?.close().catch(() => {});
  }
  async function until(fn, thing, ms = 7000) {
    const deadline = performance.now() + ms;
    while (true) {
      check();
      if (await fn()) return;
      if (performance.now() > deadline)
        throw Error("Timed out waiting for " + thing + ".");
      await pause(80);
    }
  }
  function pattern(width, height, share) {
    const cv = document.createElement("canvas");
    cv.width = width;
    cv.height = height;
    const c = cv.getContext("2d");
    function draw() {
      const t = performance.now() / 620;
      const bg = c.createLinearGradient(0, 0, width, height);
      bg.addColorStop(0, share ? "#103843" : "#241950");
      bg.addColorStop(1, share ? "#105e6a" : "#5234a2");
      c.fillStyle = bg;
      c.fillRect(0, 0, width, height);
      c.strokeStyle = "#ffffff12";
      c.lineWidth = 1;
      for (let x = 0; x < width; x += 32) {
        c.beginPath();
        c.moveTo(x, 0);
        c.lineTo(x, height);
        c.stroke();
      }
      for (let y = 0; y < height; y += 32) {
        c.beginPath();
        c.moveTo(0, y);
        c.lineTo(width, y);
        c.stroke();
      }
      const size = width / 80;
      for (let i = 0; i < 53; i++) {
        const h =
          size *
          (1 +
            Math.abs(Math.sin(i * 0.27 + t) * Math.sin(i * 0.12 - t)) *
              (1 - Math.abs(i - 26) / 27) *
              12);
        c.fillStyle = share ? "#74f4d5" : "#cab7ff";
        c.beginPath();
        c.roundRect(
          width / 2 + size * (i - 26),
          height * 0.425 - h / 2,
          size * 0.5,
          h,
          size * 0.24,
        );
        c.fill();
      }
      c.fillStyle = "white";
      c.textAlign = "center";
      c.font = "600 " + Math.floor(width * 0.039) + "px sans-serif";
      c.fillText(
        share ? "Sample presentation" : "Test audio + video",
        width / 2,
        height * 0.71,
      );
      c.font = Math.floor(width * 0.023) + "px sans-serif";
      c.fillStyle = "#e8defb";
      c.fillText(
        width +
          " × " +
          height +
          "   /   " +
          ((performance.now() - started) / 1000).toFixed(1) +
          " s",
        width / 2,
        height * 0.81,
      );
    }
    draw();
    const track = keep(cv.captureStream(15).getVideoTracks()[0]);
    timers.set(track, setInterval(draw, 70));
    return track;
  }
  let stats = {},
    lastPackets = 0,
    lastEnergy = 0,
    hasLevel = false;
  async function refresh() {
    if (closed || !rx) return;
    stats = readQuality(await rx.getStats());
    const delta = Math.max(0, (stats.energy ?? 0) - lastEnergy);
    const moving = stats.received > lastPackets;
    if (moving && delta > 0) hasLevel = true;
    guarded({
      stats,
      level: Math.min(
        100,
        Math.round(
          100 * Math.sqrt(Math.max(stats.level ?? 0, Math.sqrt(delta / 0.35))),
        ),
      ),
      moving,
    });
    lastPackets = stats.received;
    lastEnergy = stats.energy ?? 0;
  }
  async function start(deviceOnly = false) {
    if ((!deviceOnly && !window.RTCPeerConnection) || !window.AudioContext)
      throw Error(
        "This browser needs WebRTC and Web Audio. Open the page in Chrome.",
      );
    ctx = new AudioContext();
    await ctx.resume();
    check();
    const dest = ctx.createMediaStreamDestination(),
      gain = ctx.createGain();
    osc = ctx.createOscillator();
    osc.frequency.value = 440;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(dest);
    osc.start();
    tone = keep(dest.stream.getAudioTracks()[0]);
    sampleTrack = pattern(640, 360, false);
    const local = new MediaStream([tone, sampleTrack]);
    if (deviceOnly) {
      preview.muted = true;
      preview.srcObject = local;
      await preview.play();
      check();
      sender = {
        replaceTrack: async (track) => {
          check();
          preview.srcObject = new MediaStream([tone, track]);
          await preview.play();
        },
      };
      let monitor;
      const meter = ctx.createAnalyser();
      meter.fftSize = 2048;
      const samples = new Float32Array(meter.fftSize);
      source = {
        replaceTrack: async (track) => {
          check();
          monitor?.disconnect();
          monitor = null;
          if (track !== tone) {
            monitor = ctx.createMediaStreamSource(new MediaStream([track]));
            monitor.connect(meter);
          }
        },
      };
      timer = setInterval(() => {
        if (!monitor) return;
        meter.getFloatTimeDomainData(samples);
        const power =
          samples.reduce((sum, n) => sum + n * n, 0) / samples.length;
        guarded({ level: Math.min(100, Math.round(260 * Math.sqrt(power))) });
      }, 100);
      guarded({ ready: true, deviceOnly: true });
      return;
    }
    tx = new RTCPeerConnection({ iceServers: [] });
    rx = new RTCPeerConnection({ iceServers: [] });
    channel = tx.createDataChannel("captions");
    let echo = false;
    channel.onopen = () => channel.send("ready");
    channel.onmessage = (e) => {
      if (e.data === "ready") echo = true;
    };
    const stream = new MediaStream();
    preview.muted = true;
    preview.srcObject = stream;
    rx.ontrack = (e) => {
      if (!closed) {
        stream.addTrack(e.track);
        preview.play().catch(() => {});
      }
    };
    rx.ondatachannel = (e) => {
      e.channel.onmessage = (ev) => e.channel.send(ev.data);
    };
    sender = attachOffer(tx, local);
    source = tx.getSenders().find((s) => s.track?.kind === "audio");
    const id = crypto.randomUUID();
    async function exchange(kind, sdp) {
      if (!account) return sdp;
      const path = id + "-" + kind;
      await sendSignal(null, path, { token: id, sdp });
      check();
      const res = await sendSignal(null, path);
      if (res?.token !== id || !res.sdp)
        throw Error("Could not read the private session. Reload and retry.");
      return res.sdp;
    }
    const offer = await exchange("offer", await makeOffer(tx));
    check();
    const reply = await answerOffer(rx, offer, new MediaStream());
    await tx.setRemoteDescription(await exchange("answer", reply.sdp));
    await until(
      () => echo && rx.connectionState === "connected",
      "the media connection",
    );
    guarded({
      connected: true,
      ms: Math.round(performance.now() - started),
      step: 1,
    });
    timer = setInterval(() => refresh().catch(() => {}), 350);
    await until(
      () =>
        stats.received > 10 &&
        stats.frames > 1 &&
        (hasLevel || stats.energy === null),
      "audio and video packets",
    );
    guarded({ audio: true, step: 2 });
    await pause(1000);
    check();
    const before = stats.frames,
      packets = stats.received;
    const slide = pattern(960, 540, true);
    await switchVideo(sender, slide, true);
    await until(
      () =>
        stats.frames > before + 4 &&
        stats.width === 960 &&
        stats.received > packets + 15,
      "the sample presentation",
    );
    // The answering side starts without a camera. It must be able to
    // present on the video slot negotiated in the original offer.
    await switchVideo(reply.sender, slide, true);
    await until(
      async () => readQuality(await tx.getStats()).frames > 1,
      "the return screen from an audio-only participant",
    );
    await switchVideo(reply.sender, null);
    guarded({ transferred: true, step: 3 });
    await pause(1100);
    check();
    await switchVideo(sender, sampleTrack);
    slide.stop();
    clearInterval(timers.get(slide));
    timers.delete(slide);
    await until(
      () => stats.width === 640 && stats.frames > before + 8,
      "video restoration",
    );
    guarded({ restored: true, step: 4, ready: true });
    tx.onconnectionstatechange = () => {
      if (["disconnected", "failed"].includes(tx.connectionState)) {
        guarded({
          connected: false,
          ready: false,
          running: false,
          error: "Connection interrupted. Run the check again.",
        });
        stop();
      }
    };
  }
  function silence() {
    clearTimeout(toneTimeout);
    preview.muted = true;
    guarded({ playing: false });
  }
  async function play() {
    if (input) await microphone();
    if (!preview.muted) {
      silence();
      return;
    }
    preview.volume = 0.45;
    preview.muted = false;
    try {
      await preview.play();
      guarded({ playing: true });
      toneTimeout = setTimeout(silence, 2000);
    } catch {
      silence();
      throw Error("Allow audio playback to hear the speaker test.");
    }
  }
  async function microphone() {
    silence();
    if (input) {
      await source.replaceTrack(tone);
      input.stop();
      input = null;
      guarded({ mic: false });
      return;
    }
    const s = await navigator.mediaDevices.getUserMedia({
      audio: voiceConstraints(),
      video: false,
    });
    const track = keep(s.getAudioTracks()[0]);
    try {
      await source.replaceTrack(track);
      check();
      input = track;
      guarded({ mic: true });
      track.onended = () => {
        if (input === track) microphone().catch(() => {});
      };
    } catch (e) {
      track.stop();
      throw e;
    }
  }
  async function restore() {
    const active = display;
    display = null;
    active?.stop();
    guarded({ display: false });
    if (!closed) await switchVideo(sender, camera || sampleTrack);
  }
  async function share() {
    if (display) return restore();
    if (!navigator.mediaDevices?.getDisplayMedia)
      throw Error("Screen capture is unavailable here. Use desktop Chrome.");
    if (screenBusy) return;
    screenBusy = true;
    try {
      const stream =
        await navigator.mediaDevices.getDisplayMedia(screenOptions);
      const track = keep(stream.getVideoTracks()[0]);
      display = track;
      track.onended = () => {
        if (track === display) restore().catch(() => {});
      };
      await switchVideo(sender, track, true);
      if (display === track) guarded({ display: true });
    } catch (e) {
      if (display) await restore();
      throw e;
    } finally {
      screenBusy = false;
    }
  }
  async function webcam() {
    if (camera) {
      await switchVideo(sender, sampleTrack);
      camera.stop();
      camera = null;
      guarded({ camera: false });
      return;
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { width: { ideal: 640 }, height: { ideal: 360 } },
    });
    const track = keep(stream.getVideoTracks()[0]);
    try {
      await switchVideo(sender, track);
      check();
      camera = track;
      guarded({ camera: true });
      track.onended = () => {
        if (camera === track) webcam().catch(() => {});
      };
    } catch (e) {
      track.stop();
      throw e;
    }
  }
  return { start, stop, microphone, webcam, play, share };
}
