"use client";

import { useState, useTransition } from "react";

import type { ActionResult } from "../lib/desk.ts";
import { approveAction, redraftAction, skipAction, unskipAction } from "./actions";

export function ReplyForm({ id, draft, lastError, maxLength }: {
  id: string;
  draft: string;
  lastError: string | null;
  maxLength: number;
}) {
  const [text, setText] = useState(draft);
  const [error, setError] = useState(lastError);
  const [pending, startTransition] = useTransition();

  const run = (action: () => Promise<ActionResult>) =>
    startTransition(async () => {
      setError(null);
      try {
        const result = await action();
        if (!result.ok) setError(result.error);
      } catch {
        setError("The page lost its connection. Reload to see whether the reply was posted.");
      }
    });

  return (
    <form
      className="reply"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => approveAction(id, text));
      }}
    >
      <label htmlFor="reply">Your public reply</label>
      <textarea
        id="reply"
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={maxLength}
        disabled={pending}
        placeholder="No draft was written for this one. Write the reply here."
      />
      <p className="error" role="alert">{error}</p>
      <div className="actions">
        <button type="submit" className="primary" disabled={pending || !text.trim()}>
          {pending ? "Working…" : "Approve and post"}
        </button>
        <button type="button" disabled={pending} onClick={() => run(() => skipAction(id))}>
          Skip, no reply
        </button>
        {!draft && (
          <button type="button" disabled={pending} onClick={() => run(() => redraftAction(id))}>
            Draft it on the next run
          </button>
        )}
        {text !== draft && !pending && (
          <button type="button" className="quiet" onClick={() => setText(draft)}>
            Undo my edits
          </button>
        )}
      </div>
    </form>
  );
}

export function RestoreButton({ id }: { id: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="actions">
      <button
        type="button"
        disabled={pending}
        onClick={() => startTransition(async () => {
          const result = await unskipAction(id);
          if (!result.ok) setError(result.error);
        })}
      >
        Move back to waiting
      </button>
      <p className="error" role="alert">{error}</p>
    </div>
  );
}
