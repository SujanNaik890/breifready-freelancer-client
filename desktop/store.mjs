export const env = {};
export async function access(req) {
  return req.headers.get("X-Local-User");
}
export const error = (status = 403) => new Response(null, { status });
export const json = (data) => Response.json(data);
