import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const root = fileURLToPath(new URL("../", import.meta.url));
if (existsSync(`${root}.env`)) process.loadEnvFile(`${root}.env`);

const N8N_VERSION = "2.50.17";

/** Runs n8n with its data in ./.n8n, separate from any other n8n on this computer. */
export function n8n(...args) {
  // N8N_COMMAND lets you point at an n8n you already installed.
  const command = process.env.N8N_COMMAND ?? `npx --yes n8n@${N8N_VERSION}`;
  const { ANTHROPIC_API_KEY, AGENT_SECRET, APPROVAL_PASSWORD, ...env } = process.env;
  const result = spawnSync(`${command} ${args.join(" ")}`, {
    shell: true,
    stdio: "inherit",
    env: {
      N8N_DIAGNOSTICS_ENABLED: "false",
      N8N_LISTEN_ADDRESS: "127.0.0.1",
      ...env,
      N8N_USER_FOLDER: `${root}.n8n`,
    },
  });
  if (result.status) process.exit(result.status);
}
