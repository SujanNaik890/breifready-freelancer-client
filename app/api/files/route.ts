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
  if (!env.BUCKET) {
    const parts = [];
    for (let i = 0; i < b.byteLength; i += 500000) {
      parts.push(
        env
          .DB!.prepare(
            "INSERT INTO br_chunks(path,part,mime,body) VALUES(?,?,?,?)",
          )
          .bind(
            owner + "/" + id,
            parts.length,
            audio ? type : "application/octet-stream",
            b.slice(i, i + 500000),
          ),
      );
    }
    await env.DB!.batch(parts);
  } else
    await env.BUCKET.put(owner + "/" + id, b, {
      httpMetadata: { contentType: audio ? type : "application/octet-stream" },
    });
  return json({ id });
}
export async function GET(req: Request) {
  const owner = await fileScope(req);
  if (!owner) return error();
  const id = new URL(req.url).searchParams.get("id") || "";
  if (!/^[a-f0-9-]{36}$/.test(id)) return error(404);
  const path = owner + "/" + id;
  const file = env.BUCKET ? await env.BUCKET.get(path) : await readChunks(path);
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

async function readChunks(path: string) {
  const first = await env
    .DB!.prepare(
      "SELECT mime,COUNT(*) AS n FROM br_chunks WHERE path=? GROUP BY mime",
    )
    .bind(path)
    .first<{ mime: string; n: number }>();
  if (!first) return null;
  const pieces: Uint8Array<ArrayBuffer>[] = [];
  for (let i = 0; i < first.n; i++) {
    const row = await env
      .DB!.prepare("SELECT body FROM br_chunks WHERE path=? AND part=?")
      .bind(path, i)
      .first<{ body: number[] }>();
    if (!row) return null;
    pieces.push(new Uint8Array(row.body));
  }
  return { httpMetadata: { contentType: first.mime }, body: new Blob(pieces) };
}
