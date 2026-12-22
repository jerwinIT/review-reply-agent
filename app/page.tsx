import Link from "next/link";

import { businesses, getDb } from "../lib/db.ts";
import { listItems, MAX_REPLY_LENGTH, type View } from "../lib/desk.ts";
import { highlight } from "../lib/highlight.ts";
import type { Item } from "../lib/types.ts";
import { Refresher } from "./refresher";
import { ReplyForm, RestoreButton } from "./reply-form";

export const dynamic = "force-dynamic";

const VIEWS: { id: View; label: string; empty: string }[] = [
  { id: "waiting", label: "Waiting", empty: "Nothing is waiting. New reviews that need you will show up here on their own." },
  { id: "posted", label: "Posted", empty: "No replies posted yet. Run the n8n workflow to draft the first ones." },
  { id: "skipped", label: "Skipped", empty: "No skipped reviews." },
];

const businessName = (id: string) => businesses.find((b) => b.id === id)?.name ?? id;
const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long" });

const Stars = ({ n }: { n: number }) => (
  <span className="stars" role="img" aria-label={`${n} of 5 stars`}>
    {"★".repeat(n)}<span className="off">{"★".repeat(5 - n)}</span>
  </span>
);

const ReviewText = ({ item }: { item: Item }) =>
  item.text ? (
    <blockquote className={item.text.length > 140 ? "long" : undefined}>
      {highlight(item.text, item.highlights).map((s, i) => (s.marked ? <mark key={i}>{s.text}</mark> : s.text))}
    </blockquote>
  ) : (
    <blockquote className="blank">Left a star rating without a comment.</blockquote>
  );

export default async function Page({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const view = VIEWS.find((v) => v.id === params.view) ?? VIEWS[0];
  const business = businesses.find((b) => b.id === params.business)?.id;
  const db = getDb();
  const lists = Object.fromEntries(VIEWS.map((v) => [v.id, listItems(db, v.id, business)])) as Record<View, Item[]>;
  const items = lists[view.id];
  const chosen = items.find((i) => i.id === params.id);
  const item = chosen ?? items[0];

  const href = (next: { view?: View; business?: string | null; id?: string }) => {
    const q = new URLSearchParams();
    const v = next.view ?? view.id;
    const b = next.business === undefined ? business : next.business;
    if (v !== "waiting") q.set("view", v);
    if (b) q.set("business", b);
    if (next.id) q.set("id", next.id);
    return q.size ? `/?${q}` : "/";
  };

  return (
    <>
      <Refresher />
      <header>
        <h1>Reply desk</h1>
        <nav aria-label="Status" className="views">
          {VIEWS.map((v) => (
            <Link key={v.id} href={href({ view: v.id })} aria-current={v.id === view.id ? "page" : undefined}>
              {v.label} <span className="count">{lists[v.id].length}</span>
            </Link>
          ))}
        </nav>
        <nav aria-label="Business" className="businesses">
          <Link href={href({ business: null })} aria-current={business ? undefined : "true"}>All businesses</Link>
          {businesses.map((b) => (
            <Link key={b.id} href={href({ business: b.id })} aria-current={b.id === business ? "true" : undefined}>
              {b.name}
            </Link>
          ))}
        </nav>
      </header>

      {!item ? (
        <main className="empty"><p>{view.empty}</p></main>
      ) : (
        <main className={chosen ? "desk chosen" : "desk"}>
          <ol className="queue" aria-label={`${view.label} reviews`}>
            {items.map((i) => (
              <li key={i.id}>
                <Link href={href({ id: i.id })} scroll={false} aria-current={i.id === item.id ? "true" : undefined}>
                  <span className="who">{i.author} <Stars n={i.rating} /></span>
                  <span className="where">{businessName(i.businessId)}</span>
                  <span className="gist">{i.summary || i.text || "Star rating only"}</span>
                </Link>
              </li>
            ))}
          </ol>

          <article key={item.id}>
            <Link className="back" href={href({})}>Back to the list</Link>
            <p className="byline">
              <Stars n={item.rating} />
              <span><strong>{item.author}</strong> reviewed {businessName(item.businessId)} on {date.format(new Date(item.postedAt))}</span>
            </p>
            <ReviewText item={item} />

            {view.id === "waiting" && (
              <>
                <section className="why" aria-label="Why this is waiting">
                  <h2>Why this is waiting for you</h2>
                  <ul>{item.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
                </section>
                <ReplyForm id={item.id} draft={item.reply} lastError={item.error} maxLength={MAX_REPLY_LENGTH} />
              </>
            )}
            {view.id === "posted" && (
              <section className="done">
                <h2>
                  {item.postedBy === "agent"
                    ? "Posted automatically"
                    : item.edited ? "Edited and approved by a person" : "Approved by a person"}
                </h2>
                <p className="sent">{item.reply}</p>
              </section>
            )}
            {view.id === "skipped" && (
              <section className="done">
                <h2>Skipped, no reply posted</h2>
                <RestoreButton id={item.id} />
              </section>
            )}
          </article>
        </main>
      )}
    </>
  );
}
