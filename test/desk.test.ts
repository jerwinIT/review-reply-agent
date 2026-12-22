import { beforeEach, expect, it, vi } from "vitest";
import type { DatabaseSync } from "node:sqlite";

import { openDb } from "../lib/db.ts";
import { approve, intake, listItems, recordDraft, redraft, skip, unskip } from "../lib/desk.ts";
import { addReply, unanswered } from "../lib/platform.ts";

let db: DatabaseSync;
const draft = (reviewId: string, status: "waiting" | "posted" = "waiting") => ({
  reviewId, status, reply: "Draft", summary: "", reasons: ["Rated 1 of 5"], highlights: [],
});
const waiting = () => listItems(db, "waiting").map((i) => i.id);

beforeEach(() => {
  db = openDb(":memory:");
  intake(db, unanswered(db));
});

it("returns a review until it has a draft, then never again", () => {
  expect(intake(db, unanswered(db))).toHaveLength(12);
  recordDraft(db, draft("rev-02"));
  expect(intake(db, unanswered(db)).map((p) => p.review.id)).not.toContain("rev-02");
});

it("a late hold does not overwrite a posted reply", () => {
  recordDraft(db, draft("rev-01", "posted"));
  expect(recordDraft(db, draft("rev-01"))).toBe(false);
  expect(waiting()).toEqual([]);
});

it("posts the edited text once, even if approved twice at the same time", async () => {
  recordDraft(db, draft("rev-02"));
  const post = vi.fn(async (id: string, reply: string) => void addReply(db, id, reply));
  const results = await Promise.all([approve(db, "rev-02", "Edited", post), approve(db, "rev-02", "Edited", post)]);
  expect(results.filter((r) => r.ok)).toHaveLength(1);
  expect(post).toHaveBeenCalledExactlyOnceWith("rev-02", "Edited");
  expect(listItems(db, "posted")[0]).toMatchObject({ id: "rev-02", reply: "Edited", edited: true, postedBy: "person" });
});

it("keeps the review and the edits when posting fails", async () => {
  recordDraft(db, draft("rev-02"));
  const result = await approve(db, "rev-02", "Edited", async () => { throw new Error("n8n is not running"); });
  expect(result).toEqual({ ok: false, error: "n8n is not running" });
  expect(listItems(db, "waiting")[0]).toMatchObject({ reply: "Edited", error: "n8n is not running" });
});

it("rejects an empty reply", async () => {
  recordDraft(db, draft("rev-02"));
  const post = vi.fn();
  expect((await approve(db, "rev-02", "  ", post)).ok).toBe(false);
  expect(post).not.toHaveBeenCalled();
});

it("skips and restores", () => {
  recordDraft(db, draft("rev-02"));
  expect(skip(db, "rev-02").ok).toBe(true);
  expect(waiting()).toEqual([]);
  expect(unskip(db, "rev-02").ok).toBe(true);
  expect(waiting()).toEqual(["rev-02"]);
});

it("sends a review back for drafting only while it has no draft", () => {
  recordDraft(db, { ...draft("rev-02"), reply: "" });
  recordDraft(db, draft("rev-06"));
  expect(redraft(db, "rev-02").ok).toBe(true);
  expect(redraft(db, "rev-06").ok).toBe(false);
  expect(intake(db, unanswered(db)).map((p) => p.review.id)).toContain("rev-02");
});

it("lists the lowest ratings first and filters by business", () => {
  for (const id of ["rev-07", "rev-06", "rev-02"]) recordDraft(db, draft(id));
  expect(waiting()).toEqual(["rev-02", "rev-06", "rev-07"]);
  expect(listItems(db, "waiting", "kestrel-cycle").map((i) => i.id)).toEqual(["rev-06"]);
});
