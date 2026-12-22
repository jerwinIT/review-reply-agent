// Writes the importable workflows in n8n/workflows from the code in this folder.
// Run `npm run n8n:build` after changing request.mjs or rules.mjs.
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const here = new URL("./", import.meta.url);
const inline = (file) =>
  readFileSync(new URL(file, here), "utf8").replaceAll("\r\n", "\n").replace(/^export /gm, "").trim();

const appSecret = { httpHeaderAuth: { id: "reviewAgentApp01", name: "Reply desk secret" } };
const claudeKey = { httpHeaderAuth: { id: "reviewAgentKey01", name: "Claude API key" } };

const http = (name, position, parameters, extra = {}) => ({
  id: name.toLowerCase().replaceAll(/\W+/g, "-"),
  name, position,
  type: "n8n-nodes-base.httpRequest",
  typeVersion: 4.2,
  parameters: {
    authentication: "genericCredentialType",
    genericAuthType: "httpHeaderAuth",
    options: { timeout: 20000 },
    ...parameters,
  },
  credentials: appSecret,
  ...extra,
});
const post = (url, jsonBody) => ({ method: "POST", url, sendBody: true, specifyBody: "json", jsonBody });
const node = (name, type, typeVersion, position, parameters, extra = {}) => ({
  id: name.toLowerCase().replaceAll(/\W+/g, "-"), name, type, typeVersion, position, parameters, ...extra,
});
const code = (name, position, jsCode) =>
  node(name, "n8n-nodes-base.code", 2, position, { mode: "runOnceForEachItem", jsCode });
const settings = (name, position, values) =>
  node(name, "n8n-nodes-base.set", 3.4, position, {
    assignments: {
      assignments: Object.entries(values).map(([key, value]) => ({ id: key, name: key, value, type: "string" })),
    },
    options: {},
  });
const note = (name, position, content, width, height) =>
  node(name, "n8n-nodes-base.stickyNote", 1, position, { content, width, height });

/** links: [from, to, output index of `from`] */
const connect = (links) => {
  const connections = {};
  for (const [from, to, output = 0] of links) {
    const main = ((connections[from] ??= { main: [] }).main);
    while (main.length <= output) main.push([]);
    main[output].push({ node: to, type: "main", index: 0 });
  }
  return connections;
};
const workflow = (id, name, nodes, links) => ({
  id, name, nodes, connections: connect(links), active: false,
  settings: { executionOrder: "v1" }, pinData: {},
});

