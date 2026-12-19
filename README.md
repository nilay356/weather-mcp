# weather-mcp

An MCP server that gives any AI agent the power to get **current weather** and **forecasts**. Built on the free [Open-Meteo API](https://open-meteo.com) — no API key required.

## What it can do

| Kind | Name | What it does |
| --- | --- | --- |
| Tool | `get-weather` | Current conditions for a city (temperature, feels-like, humidity, wind, condition) |
| Tool | `get-forecast` | Daily forecast for a city (high/low, condition, precipitation probability, 1-7 days) |
| Resource | `weather://{city}` | Current conditions as a browsable resource |
| Prompt | `plan-outing` | Check the forecast and advise whether an activity is a good idea |
| Prompt | `weather-alert` | Check current + forecast and flag anything worth worrying about |

## Quick start

```sh
npm install
npm run build        # compiles src/ → dist/
npm run smoke        # end-to-end test (registration + prompt checks)
```

No API key needed — just build and run.

## Run it

**stdio (default — what OpenCode, Claude Desktop, etc. use):**
```sh
node dist/index.js
```

**Or over HTTP (Streamable HTTP transport):**
```sh
node dist/index.js --http --port 3000
# endpoint: http://127.0.0.1:3000/mcp
```

## Connect it to an MCP client

### OpenCode

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "servers": {
      "weather-mcp": {
        "type": "local",
        "command": ["node", "dist/index.js"],
        "cwd": "."
      }
    }
  }
}
```

### Claude Desktop

Edit `claude_desktop_config.json` (Claude → Settings → Developer → Edit Config):

```json
{
  "mcpServers": {
    "weather-mcp": {
      "command": "node",
      "args": ["C:\\path\\to\\weather-mcp\\dist\\index.js"]
    }
  }
}
```

## Example usage

When connected, the AI agent can do things like:

- **"What's the weather in Tokyo right now?"** → uses `get-weather` tool
- **"Will it rain in London this weekend?"** → uses `get-forecast` tool
- **"Should I plan a picnic in Paris?"** → uses `plan-outing` prompt
- **"Anything to worry about weather-wise in New York?"** → uses `weather-alert` prompt

## Project layout

```
src/
  index.ts          entry point (arg parsing, stdio vs HTTP)
  server.ts         builds the MCP server: all tools, resources, prompts
  http.ts           optional Streamable HTTP transport
  lib/
    geocode.ts      Open-Meteo geocoding client (city → coordinates)
    weather.ts      Open-Meteo forecast client + WMO code map
scripts/
  smoke-test.mjs    end-to-end test
```

## Commands

| Command | Purpose |
| --- | --- |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm run dev` | Run with hot reload (via `tsx watch`) |
| `npm run smoke` | End-to-end test over stdio |
| `npm run inspector` | Launch the MCP Inspector UI |

## Data source

Weather data by [Open-Meteo](https://open-meteo.com) (free for non-commercial use, no key required).
