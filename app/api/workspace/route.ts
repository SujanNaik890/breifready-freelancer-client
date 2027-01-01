import { validChanges } from "../../validation";
import { seed } from "../../engine";
import { env } from "cloudflare:workers";
import { access, error, json } from "../access";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const owner = await access(req);
  if (!owner) return error();
  const v = Number(new URL(req.url).searchParams.get("v") || -1);
  const row = await env
    .DB!.prepare(
      "SELECT version, CASE WHEN version != ? THEN content END AS content FROM workspaces WHERE owner=?",
    )
    .bind(v, owner)
    .first<{ version: number; content: string }>();
  return json({
    v: row?.version || 0,
    data: row?.content ? JSON.parse(row.content) : null,
  });
}
export async function POST(req: Request) {
  const owner = await access(req);
  if (!owner) return error();
  const raw = await req.text();
  if (raw.length > 540000) return error(413);
  const { v, data } = JSON.parse(raw);
  if (
    !Number.isSafeInteger(v) ||
    v < 0 ||
    !Array.isArray(data?.projects) ||
    !data.projects.length
  )
    return error(400);
  const prior = await env
    .DB!.prepare("SELECT version,content FROM workspaces WHERE owner=?")
    .bind(owner)
    .first<{ version: number; content: string }>();
  if (v !== (prior?.version || 0)) return error(409);
  if (
    !validChanges(
      prior ? JSON.parse(prior.content).projects : seed().projects,
      data.projects,
    )
  )
    return error(422);
  const payload = JSON.stringify(data);
  const result =
    v === 0
      ? await env
          .DB!.prepare("INSERT OR IGNORE INTO workspaces VALUES(?,1,?)")
          .bind(owner, payload)
          .run()
      : await env
          .DB!.prepare(
            "UPDATE workspaces SET version=version+1,content=? WHERE owner=? AND version=?",
          )
          .bind(payload, owner, v)
          .run();
  return result.meta.changes ? json({ v: v + 1 }) : error(409);
}