export function buildWorkflows({
  appUrl = "http://localhost:3000",
  claudeUrl = "https://api.anthropic.com",
  model = "claude-opus-5-6",
} = {}) {
  const S = "$('Settings').first().json";
  const RETRY = { retryOnFail: true, maxTries: 3, waitBetweenTries: 2000 };

  const draft = workflow("reviewAgentDraft", "Review replies: draft and route", [
    note("About", [-40, -260],
      "## Draft and route\nEvery 15 minutes: get unanswered reviews, draft a reply with Claude, post the simple positive ones, hold the rest for a person.\n\nThe Code nodes are generated from `n8n/request.mjs` and `n8n/rules.mjs`. Edit those, then run `npm run n8n:setup`.", 620, 200),
    node("Every 15 minutes", "n8n-nodes-base.scheduleTrigger", 1.2, [0, 0], {
      rule: { interval: [{ field: "minutes", minutesInterval: 15 }] },
    }),
    node("Run by hand", "n8n-nodes-base.manualTrigger", 1, [0, 180], {}),
    settings("Settings", [220, 80], { appUrl, claudeUrl, model }),
    http("Get unanswered reviews", [440, 80], { url: `={{ ${S}.appUrl }}/api/platform/reviews` }, RETRY),
    http("Keep only new ones", [660, 80],
      post(`={{ ${S}.appUrl }}/api/intake`, "={{ JSON.stringify({ reviews: $json.reviews }) }}"), RETRY),
    code("Build Claude request", [880, 80],
      `${inline("request.mjs")}\n\nreturn { json: { ...$json, body: buildRequest($json, ${S}.model) } };`),
    http("Draft reply with Claude", [1100, 80], {
      ...post(`={{ ${S}.claudeUrl }}/v1/messages`, "={{ JSON.stringify($json.body) }}"),
      sendHeaders: true,
      headerParameters: {
        parameters: [
          { name: "anthropic-version", value: "2026-10-21" },
          { name: "anthropic-beta", value: "server-side-fallback-2026-07-01" },
        ],
      },
      options: { timeout: 120000, batching: { batch: { batchSize: 5, batchInterval: 1000 } } },
    }, {
      credentials: claudeKey, ...RETRY,
      // A failed call still reaches the rules, which hold the review for a person.
      onError: "continueRegularOutput",
    }),
    code("Apply safety rules", [1320, 80],
      `${inline("rules.mjs")}\n\nreturn { json: decide($('Build Claude request').item.json, $json) };`),
    node("Safe to post?", "n8n-nodes-base.if", 2.2, [1540, 80], {
      conditions: {
        options: { caseSensitive: true, leftValue: "", typeValidation: "strict", version: 2 },
        combinator: "and",
        conditions: [{
          id: "is-posted", leftValue: "={{ $json.status }}", rightValue: "posted",
          operator: { type: "string", operation: "equals" },
        }],
      },
      options: {},
    }),
    http("Post reply", [1780, -40],
      post(`={{ ${S}.appUrl }}/api/platform/reviews/{{ $json.reviewId }}/reply`, "={{ JSON.stringify({ reply: $json.reply }) }}"),
      { onError: "continueErrorOutput" }),
    http("Record as posted", [2020, -120],
      post(`={{ ${S}.appUrl }}/api/drafts`, "={{ JSON.stringify($('Apply safety rules').item.json) }}"), RETRY),
    http("Hold: posting failed", [2020, 60],
      post(`={{ ${S}.appUrl }}/api/drafts`,
        "={{ JSON.stringify({ ...$('Apply safety rules').item.json, status: 'waiting', reasons: ['Posting failed, so the reply was not sent'] }) }}"), RETRY),
    http("Hold for approval", [1780, 220],
      post(`={{ ${S}.appUrl }}/api/drafts`, "={{ JSON.stringify($json) }}"), RETRY),
  ], [
    ["Every 15 minutes", "Settings"],
    ["Run by hand", "Settings"],
    ["Settings", "Get unanswered reviews"],
    ["Get unanswered reviews", "Keep only new ones"],
    ["Keep only new ones", "Build Claude request"],
    ["Build Claude request", "Draft reply with Claude"],
    ["Draft reply with Claude", "Apply safety rules"],
    ["Apply safety rules", "Safe to post?"],
    ["Safe to post?", "Post reply", 0],
    ["Safe to post?", "Hold for approval", 1],
    ["Post reply", "Record as posted", 0],
    ["Post reply", "Hold: posting failed", 1],
  ]);

  const respond = (name, position, responseCode, responseBody) =>
    node(name, "n8n-nodes-base.respondToWebhook", 1.1, position, {
      respondWith: "json", responseBody, options: { responseCode },
    });
  const approved = workflow("reviewAgentSend1", "Review replies: post approved", [
    note("About", [-40, -220],
      "## Post approved replies\nThe approval page calls this webhook when a person approves a reply. The page shows the reply as posted only after the review site accepts it.", 520, 160),
    node("Reply approved", "n8n-nodes-base.webhook", 2, [0, 0], {
      httpMethod: "POST", path: "approved-reply", authentication: "headerAuth",
      responseMode: "responseNode", options: {},
    }, { webhookId: "review-agent-approved-reply", credentials: appSecret }),
    settings("Settings", [220, 0], { appUrl }),
    http("Post reply", [440, 0],
      post(`={{ ${S}.appUrl }}/api/platform/reviews/{{ $('Reply approved').item.json.body.reviewId }}/reply`,
        "={{ JSON.stringify({ reply: $('Reply approved').item.json.body.reply }) }}"),
      { onError: "continueErrorOutput" }),
    respond("Tell the page it worked", [680, -100], 200, '={{ JSON.stringify({ ok: true }) }}'),
    respond("Tell the page it failed", [680, 100], 502,
      "={{ JSON.stringify({ ok: false, error: $json.error?.message?.startsWith('409') ? 'This review already has a reply on the review site. You can skip it here.' : ($json.error?.message ?? 'The review site rejected the reply') }) }}"),
  ], [
    ["Reply approved", "Settings"],
    ["Settings", "Post reply"],
    ["Post reply", "Tell the page it worked", 0],
    ["Post reply", "Tell the page it failed", 1],
  ]);

  return { "draft-and-route": draft, "post-approved": approved };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  for (const [name, wf] of Object.entries(buildWorkflows()))
    writeFileSync(new URL(`workflows/${name}.json`, here), JSON.stringify(wf, null, 2) + "\n");
  console.log("Wrote n8n/workflows");
}
