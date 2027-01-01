import handler from "vinext/server/fetch-handler";
import { runWithConnectorBinding } from "../lib/connector-context";
import type { ConnectorBinding } from "../lib/connector-contract.mjs";

import { initialize } from "./schema";
const worker = {
  async fetch(
    request: Request,
    env: Cloudflare.Env,
    ctx: ExecutionContext<{ CONNECTORS?: ConnectorBinding }>,
  ) {
    const url = new URL(request.url);
    const secure = url.protocol === "https:";
    const name = secure ? "__Host-brguest" : "brguest";
    const cookie = request.headers.get("cookie") || "";
    const session = cookie
      .split(";")
      .map((x) => x.trim())
      .find((x) => x.startsWith(name + "="))
      ?.slice(name.length + 1);
    const exists = !!session && /^[a-f0-9]{64}$/.test(session);
    const token = exists
      ? session!
      : crypto.randomUUID().replaceAll("-", "") +
        crypto.randomUUID().replaceAll("-", "");
    const headers = new Headers(request.headers);
    headers.set("x-briefready-guest", token);
    request = new Request(request, { headers });
    if (url.pathname.startsWith("/api/")) await initialize(env.DB!);
    let binding = ctx.props?.CONNECTORS;
    // Local preview emulates the same request-scoped capability. This branch and
    // the auxiliary service binding are absent from production builds.
    if (import.meta.env.DEV && !binding && env.CONNECTORS) {
      const preview = env.CONNECTORS;
      const expiresAt = Date.now() + 60_000;
      binding = {
        async getContext() {
          if (Date.now() >= expiresAt)
            return { status: "request_context_expired" };
          return preview.getContext?.() ?? { status: "binding_unavailable" };
        },
        async invoke(connectorId, actionName, args) {
          if (Date.now() >= expiresAt) {
            return {
              status: "request_context_expired",
              message: "This request has expired. Please try again.",
            };
          }
          return preview.invoke(connectorId, actionName, args);
        },
      };
    }
    const res = await runWithConnectorBinding(binding, () =>
      handler.fetch(request, env, ctx),
    );
    if (exists) return res;
    const out = new Response(res.body, res);
    out.headers.set("Cache-Control", "private, no-store");
    out.headers.append(
      "Set-Cookie",
      name +
        "=" +
        token +
        "; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800" +
        (secure ? "; Secure" : ""),
    );
    return out;
  },
};

export default worker;
