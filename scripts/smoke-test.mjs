/**
 * End-to-end smoke test for weather-mcp.
 *
 * Spawns `dist/index.js` over stdio, connects with the MCP client SDK,
 * and checks that all tools, resources, and prompts are registered.
 *
 * Run: npm run smoke
 *
 * No API key required. Tool calls hit the live Open-Meteo API.
 */

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const failures = [];
function check(label, ok, detail = "") {
  const status = ok ? "PASS" : "FAIL";
  console.log(`  [${status}] ${label}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures.push(label);
}

const transport = new StdioClientTransport({
  command: process.execPath,
  args: ["dist/index.js"],
  env: { ...process.env },
  stderr: "pipe",
});
transport.stderr?.on("data", (d) => process.stderr.write(`[server] ${d}`));

const client = new Client({ name: "smoke-test", version: "0.0.1" });
await client.connect(transport);

console.log("server info:", await client.getServerVersion());

// --- tools ---
const tools = await client.listTools();
const toolNames = tools.tools.map((t) => t.name);
console.log("tools:", toolNames.join(", "));
check("2 tools registered", toolNames.length === 2, `got ${toolNames.length}`);
for (const expected of ["get-weather", "get-forecast"]) {
  check(`tool present: ${expected}`, toolNames.includes(expected));
}

// --- resources ---
// The weather://{city} template returns dynamic content.
// Verify it works by reading a URI.
const weatherRes = await client.readResource({ uri: "weather://London" });
check("weather://{city} resource returns content", weatherRes.contents.length > 0 && weatherRes.contents[0]?.text != null);

// --- prompts ---
const prompts = await client.listPrompts();
const promptNames = prompts.prompts.map((p) => p.name);
console.log("prompts:", promptNames.join(", "));
check("2 prompts registered", promptNames.length === 2);
for (const expected of ["plan-outing", "weather-alert"]) {
  check(`prompt present: ${expected}`, promptNames.includes(expected));
}

// --- prompt rendering ---
const outing = await client.getPrompt({ name: "plan-outing", arguments: { city: "London", activity: "picnic" } });
check("plan-outing prompt renders", outing.messages.some((m) => m.content.text?.includes("picnic")));

const alert = await client.getPrompt({ name: "weather-alert", arguments: { city: "London" } });
check("weather-alert prompt renders", alert.messages.some((m) => m.content.text?.includes("London")));

await client.close();
await transport.close();

console.log(failures.length === 0 ? "\nSMOKE TEST PASSED" : `\nSMOKE TEST FAILED (${failures.length}): ${failures.join(", ")}`);
process.exit(failures.length === 0 ? 0 : 1);
