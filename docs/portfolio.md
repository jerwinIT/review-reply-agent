# Portfolio and Upwork text

## Title

AI review reply agent with human approval (n8n, Claude, Next.js)

## Short description

Reads new customer reviews, drafts a reply in each business's voice, and posts the simple positive ones on its own. Complaints, questions and anything sensitive wait on an approval page, where a person can edit the reply before it goes out.

## Case study

**Problem.** An agency that manages reviews for several clients has many easy thank-yous to write, but one careless automatic reply to an angry customer can do real damage.

**What I built.** An n8n workflow checks for new reviews every 15 minutes and asks Claude for a draft plus a list of concerns, each tied to the customer's exact words. Rules in code then decide whether the reply can go out alone. Everything else goes to a Next.js approval page with the worrying phrases highlighted, so the reviewer sees at once why it was held.

**Details that matter**

- The AI never decides what gets published. Code does, and it holds a review whenever anything is in doubt.
- It is built to catch sarcastic five-star reviews, and reviews that try to trick the AI into promising a discount.
- Each client has its own voice and rules. The sample dental practice approves every reply, and its drafts must never confirm that someone is a patient.
- If the AI or the review site is down, the review waits for a person. Nothing is lost and nothing is posted twice.

This is a demo project. The businesses and reviews are made up.

## Before you publish this

Run it once with a real Claude API key and read the drafts. The screenshots so far use prepared drafts from the mock.
