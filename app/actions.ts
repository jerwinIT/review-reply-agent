"use server";

import { refresh } from "next/cache";

import { getDb } from "../lib/db.ts";
import { approve, redraft, skip, unskip, type ActionResult } from "../lib/desk.ts";
import { postViaN8n } from "../lib/n8n.ts";

const invalid: ActionResult = { ok: false, error: "That request was not valid." };

export async function approveAction(id: string, reply: string): Promise<ActionResult> {
  if (typeof id !== "string" || typeof reply !== "string") return invalid;
  const result = await approve(getDb(), id, reply, postViaN8n);
  if (result.ok) refresh();
  return result;
}

export async function skipAction(id: string): Promise<ActionResult> {
  if (typeof id !== "string") return invalid;
  const result = skip(getDb(), id);
  if (result.ok) refresh();
  return result;
}

export async function redraftAction(id: string): Promise<ActionResult> {
  if (typeof id !== "string") return invalid;
  const result = redraft(getDb(), id);
  if (result.ok) refresh();
  return result;
}

export async function unskipAction(id: string): Promise<ActionResult> {
  if (typeof id !== "string") return invalid;
  const result = unskip(getDb(), id);
  if (result.ok) refresh();
  return result;
}
