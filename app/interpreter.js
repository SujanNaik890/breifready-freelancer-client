import { lookup, detect } from "./engine";
const models = new Map();
const items = (text) =>
  (text.match(/\d+(?:[.,:/-]\d+)*|[₹$€]|React|PostgreSQL|Java\b/gi) || [])
    .sort()
    .join("|");
export async function prepare(from, to) {
  if (from === to) return;
  const api = window.Translator;
  if (!api)
    throw Error("No browser translator. Supported project phrases still work.");
  const key = from + "-" + to;
  if (models.has(key)) return;
  const opts = { sourceLanguage: from, targetLanguage: to };
  const available = await api.availability(opts);
  if (available === "unavailable")
    throw Error("This language pair is unavailable in your browser.");
  const model = await api.create(opts);
  if (models.has(key)) {
    model.destroy();
    return;
  }
  models.set(key, model);
}
export function releaseModels() {
  for (const m of models.values()) m.destroy();
  models.clear();
}
export async function interpret(text, from, to, endpoint) {
  const source = from || detect(text);
  if (source === to) return text;
  const direct = lookup(text, to);
  if (direct) return direct;
  let value;
  const model = models.get(source + "-" + to);
  if (model) value = await model.translate(text).catch(() => null);
  if (!value && endpoint) {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ from: source, to, text }),
      signal: AbortSignal.timeout(6200),
    });
    if (res.ok) value = (await res.json()).text;
  }
  if (!value && window.briefReadyLocalModel) {
    const res = await fetch("/model", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        task: "translate",
        consent: true,
        text,
        target: to,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) value = (await res.json()).text;
  }
  if (!value || items(text) !== items(value)) throw Error("Check original");
  return value;
}
