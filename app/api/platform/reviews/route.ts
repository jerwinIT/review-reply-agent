import { rejectUnlessAgent } from "../../../../lib/auth.ts";
import { getDb } from "../../../../lib/db.ts";
import { unanswered } from "../../../../lib/platform.ts";

export function GET(req: Request) {
  return rejectUnlessAgent(req) ?? Response.json({ reviews: unanswered(getDb()) });
}
