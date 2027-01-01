import { detect, lookup } from "./engine";
const cache = new Map();
export async function translate(text, target) {
  const source = detect(text);
  if (source === target) return text;
  const key = JSON.stringify([text, target]);
  if (cache.has(key)) return cache.get(key);
  const local = lookup(text, target);
  if (local) return local;
  const tr = window.Translator;
  if (!tr) throw Error("unavailable");
  const opts = { sourceLanguage: source, targetLanguage: target };
  if ((await tr.availability(opts)) !== "available") throw Error("unavailable");
  const model = await tr.create(opts);
  try {
    const out = await model.translate(text);
    const protectedItems =
      text.match(/\d[\d.,:/-]*\d|\d|[₹$€]|React|PostgreSQL|Java\b/gi) || [];
    if (!out || !protectedItems.every((k) => out.includes(k)))
      throw Error("Check original");
    if (cache.size >= 100) cache.clear();
    cache.set(key, out);
    return out;
  } finally {
    model.destroy();
  }
}
export async function speakTranslation(text, target, notify, correction) {
  try {
    let out = correction || (await translate(text, target));
    const speech = new SpeechSynthesisUtterance(out);
    speech.lang = target + "-IN";
    speech.onerror = () => notify("Speech is unavailable for this language.");
    window.speechSynthesis.speak(speech);
  } catch {
    notify("Playback unavailable. Check the original.");
  }
}
