import assert from "node:assert/strict";
import test from "node:test";
import {
  answerOffer,
  attachOffer,
  makeOffer,
  switchVideo,
  readQuality,
} from "../app/rtc.js";
const stream = (...tracks) => ({ getTracks: () => tracks });
const description = {
  type: "answer",
  sdp: "v=0\r\na=candidate:1 1 udp ...\r\n",
};
function slot(kind, mid) {
  return {
    mid,
    receiver: { track: { kind } },
    sender: {
      track: null,
      async replaceTrack(t) {
        this.track = t;
      },
    },
  };
}
test("audio-only answer reuses the offered camera slot, then presents and stops", async () => {
  const camera = slot("video", "1"),
    mic = slot("audio", "0"),
    skipped = slot("video", null);
  const audio = { kind: "audio" };
  let accepted = false;
  const peer = {
    iceGatheringState: "complete",
    async setRemoteDescription() {
      accepted = true;
    },
    getTransceivers: () => (accepted ? [skipped, mic, camera] : []),
    async createAnswer() {
      assert.equal(camera.direction, "sendrecv");
      assert.equal(mic.sender.track, audio);
      return description;
    },
    async setLocalDescription(d) {
      this.localDescription = d;
    },
  };
  const { sender, sdp } = await answerOffer(peer, {}, stream(audio));
  assert.equal(sender, camera.sender);
  assert.equal(sdp, description);
  const display = { kind: "video", contentHint: "" };
  await switchVideo(sender, display, true);
  assert.equal(display.contentHint, "detail");
  assert.equal(sender.track, display);
  await switchVideo(sender, null);
  assert.equal(sender.track, null);
  assert.equal(mic.sender.track, audio);
});
test("audio-only caller reserves one video slot for future sharing", () => {
  const audio = { kind: "audio" };
  const video = slot("video", "1");
  const peer = {
    addTrack(t) {
      assert.equal(t, audio);
    },
    getSenders: () => [{ track: audio }],
    addTransceiver(kind, opt) {
      assert.equal(kind, "video");
      assert.equal(opt.direction, "sendrecv");
      return video;
    },
  };
  assert.equal(attachOffer(peer, stream(audio)), video.sender);
});
test("sharing restores a caller's existing camera", async () => {
  const cam = { kind: "video" },
    sender = slot("video", "1").sender;
  sender.track = cam;
  const selected = attachOffer(
    { addTrack() {}, getSenders: () => [sender] },
    stream(cam),
  );
  await switchVideo(selected, { kind: "video" }, true);
  assert.notEqual(sender.track, cam);
  await switchVideo(selected, cam);
  assert.equal(sender.track, cam);
  await assert.rejects(() => switchVideo(null, cam), /Join/);
});
test("no ICE candidates gives actionable failure", async () => {
  await assert.rejects(
    () =>
      makeOffer({
        iceGatheringState: "complete",
        createOffer: async () => ({ sdp: "v=0" }),
        async setLocalDescription(d) {
          this.localDescription = d;
        },
      }),
    /No connection path/,
  );
});
test("quality uses the active transport, received audio and decoded frames", () => {
  const stats = readQuality(
    new Map([
      ["t", { type: "transport", selectedCandidatePairId: "p" }],
      ["p", { type: "candidate-pair", currentRoundTripTime: 0.0212 }],
      [
        "a",
        {
          type: "inbound-rtp",
          kind: "audio",
          packetsReceived: 198,
          packetsLost: 2,
          jitter: 0.0031,
          totalAudioEnergy: 1,
        },
      ],
      [
        "v",
        {
          type: "inbound-rtp",
          mediaType: "video",
          framesDecoded: 44,
          frameWidth: 960,
          frameHeight: 540,
        },
      ],
    ]),
  );
  assert.equal(stats.rtt, 21.2);
  assert.equal(stats.jitter, 3.1);
  assert.equal(stats.loss, 1);
  assert.equal(stats.frames, 44);
  assert.equal(stats.width, 960);
  assert.equal(stats.height, 540);
});
test("unavailable metrics are not shown as zero loss or zero delay", () => {
  const stats = readQuality(new Map());
  assert.equal(stats.loss, null);
  assert.equal(stats.rtt, null);
  assert.equal(stats.jitter, null);
});
