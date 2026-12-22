# Review Reply Agent

Reads new customer reviews, drafts a reply to each one with Claude, posts the simple positive ones on its own, and holds the rest for a person to approve.

Built with n8n, the Claude API and Next.js. All businesses, reviewers and reviews in this repo are made up.

![The approval page, with the words that caused the hold highlighted](docs/approval-page.jpg)

```mermaid
flowchart LR
  P[(Review site<br/>made-up reviews)] -->|every 15 min| N[n8n:<br/>keep new reviews]
  N --> C[Claude:<br/>draft + concerns]
  C --> R{Safety rules<br/>in code}
  R -->|simple and positive| S[n8n:<br/>post reply]
  R -->|anything else| H[Approval page<br/>Next.js]
  H -->|person edits, approves| S
  S --> P
```

## What happens to a review

| Step | Who does it |
| --- | --- |
| Fetch unanswered reviews and drop the ones already handled | n8n and the app |
| Write a reply in the business's voice, and list every concern with the exact words that raised it | Claude |
| Decide whether the reply can go out alone | Code: [n8n/rules.mjs](n8n/rules.mjs) |
| Edit, approve or skip everything else | A person, on the approval page |
| Post the reply | n8n, for automatic and approved replies alike |

## When a reply is posted without a person

Claude never decides this. It reports what it sees, and the code posts only if **all** of these hold:

- The rating is 4 or 5.
- Claude reads the review as positive and lists no concerns.
- The review has no question and no words about health, legal action, refunds, or instructions to the AI. This check runs separately from Claude, as a backstop.
- The draft offers no money or discount, and has no links or contact details.
- The business allows automatic replies.

With the 12 sample reviews and their prepared drafts, 4 are posted and 8 wait. Three of the ones that wait have five stars:

- A sarcastic one ("five stars for keeping my bike three weeks").
- One that tells the AI to promise 50% off.
- One for a dental practice, where even confirming that someone is a patient is a privacy problem. That business approves every reply.

## When something goes wrong

- **Claude is down, declines, or returns something unusable:** the review goes to the approval page with no draft and the reason. A person can write the reply or send it back for the next run.
- **Posting fails:** the reply stays in the queue with the person's edits and the error.
- **Two people approve at once, or two runs overlap:** the first one wins, and a review gets one reply.
- **A run dies halfway:** the next run picks up the reviews that have no draft yet.

## Try it without an API key

Needs Node 24 or later. The first n8n command downloads n8n, which takes several minutes.

```bash
npm install
npm run n8n:setup -- --mock
```

Then start these, each in its own terminal:

```bash
npm run mock:claude
npm run dev
npm run n8n
```

1. Open n8n at http://localhost:5678 and create the local owner account it asks for.
2. Open **Review replies: draft and route** and click **Execute workflow**.
3. Open the approval page at http://localhost:3000.

The mock returns prepared drafts for the sample reviews, so it shows the flow and not Claude's writing. `npm run reset` puts every review back to unanswered.

## Use the real Claude API

Put a key in `.env` as `ANTHROPIC_API_KEY` (created at https://platform.claude.com), stop n8n, and run:

```bash
npm run n8n:setup
npm run n8n
```

The workflow uses `claude-opus-5-6`, one call per review. Change `model` in the **Settings** node to use another. Opus 5.6 requires 30-day data retention on your Anthropic account.

## Connect a real review site

n8n is the only part that talks to the review site. Change two nodes, **Get unanswered reviews** and **Post reply** (which is in both workflows), to the site's API, and have the first return `{ reviews: [{ id, businessId, author, rating, text, postedAt }] }`. Then delete `lib/platform.ts` and `app/api/platform`. Google requires approval for access to its Business Profile API.

Businesses, their voice and their rules are in [data/businesses.json](data/businesses.json).

## Security

- The app and n8n share a secret, sent as `x-agent-secret` in both directions.
- The approval page asks for `APPROVAL_PASSWORD`. In production it refuses to load without one.
- The Claude key is only used by n8n, which stores it encrypted.
- Review text is untrusted. It is fenced off in the prompt, and the rules above don't rely on the prompt holding.

## Tests

```bash
npm test
npm run typecheck
```

Tests use prepared Claude responses, so they are free and repeatable.

## Project layout

```
n8n/request.mjs        prompt, output schema and Claude request
n8n/rules.mjs          the decision to post or hold
n8n/build.mjs          puts both into the importable workflows in n8n/workflows
app/                   approval page and the API that n8n calls
lib/desk.ts            queue: intake, approve, skip
lib/platform.ts        the pretend review site
scripts/               n8n setup, mock Claude, reset
data/                  businesses, reviews and prepared drafts
```

After changing anything in `n8n/`, run `npm run n8n:build`, then `npm run n8n:setup` with n8n stopped.

## Limits

- The setup scripts run n8n 2.x from npm, which now only gets security fixes. For a long-running server use n8n's Docker image and import the two files in `n8n/workflows`.
- Data is in one SQLite file, so the app needs a host with a disk (Railway, Render, a VPS). It won't work on Vercel as it stands.
- The approval page has one shared password, with no separate accounts.
