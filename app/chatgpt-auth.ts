import { headers } from "next/headers";
// The Worker overwrites the header on every request. Never expose the cookie
// itself as a project member ID. Guest sessions are not verified identities.
export async function getChatGPTUser() {
  const token = (await headers()).get("x-briefready-guest");
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  );
  const userId = Array.from(new Uint8Array(digest), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
  return { userId, displayName: "Guest " + userId.slice(0, 6) };
}
