import { rejectUnlessAgent } from "../../../lib/auth.ts";
import { getDb } from "../../../lib/db.ts";
import { intake } from "../../../lib/desk.ts";
import type { Review } from "../../../lib/types.ts";

const isReview = (r: Partial<Review> | null): r is Review =>
  !!r &&
  [r.id, r.businessId, r.author, r.text, r.postedAt].every((v) => typeof v === "string") &&
  Number.isInteger(r.rating) && r.rating! >= 1 && r.rating! <= 5;

export async function POST(req: Request) {
  const denied = rejectUnlessAgent(req);
  if (denied) return denied;
  const body = await req.json().catch(() => null);
  if (!Array.isArray(body?.reviews) || !body.reviews.every(isReview))
    return Response.json({ error: "reviews must be a list of reviews" }, { status: 400 });
  return Response.json(intake(getDb(), body.reviews));
}
