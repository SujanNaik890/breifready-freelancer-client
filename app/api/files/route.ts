import { projectAccess } from "../../team-service";
async function fileScope(req: Request) {
  const user = await access(req);
  if (!user) return null;
  const id = new URL(req.url).searchParams.get("team");
  if (!id) return user;
  const grant = await projectAccess(env.DB!, user, id);
  return grant && !(grant.data.cancel && req.method === "POST")
    ? "shared/" + id
    : null;
}
import { env } from "cloudflare:workers";
import { access, error, json } from "../access";
export async function POST(req: Request) {
  const owner = await fileScope(req);
  if (!owner) return error();
  const audio = new URL(req.url).searchParams.has("voice");
  const type = req.headers.get("content-type")?.split(";")[0] || "";
  if (audio && !/^audio\/(webm|mp4|ogg)$/.test(type)) return error(415);
  if (+String(req.headers.get("content-length")) > 5000000) return error(413);
  const b = await req.arrayBuffer();
  if (!b.byteLength || b.byteLength > 5000000) return error(413);
  const id = crypto.randomUUID();
  await env.BUCKET!.put(owner + "/" + id, b, {
    httpMetadata: { contentType: audio ? type : "application/octet-stream" },
  });
  return json({ id });
}
export async function GET(req: Request) {
  const owner = await fileScope(req);
  if (!owner) return error();
  const id = new URL(req.url).searchParams.get("id") || "";
  if (!/^[a-f0-9-]{36}$/.test(id)) return error(404);
  const file = await env.BUCKET!.get(owner + "/" + id);
  if (!file) return error(404);
  const type = file.httpMetadata!.contentType!;
  return new Response(file.body as unknown as BodyInit, {
    headers: {
      "Content-Type": type,
      "Content-Disposition": type.startsWith("audio/")
        ? "inline"
        : "attachment",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
