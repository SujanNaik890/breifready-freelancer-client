// Shared by project meetings and the personal check.
export const voiceConstraints = (id) => ({
  ...(id ? { deviceId: { exact: id } } : {}),
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
  channelCount: { ideal: 1 },
});
export const screenOptions = {
  video: { frameRate: { ideal: 15, max: 24 } },
  audio: false,
};
export async function sendSignal(team, id, obj) {
  const r = await fetch(
    "/api/room?id=" +
      encodeURIComponent(id) +
      (team ? "&team=" + encodeURIComponent(team) : ""),
    {
      cache: "no-store",
      signal: AbortSignal.timeout(9000),
      ...(obj
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(obj),
          }
        : {}),
    },
  );
  if (!r.ok)
    throw Error(
      "Meeting signaling unavailable. Check your sign-in and reload.",
    );
  return r.json();
}
async function gather(pc) {
  if (pc.iceGatheringState !== "complete")
    await new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        pc.removeEventListener("icegatheringstatechange", check);
        resolve();
      };
      const check = () => {
        if (pc.iceGatheringState === "complete") done();
      };
      const timer = setTimeout(done, 5000);
      pc.addEventListener("icegatheringstatechange", check);
      check();
    });
  if (!pc.localDescription?.sdp?.includes("a=candidate:"))
    throw Error(
      "No connection path found. Check browser WebRTC access or configure a relay.",
    );
}
export function attachOffer(pc, stream) {
  for (const track of stream.getTracks()) pc.addTrack(track, stream);
  return (
    pc.getSenders().find((s) => s.track?.kind === "video") ||
    pc.addTransceiver("video", { direction: "sendrecv", streams: [stream] })
      .sender
  );
}
export async function makeOffer(pc) {
  await pc.setLocalDescription(await pc.createOffer());
  await gather(pc);
  return pc.localDescription;
}
// Reserve the video slot from the offer even when joining without a camera.
// Creating a second unnegotiated video transceiver can strand replaceTrack().
export async function answerOffer(pc, offer, stream) {
  await pc.setRemoteDescription(offer);
  let sender;
  for (const kind of ["audio", "video"]) {
    const slot = pc
      .getTransceivers()
      .find((t) => t.receiver.track.kind === kind && t.mid !== null);
    if (!slot)
      throw Error("The other participant needs to rejoin with this version.");
    const track = stream.getTracks().find((x) => x.kind === kind) || null;
    if (slot.sender.track !== track) await slot.sender.replaceTrack(track);
    slot.direction = "sendrecv";
    if (kind === "video") sender = slot.sender;
  }
  await pc.setLocalDescription(await pc.createAnswer());
  await gather(pc);
  return { sender, sdp: pc.localDescription };
}
export async function switchVideo(sender, track, screen = false) {
  if (!sender) throw Error("Join the meeting before sharing.");
  if (screen && track && "contentHint" in track) track.contentHint = "detail";
  await sender.replaceTrack(track || null);
}
export function readQuality(report) {
  const all = Array.from(report.values());
  const inbound = (kind) =>
    all.find(
      (x) => x.type === "inbound-rtp" && (x.kind || x.mediaType) === kind,
    );
  const a = inbound("audio"),
    v = inbound("video");
  const pair =
    report.get(
      all.find((r) => r.type === "transport")?.selectedCandidatePairId,
    ) ||
    all.find(
      (r) =>
        r.type === "candidate-pair" && r.state === "succeeded" && r.nominated,
    );
  const ms = (n) => (Number.isFinite(n) ? Math.round(n * 10000) / 10 : null);
  const received = a?.packetsReceived ?? 0,
    lost =
      a && Number.isFinite(a.packetsLost) ? Math.max(0, a.packetsLost) : null;
  return {
    received,
    lost,
    loss:
      lost !== null && received + lost
        ? Math.round((10000 * lost) / (lost + received)) / 100
        : null,
    jitter: ms(a?.jitter),
    rtt: ms(pair?.currentRoundTripTime),
    energy: a?.totalAudioEnergy ?? null,
    level: a?.audioLevel ?? null,
    frames: v?.framesDecoded ?? 0,
    width: v?.frameWidth ?? 0,
    height: v?.frameHeight ?? 0,
    concealed: a?.concealedSamples ?? null,
  };
}
