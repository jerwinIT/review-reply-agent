export interface Business {
  id: string;
  name: string;
  /** false: every reply for this business waits for a person. */
  autoSend: boolean;
  voice: string;
  signOff: string;
  contact: string;
  rules: string[];
}

export interface Review {
  id: string;
  businessId: string;
  author: string;
  rating: number;
  text: string;
  postedAt: string;
}

/**
 * new      seen, no draft yet
 * waiting  held for a person
 * posting  approved, being posted right now
 * posted   reply is on the review platform
 * skipped  a person decided not to reply
 */
export type Status = "new" | "waiting" | "posting" | "posted" | "skipped";

export interface Item extends Review {
  status: Status;
  reply: string;
  summary: string;
  /** Why the reply was held, in words a person can read. */
  reasons: string[];
  /** Exact phrases from the review that caused the hold. */
  highlights: string[];
  postedBy: "agent" | "person" | null;
  edited: boolean;
  error: string | null;
  updatedAt: string;
}

export interface DraftResult {
  reviewId: string;
  status: "waiting" | "posted";
  reply: string;
  summary: string;
  reasons: string[];
  highlights: string[];
}
