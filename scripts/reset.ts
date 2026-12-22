import { dbPath, openDb, reset } from "../lib/db.ts";

reset(openDb(dbPath()));
console.log("Reset. The made-up reviews are unanswered again.");
