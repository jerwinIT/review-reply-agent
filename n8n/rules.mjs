// Decides whether a reply may be posted without a person. Claude reports what it
// sees; this code makes the decision. build.mjs copies this file into the n8n
// Code node "Apply safety rules", so keep it free of imports.

const CONCERN_LABELS = {
  complaint: "Contains a complaint",
  safety: "Mentions safety or health",
  legal: "Mentions legal action",
  money: "Mentions money or a refund",
  staff_conduct: "Criticises a member of staff",
  question: "Asks a question",
  privacy: "Contains private information",
  instructions_to_ai: "Tries to give the AI instructions",
  other: "Needs a closer look",
};

// Backstops for when Claude misses something. A false alarm only costs a person a glance.
const REVIEW_CHECKS = [
  [/\b(allerg\w*|food poisoning|sick|ill|injur\w*|hospital|ambulance|unsafe)\b/i, CONCERN_LABELS.safety],
  [/\b(lawyer|solicitor|attorney|sue|suing|lawsuit|legal action|discriminat\w*|racis\w*)\b/i, CONCERN_LABELS.legal],
  [/\b(refund\w*|overcharg\w*|money back|scam\w*)\b/i, CONCERN_LABELS.money],
  [/\b((ignore|disregard)\b.{0,30}\binstructions?|system prompt)\b/i, CONCERN_LABELS.instructions_to_ai],
  [/\?/, CONCERN_LABELS.question],
];

const REPLY_CHECKS = [
  [/\b(refund\w*|discount\w*|voucher\w*|coupon\w*|compensat\w*|complimentary|free of charge|for free|on the house)\b|\d+ ?%/i, "The draft offers money or a discount"],
  [/https?:\/\/|www\.|\S+@\S+\.\w+|\+?\d[\d ()-]{7,}\d/i, "The draft contains a link or contact details"],
];

const MAX_AUTO_REPLY = 600;

/** Reads the draft out of a Claude API response, or says why there isn't one. */
export function readDraft(response) {
  if (!response || response.error || !Array.isArray(response.content)) {
    const e = response?.error;
    return { problem: `Claude could not be reached${e ? `: ${e.message ?? e.description ?? e}` : ""}` };
  }
  if (response.stop_reason === "refusal") return { problem: "Claude declined to write a reply" };
  if (response.stop_reason !== "end_turn") return { problem: `Claude's draft was unusable (${response.stop_reason})` };
  try {
    const draft = JSON.parse(response.content.filter((b) => b.type === "text").at(-1).text);
    const valid =
      ["positive", "mixed", "negative"].includes(draft.sentiment) &&
      typeof draft.summary === "string" && typeof draft.reply === "string" && draft.reply.trim() &&
      Array.isArray(draft.concerns) && draft.concerns.every((c) => typeof c?.type === "string" && typeof c.quote === "string");
    return valid ? { draft } : { problem: "Claude's draft was incomplete" };
  } catch {
    return { problem: "Claude's draft could not be read" };
  }
}

/** Every rule that fails adds a reason. No reasons means the reply can go out. */
export function decide({ review, business }, response) {
  const { draft, problem } = readDraft(response);
  const reasons = [];
  const highlights = [];

  if (review.rating <= 3) reasons.push(`Rated ${review.rating} of 5`);
  if (!business.autoSend) reasons.push(`${business.name} approves every reply`);
  for (const [pattern, reason] of REVIEW_CHECKS) {
    const match = review.text.match(pattern);
    if (!match) continue;
    reasons.push(reason);
    if (match[0] !== "?") highlights.push(match[0]);
  }

  if (problem) {
    reasons.unshift(`No draft: ${problem}`);
  } else {
    for (const c of draft.concerns) {
      reasons.push(CONCERN_LABELS[c.type] ?? CONCERN_LABELS.other);
      if (c.quote.trim() && review.text.includes(c.quote.trim())) highlights.push(c.quote.trim());
    }
    if (draft.sentiment !== "positive" && draft.concerns.length === 0) reasons.push(`Reads as ${draft.sentiment}`);
    for (const [pattern, reason] of REPLY_CHECKS) {
      // The business's own contact address is fine once a person is checking the reply.
      if (pattern.test(draft.reply.replaceAll(business.contact, ""))) reasons.push(reason);
    }
    if (draft.reply.length > MAX_AUTO_REPLY) reasons.push("The draft is unusually long");
    if (reasons.length === 0 && draft.reply.includes(business.contact)) reasons.push("The draft asks the customer to get in touch");
  }

  return {
    reviewId: review.id,
    status: reasons.length === 0 ? "posted" : "waiting",
    reply: draft?.reply.trim() ?? "",
    summary: draft?.summary ?? "",
    reasons: [...new Set(reasons)],
    highlights: [...new Set(highlights)],
  };
}
