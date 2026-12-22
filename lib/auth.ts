import { createHash, timingSafeEqual } from "node:crypto";

const hash = (s: string) => createHash("sha256").update(s).digest();
export const safeEqual = (a: string, b: string) => timingSafeEqual(hash(a), hash(b));

/** Returns a 401 response unless the request carries the secret shared with n8n. */
export function rejectUnlessAgent(req: Request): Response | null {
  const secret = process.env.AGENT_SECRET;
  if (!secret) return Response.json({ error: "AGENT_SECRET is not set on the server" }, { status: 500 });
  const given = req.headers.get("x-agent-secret") ?? "";
  return safeEqual(given, secret) ? null : Response.json({ error: "Wrong or missing x-agent-secret" }, { status: 401 });
}
