import { env } from "cloudflare:workers";
import { access, error, json } from "../access";
import { teamRequest, RequestFailure } from "../../team-service";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const user = await access(req);
  if (!user) return error();
  if (req.headers.get("content-type") !== "application/json") return error(415);
  const text = await req.text();
  if (text.length > 120000) return error(413);
  try {
    return json(await teamRequest(env.DB!, user, JSON.parse(text)));
  } catch (e) {
    if (e instanceof RequestFailure)
      return Response.json({ message: e.message }, { status: e.status });
    if (e instanceof SyntaxError) return error(400);
    throw e;
  }
}
