import { rejectUnlessAgent } from "../../../lib/auth.ts";
import { getDb } from "../../../lib/db.ts";
import { recordDraft } from "../../../lib/desk.ts";
import type { DraftResult } from "../../../lib/types.ts";

const isStringList = (v: unknown) => Array.isArray(v) && v.every((s) => typeof s === "string");

const isDraft = (d: Partial<DraftResult> | null): d is DraftResult =>
  !!d &&
  (d.status === "waiting" || d.status === "posted") &&
  [d.reviewId, d.reply, d.summary].every((v) => typeof v === "string") &&
  isStringList(d.reasons) && isStringList(d.highlights);

export async function POST(req: Request) {
  const denied = rejectUnlessAgent(req);
  if (denied) return denied;
  const body = await req.json().catch(() => null);
  if (!isDraft(body)) return Response.json({ error: "Not a valid draft" }, { status: 400 });
  return Response.json({ saved: recordDraft(getDb(), body) });
}
