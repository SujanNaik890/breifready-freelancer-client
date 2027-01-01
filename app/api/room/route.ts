import { projectAccess } from "../../team-service";
import { env } from "cloudflare:workers";
import { access, error, json } from "../access";
export const dynamic = "force-dynamic";
async function key(req: Request) {
  const o = await access(req),
    id = new URL(req.url).searchParams.get("id");
  const team = new URL(req.url).searchParams.get("team");
  if (team && o && id) {
    const grant = await projectAccess(env.DB!, o, team);
    if (!grant || grant.data.cancel) return null;
    const mt = grant.data.meetings.find(
      (m: { id: string; ended: boolean }) =>
        !m.ended && (m.id + "-offer" === id || m.id + "-answer" === id),
    );
    if (!mt) return null;
    const offer = grant.role === "Client";
    if (id.endsWith("-offer") !== (req.method === "POST" ? offer : !offer))
      return null;
    return "shared/" + team + "/" + id;
  }
  return o && id && /^[\w-]{1,100}$/.test(id) ? o + "/" + id : null;
}
export async function GET(req: Request) {
  const k = await key(req);
  if (!k) return error();
  const r = await env
    .DB!.prepare("SELECT data FROM rooms WHERE id=? AND stamp>?")
    .bind(k, Date.now() - 120000)
    .first<{ data: string }>();
  return json(r ? JSON.parse(r.data) : null);
}
export async function POST(req: Request) {
  const k = await key(req);
  if (!k) return error();
  const data = await req.text();
  if (data.length > 30000) return error(413);
  JSON.parse(data);
  await env.DB!.batch([
    env
      .DB!.prepare("DELETE FROM rooms WHERE stamp<?")
      .bind(Date.now() - 120000),
    env
      .DB!.prepare("INSERT OR REPLACE INTO rooms VALUES(?,?,?)")
      .bind(k, Date.now(), data),
  ]);
  return json(true);
}
