import { env } from "cloudflare:workers";
import { access, error, json } from "../access";
import { projectAccess } from "../../team-service";
import { langs } from "../../engine";
export const dynamic = "force-dynamic";
const limit = new Map<string, { until: number; n: number }>();
async function room(req: Request) {
  const user = await access(req);
  const query = new URL(req.url).searchParams;
  if (!user || !query.get("team")) return;
  const grant = await projectAccess(env.DB!, user, query.get("team")!);
  if (!grant || grant.data.cancel || !grant.data.offer) return;
  const meeting = grant.data.meetings.find(
    (m: { id: string; ended?: boolean }) =>
      !m.ended && m.id === query.get("id"),
  );
  if (meeting) return { meeting, user };
}
export async function GET(req: Request) {
  const current = await room(req);
  if (!current) return error();
  const iceServers: RTCIceServer[] = [];
  if (env.BR_STUN_URL && /^stuns?:/.test(env.BR_STUN_URL))
    iceServers.push({ urls: env.BR_STUN_URL });
  if (
    env.BR_TURN_URL &&
    /^turns?:/.test(env.BR_TURN_URL) &&
    env.BR_TURN_SECRET
  ) {
    const username =
      Math.ceil(Date.now() / 1000 + 3600) + ":" + crypto.randomUUID();
    const bytes = new TextEncoder();
    const key = await crypto.subtle.importKey(
      "raw",
      bytes.encode(env.BR_TURN_SECRET),
      { name: "HMAC", hash: "SHA-1" },
      false,
      ["sign"],
    );
    const signature = await crypto.subtle.sign(
      "HMAC",
      key,
      bytes.encode(username),
    );
    iceServers.push({
      urls: env.BR_TURN_URL,
      username,
      credential: btoa(String.fromCharCode(...new Uint8Array(signature))),
    });
  }
  return json({ iceServers, translator: !!env.BR_TRANSLATOR_KEY });
}
export async function POST(req: Request) {
  const context = await room(req);
  if (!context) return error();
  if (!env.BR_TRANSLATOR_KEY) return error(503);
  const now = Date.now();
  if (
    !["Client", "Freelancer"].every(
      (role) => context.meeting.consent[role] > now - 3600000,
    )
  )
    return error(403);
  if (req.headers.get("content-type") !== "application/json") return error(415);
  const raw = await req.text();
  if (raw.length > 4000) return error(413);
  const data = await Promise.resolve()
    .then(() => JSON.parse(raw))
    .catch(() => null);
  if (
    typeof data?.text !== "string" ||
    !data.text.trim() ||
    data.text.length > 600 ||
    !Object.hasOwn(langs, data.from) ||
    !Object.hasOwn(langs, data.to)
  )
    return error(400);
  for (const [k, v] of limit) if (v.until < now) limit.delete(k);
  const bucket = limit.get(context.user) || { until: now + 60000, n: 0 };
  limit.set(context.user, bucket);
  if (++bucket.n > 60) return error(429);
  try {
    const res = await fetch(
      "https://api.cognitive.microsofttranslator.com/translate?api-version=3.0&from=" +
        data.from +
        "&to=" +
        data.to,
      {
        method: "POST",
        redirect: "error",
        headers: {
          "Content-Type": "application/json",
          "Ocp-Apim-Subscription-Key": env.BR_TRANSLATOR_KEY,
          ...(env.BR_TRANSLATOR_REGION
            ? { "Ocp-Apim-Subscription-Region": env.BR_TRANSLATOR_REGION }
            : {}),
        },
        body: JSON.stringify([{ Text: data.text }]),
        signal: AbortSignal.timeout(5000),
      },
    );
    if (!res.ok) return error(502);
    const out = (await res.json()) as { translations: { text: string }[] }[];
    const value = out[0]?.translations?.[0]?.text;
    if (!value) return error(502);
    return json({ text: value });
  } catch {
    return error(502);
  }
}
