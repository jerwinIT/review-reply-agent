import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import businessData from "../data/businesses.json" with { type: "json" };
import reviewData from "../data/reviews.json" with { type: "json" };
import type { Business } from "./types.ts";

export const businesses: Business[] = businessData;

const SCHEMA = `
  -- Stand-in for the review site (Google, Yelp...). Only app/api/platform touches it.
  CREATE TABLE IF NOT EXISTS platform_reviews (
    id TEXT PRIMARY KEY, businessId TEXT NOT NULL, author TEXT NOT NULL,
    rating INTEGER NOT NULL, text TEXT NOT NULL, postedAt TEXT NOT NULL,
    reply TEXT
  );
  -- The agent's own record of every review it has seen.
  CREATE TABLE IF NOT EXISTS items (
    id TEXT PRIMARY KEY, businessId TEXT NOT NULL, author TEXT NOT NULL,
    rating INTEGER NOT NULL, text TEXT NOT NULL, postedAt TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new',
    reply TEXT NOT NULL DEFAULT '', summary TEXT NOT NULL DEFAULT '',
    reasons TEXT NOT NULL DEFAULT '[]', highlights TEXT NOT NULL DEFAULT '[]',
    postedBy TEXT, edited INTEGER NOT NULL DEFAULT 0,
    error TEXT, updatedAt TEXT NOT NULL
  );
`;

export function openDb(path: string): DatabaseSync {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 3000;");
  db.exec(SCHEMA);
  const { n } = db
    .prepare("SELECT count(*) AS n FROM platform_reviews")
    .get() as { n: number };
  if (n === 0) seed(db);
  return db;
}

/** Puts the made-up reviews on the pretend review site. */
export function seed(db: DatabaseSync, now = Date.now()) {
  const insert = db.prepare(
    `INSERT OR IGNORE INTO platform_reviews (id, businessId, author, rating, text, postedAt)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  for (const r of reviewData) {
    const postedAt = new Date(now - r.hoursAgo * 3_600_000).toISOString();
    insert.run(r.id, r.businessId, r.author, r.rating, r.text, postedAt);
  }
}

export function reset(db: DatabaseSync) {
  db.exec("DELETE FROM items; DELETE FROM platform_reviews;");
  seed(db);
}

export const dbPath = () =>
  process.env.DB_PATH ?? join(process.cwd(), "data", "desk.db");

// Next.js can load this module more than once, so keep one connection per process.
const cache = globalThis as { __deskDb?: DatabaseSync };
export const getDb = () => (cache.__deskDb ??= openDb(dbPath()));
