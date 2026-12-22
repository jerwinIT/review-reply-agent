// Loads the credentials and both workflows into the project's own n8n.
//   npm run n8n:setup             uses the real Claude API (needs ANTHROPIC_API_KEY in .env)
//   npm run n8n:setup -- --mock   uses the free stand-in started by `npm run mock:claude`
// Run it again after changing .env or anything in n8n/. Stop n8n first.
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

import { buildWorkflows } from "../n8n/build.mjs";
import { n8n, root } from "./n8n-env.mjs";

const mock = process.argv.includes("--mock");

if (!existsSync(`${root}.env`)) {
  const secret = randomBytes(24).toString("hex");
  const example = readFileSync(`${root}.env.example`, "utf8");
  writeFileSync(`${root}.env`, example.replace(/^AGENT_SECRET=$/m, `AGENT_SECRET=${secret}`));
  process.loadEnvFile(`${root}.env`);
  console.log("Created .env with a new AGENT_SECRET.");
}
const { AGENT_SECRET, ANTHROPIC_API_KEY, APP_URL = "http://localhost:3000" } = process.env;
if (!AGENT_SECRET) fail("Set AGENT_SECRET in .env first.");
if (!mock && !ANTHROPIC_API_KEY)
  fail("Set ANTHROPIC_API_KEY in .env first, or add --mock to try it without a key.");

const tmp = `${root}.n8n/import`;
rmSync(tmp, { recursive: true, force: true });
mkdirSync(`${tmp}/workflows`, { recursive: true });
try {
  const header = (id, name, header, value) => ({ id, name, type: "httpHeaderAuth", data: { name: header, value } });
  writeFileSync(`${tmp}/credentials.json`, JSON.stringify([
    header("reviewAgentApp01", "Reply desk secret", "x-agent-secret", AGENT_SECRET),
    header("reviewAgentKey01", "Claude API key", "x-api-key", mock ? "mock" : ANTHROPIC_API_KEY),
  ]));
  const workflows = buildWorkflows({ appUrl: APP_URL, ...(mock && { claudeUrl: "http://127.0.0.1:4010" }) });
  for (const [name, wf] of Object.entries(workflows))
    writeFileSync(`${tmp}/workflows/${name}.json`, JSON.stringify(wf));

  n8n("import:credentials", `--input="${tmp}/credentials.json"`);
  n8n("import:workflow", "--separate", `--input="${tmp}/workflows"`);
  for (const wf of Object.values(workflows)) n8n("publish:workflow", `--id=${wf.id}`);
} finally {
  // n8n keeps its own encrypted copy, so don't leave the plain one behind.
  rmSync(tmp, { recursive: true, force: true });
}
console.log(`\nReady${mock ? " (using the mock Claude, start it with: npm run mock:claude)" : ""}. Start n8n with: npm run n8n`);

function fail(message) {
  console.error(message);
  process.exit(1);
}
