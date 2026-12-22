import type { DatabaseSync } from "node:sqlite";

import { businesses } from "./db.ts";
import type { Business, DraftResult, Item, Review, Status } from "./types.ts";

/** After this long, a post that never reported back can be tried again. */
const POSTING_TIMEOUT_MS = 60_000;
export const MAX_REPLY_LENGTH = 1500;

const nowIso = () => new Date().toISOString();
const staleBefore = () => new Date(Date.now() - POSTING_TIMEOUT_MS).toISOString();

function toItem(row: Record<string, unknown>): Item {
  return {
    ...(row as unknown as Item),
    reasons: JSON.parse(row.reasons as string),
    highlights: JSON.parse(row.highlights as string),
    edited: Boolean(row.edited),
  };
}

/**
 * Saves reviews not seen before and returns the ones that still need a draft.
 * Calling it twice with the same reviews is safe: a review that already has a
 * draft is not returned, and one whose run died halfway is returned again.
 */
export function intake(db: DatabaseSync, reviews: Review[]): { review: Review; business: Business }[] {
  const insert = db.prepare(
    `INSERT OR IGNORE INTO items (id, businessId, author, rating, text, postedAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  const status = db.prepare("SELECT status FROM items WHERE id = ?");
  const pending = [];
  for (const review of reviews) {
    const business = businesses.find((b) => b.id === review.businessId);
    if (!business) continue;
    insert.run(review.id, review.businessId, review.author, review.rating, review.text, review.postedAt, nowIso());
    const row = status.get(review.id) as { status: Status };
    if (row.status === "new") pending.push({ review, business });
  }
  return pending;
}

/**
 * Records what n8n did with a review. If two runs overlap, "posted" wins over
 * "waiting", and nothing overwrites a decision a person already made.
 */
export function recordDraft(db: DatabaseSync, d: DraftResult): boolean {
  const from = d.status === "posted" ? "('new', 'waiting')" : "('new')";
  const { changes } = db
    .prepare(
      `UPDATE items SET status = ?, reply = ?, summary = ?, reasons = ?, highlights = ?,
         postedBy = ?, error = NULL, updatedAt = ?
       WHERE id = ? AND status IN ${from}`,
    )
    .run(
      d.status, d.reply, d.summary, JSON.stringify(d.reasons), JSON.stringify(d.highlights),
      d.status === "posted" ? "agent" : null, nowIso(), d.reviewId,
    );
  return changes === 1;
}

export type View = "waiting" | "posted" | "skipped";

const IN_VIEW: Record<View, string> = {
  waiting: "(status = 'waiting' OR (status = 'posting' AND updatedAt < :stale))",
  posted: "(status = 'posted' AND :stale = :stale)",
  skipped: "(status = 'skipped' AND :stale = :stale)",
};

/** Waiting: lowest rating first, then oldest. Finished: most recent first. */
export function listItems(db: DatabaseSync, view: View, businessId?: string): Item[] {
  const order = view === "waiting" ? "rating ASC, postedAt ASC" : "updatedAt DESC";
  const params: Record<string, string> = { stale: staleBefore() };
  if (businessId) params.business = businessId;
  return db
    .prepare(
      `SELECT * FROM items WHERE ${IN_VIEW[view]}
       ${businessId ? "AND businessId = :business" : ""} ORDER BY ${order}`,
    )
    .all(params)
    .map(toItem);
}

/** Posts the text to the review site. Throws with a readable message if it fails. */
export type PostReply = (reviewId: string, reply: string) => Promise<void>;

export type ActionResult = { ok: true } | { ok: false; error: string };

export async function approve(
  db: DatabaseSync, id: string, text: string, post: PostReply,
): Promise<ActionResult> {
  const reply = text.trim();
  if (!reply) return { ok: false, error: "Write a reply before posting it." };
  if (reply.length > MAX_REPLY_LENGTH)
    return { ok: false, error: `Keep the reply under ${MAX_REPLY_LENGTH} characters.` };

  // One UPDATE claims the item, so a double click or a second person can't post twice.
  const claimed = db
    .prepare(
      `UPDATE items SET status = 'posting', edited = (edited OR reply <> :reply), reply = :reply,
         error = NULL, updatedAt = :now
       WHERE id = :id AND ${IN_VIEW.waiting}`,
    )
    .run({ id, reply, now: nowIso(), stale: staleBefore() });
  if (claimed.changes !== 1)
    return { ok: false, error: "Someone else already dealt with this review." };

  try {
    await post(id, reply);
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    db.prepare("UPDATE items SET status = 'waiting', error = ?, updatedAt = ? WHERE id = ?")
      .run(error, nowIso(), id);
    return { ok: false, error };
  }
  db.prepare("UPDATE items SET status = 'posted', postedBy = 'person', updatedAt = ? WHERE id = ?")
    .run(nowIso(), id);
  return { ok: true };
}

export function skip(db: DatabaseSync, id: string): ActionResult {
  const { changes } = db
    .prepare(`UPDATE items SET status = 'skipped', updatedAt = :now WHERE id = :id AND ${IN_VIEW.waiting}`)
    .run({ id, now: nowIso(), stale: staleBefore() });
  return changes === 1 ? { ok: true } : { ok: false, error: "Someone else already dealt with this review." };
}

/** Sends a review that has no draft back for the next n8n run to try again. */
export function redraft(db: DatabaseSync, id: string): ActionResult {
  const { changes } = db
    .prepare("UPDATE items SET status = 'new', error = NULL, updatedAt = ? WHERE id = ? AND status = 'waiting' AND reply = ''")
    .run(nowIso(), id);
  return changes === 1 ? { ok: true } : { ok: false, error: "This review already has a draft or a decision." };
}

/** Puts a skipped review back in the queue. */
export function unskip(db: DatabaseSync, id: string): ActionResult {
  const { changes } = db
    .prepare("UPDATE items SET status = 'waiting', updatedAt = ? WHERE id = ? AND status = 'skipped'")
    .run(nowIso(), id);
  return changes === 1 ? { ok: true } : { ok: false, error: "This review is no longer skipped." };
}
