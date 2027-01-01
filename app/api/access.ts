import { getChatGPTUser } from "../chatgpt-auth";
export async function access(req: Request) {
  const user = await getChatGPTUser();
  const url = new URL(req.url);
  if (req.method !== "GET" && req.headers.get("origin") !== url.origin)
    return null;
  return (
    user?.userId ||
    (process.env.NODE_ENV === "development" ? "local-preview" : null)
  );
}
export const error = (status = 403) => new Response(null, { status });
export const json = (data: unknown) =>
  Response.json(data, { headers: { "Cache-Control": "private, no-store" } });
