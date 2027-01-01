import { test } from "node:test";
import assert from "node:assert/strict";
import { lookup } from "../app/engine.ts";
import { build } from "esbuild";

const bundle = await build({
  entryPoints: ["app/interpreter.js"],
  format: "esm",
  write: false,
  bundle: true,
  platform: "browser",
});
const { interpret, prepare, releaseModels } = await import(
  "data:text/javascript;base64," +
    Buffer.from(bundle.outputFiles[0].contents).toString("base64")
);
globalThis.window = {};
test("English screen question is readable in Kannada and Telugu", async () => {
  assert.equal(
    await interpret("Can you see my screen?", "en", "kn"),
    "ನನ್ನ ಪರದೆ ಕಾಣಿಸುತ್ತಿದೆಯೇ?",
  );
  assert.equal(
    await interpret("Can you see my screen?", "en", "te"),
    "నా స్క్రీన్ కనిపిస్తోందా?",
  );
});
test("Kannada and Telugu can be interpreted in either direction", async () => {
  assert.equal(
    await interpret("ದಯವಿಟ್ಟು ವಿನ್ಯಾಸವನ್ನು ಪರಿಶೀಲಿಸಿ", "kn", "te"),
    "దయచేసి డిజైన్ సమీక్షించండి",
  );
  assert.equal(
    await interpret("నా స్క్రీన్ షేర్ చేస్తాను", "te", "kn"),
    "ನಾನು ನನ್ನ ಪರದೆಯನ್ನು ಹಂಚಿಕೊಳ್ಳುತ್ತೇನೆ",
  );
});
test("all seven languages have meeting prompts", () => {
  for (const code of ["en", "kn", "te", "ta", "hi", "ml", "mr"])
    assert.ok(lookup("Please review the design", code));
});
test("unknown translation returns an explicit failure", async () => {
  await assert.rejects(interpret("off-menu English phrase", "en", "kn"));
  await assert.rejects(prepare("kn", "en"));
});
test("a browser translator is reused, protects numbers and releases resources", async () => {
  let created = 0,
    removed = 0;
  window.Translator = {
    availability: async () => "available",
    create: async () => {
      created++;
      return {
        translate: async (x) => (x.includes("100") ? "₹300" : "₹75 ಗೆ ಸಿದ್ಧವಾಗಿದೆ"),
        destroy: () => removed++,
      };
    },
  };
  await prepare("en", "kn");
  await prepare("en", "kn");
  assert.equal(created, 1);
  await assert.rejects(interpret("Cost ₹100", "en", "kn"));
  assert.equal(await interpret("Cost ₹75", "en", "kn"), "₹75 ಗೆ ಸಿದ್ಧವಾಗಿದೆ");
  releaseModels();
  assert.equal(removed, 1);
  delete window.Translator;
});
test("same language speech keeps the exact original", async () => {
  const line = "Accept v2 on 25/01 for ₹3,000";
  assert.equal(await interpret(line, "en", "en"), line);
});
