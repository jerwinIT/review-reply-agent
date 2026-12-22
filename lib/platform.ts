import type { DatabaseSync } from "node:sqlite";

import type { Review } from "./types.ts";

// The pretend review site. To go live, point the n8n nodes "Get unanswered
// reviews" and "Post reply" at a real API and delete this file and app/api/platform.

export const unanswered = (db: DatabaseSync) =>
  db
    .prepare(
      `SELECT id, businessId, author, rating, text, postedAt FROM platform_reviews
       WHERE reply IS NULL ORDER BY postedAt`,
    )
    .all() as unknown as Review[];

export type ReplyOutcome = "posted" | "already-replied" | "not-found";

export function addReply(db: DatabaseSync, id: string, reply: string): ReplyOutcome {
  const { changes } = db
    .prepare("UPDATE platform_reviews SET reply = ? WHERE id = ? AND reply IS NULL")
    .run(reply, id);
  if (changes === 1) return "posted";
  return db.prepare("SELECT 1 FROM platform_reviews WHERE id = ?").get(id) ? "already-replied" : "not-found";
}
