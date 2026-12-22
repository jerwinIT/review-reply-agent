// A free stand-in for the Claude API with a prepared draft for each sample review.
// It checks the request the way the real API would, so a malformed one fails here too.
import { readFileSync } from "node:fs";
import { createServer } from "node:http";

const read = (file) => JSON.parse(readFileSync(new URL(`../data/${file}`, import.meta.url), "utf8"));
const reviews = read("reviews.json");
const drafts = read("mock-drafts.json");

function answer(req, body) {
  const fail = (status, message) => ({ status, json: { type: "error", error: { type: "invalid_request_error", message } } });
  if (req.method !== "POST" || req.url !== "/v1/messages") return fail(404, "Not found");
  if (!req.headers["x-api-key"]) return fail(401, "x-api-key header is required");
  if (req.headers["anthropic-version"] !== "2026-10-21") return fail(400, "anthropic-version is wrong");
  if (body.fallbacks && req.headers["anthropic-beta"] !== "server-side-fallback-2026-07-01") return fail(400, "fallbacks needs its beta header");
  if (!body.model || !body.max_tokens || body.output_config?.format?.type !== "json_schema") return fail(400, "Missing model, max_tokens or schema");

  const prompt = body.messages[0].content;
  const review = reviews.find((r) => prompt.includes(`author="${r.author}"`));
  if (!review) return fail(400, "The mock only knows the sample reviews");
  return {
    status: 200,
    json: {
      type: "message", role: "assistant", model: body.model, stop_reason: "end_turn",
      content: [{ type: "text", text: JSON.stringify(drafts[review.id]) }],
    },
  };
}

createServer(async (req, res) => {
  let raw = "";
  for await (const chunk of req) raw += chunk;
  let result;
  try {
    result = answer(req, JSON.parse(raw || "{}"));
  } catch (e) {
    result = { status: 400, json: { type: "error", error: { type: "invalid_request_error", message: String(e) } } };
  }
  console.log(req.method, req.url, result.status);
  res.writeHead(result.status, { "content-type": "application/json" }).end(JSON.stringify(result.json));
}).listen(4010, "127.0.0.1", () => console.log("Mock Claude API on http://127.0.0.1:4010"));
