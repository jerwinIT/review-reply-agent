import type { PostReply } from "./desk.ts";

/** Asks n8n to post an approved reply. n8n owns every connection to the review site. */
export const postViaN8n: PostReply = async (reviewId, reply) => {
  const url = process.env.N8N_APPROVE_URL;
  const secret = process.env.AGENT_SECRET;
  if (!url || !secret) throw new Error("Not posted: N8N_APPROVE_URL or AGENT_SECRET is missing on the server.");

  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-agent-secret": secret },
      body: JSON.stringify({ reviewId, reply }),
      signal: AbortSignal.timeout(25_000),
    });
  } catch (e) {
    if (e instanceof Error && e.name === "TimeoutError")
      throw new Error("n8n took too long to answer. Check the review site before trying again.");
    throw new Error("Not posted: n8n can't be reached. Start it, then try again.");
  }
  const body = await res.json().catch(() => null);
  if (!res.ok || body?.ok !== true)
    throw new Error(`Not posted: ${body?.error ?? body?.message ?? `n8n answered ${res.status}`}`);
};
