/**
 * Builds the weather-mcp server: tools, resources, and prompts.
 *
 * Tools: get-weather (current conditions), get-forecast (daily forecast).
 * Resources: weather://{city}.
 * Prompts: plan-outing and weather-alert.
 *
 * Data by Open-Meteo (https://open-meteo.com). No API key required.
 */

import { z } from "zod";
import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

import {
  WeatherError,
  formatCurrent,
  formatForecast,
  getCurrent,
  getForecast,
} from "./lib/weather.js";

export const SERVER_INFO = {
  name: "weather-mcp",
  version: "0.1.0",
} as const;

function textResult(text: string, isError = false): CallToolResult {
  return { content: [{ type: "text", text }], ...(isError ? { isError } : {}) };
}

export function createServer(): McpServer {
  const server = new McpServer({
    name: SERVER_INFO.name,
    version: SERVER_INFO.version,
  });

  // ---------------------------------------------------------------------------
  // Tools
  // ---------------------------------------------------------------------------

  server.registerTool(
    "get-weather",
    {
      title: "Get Current Weather",
      description:
        "Get the current weather conditions for a city (temperature, feels-like, humidity, wind, condition). Uses the free Open-Meteo API — no key needed.",
      inputSchema: {
        city: z
          .string()
          .min(1)
          .max(100)
          .describe("City name (e.g., 'London' or 'Tokyo')"),
      },
    },
    async ({ city }) => {
      try {
        const current = await getCurrent(city);
        return textResult(formatCurrent(current));
      } catch (err) {
        if (err instanceof WeatherError) return textResult(err.message, true);
        throw err;
      }
    }
  );

  server.registerTool(
    "get-forecast",
    {
      title: "Get Weather Forecast",
      description:
        "Get a daily weather forecast for a city (high/low temps, condition, precipitation probability). Uses the free Open-Meteo API — no key needed.",
      inputSchema: {
        city: z
          .string()
          .min(1)
          .max(100)
          .describe("City name (e.g., 'London' or 'Tokyo')"),
        days: z
          .number()
          .min(1)
          .max(7)
          .optional()
          .default(3)
          .describe("Number of forecast days (1-7, default 3)"),
      },
    },
    async ({ city, days }) => {
      try {
        const forecast = await getForecast(city, days);
        return textResult(formatForecast(forecast));
      } catch (err) {
        if (err instanceof WeatherError) return textResult(err.message, true);
        throw err;
      }
    }
  );

  // ---------------------------------------------------------------------------
  // Resources
  // ---------------------------------------------------------------------------

  server.registerResource(
    "weather",
    new ResourceTemplate("weather://{city}", {
      list: async () => ({ resources: [] }),
    }),
    {
      title: "Current Weather",
      description: "Current weather conditions for a city, e.g. weather://London",
      mimeType: "text/plain",
    },
    async (uri, variables) => {
      const rawCity = Array.isArray(variables.city) ? variables.city[0] : variables.city;
      const decodedCity = decodeURIComponent(rawCity);
      try {
        const current = await getCurrent(decodedCity ?? "");
        return {
          contents: [{ uri: uri.toString(), mimeType: "text/plain", text: formatCurrent(current) }],
        };
      } catch (err) {
        if (err instanceof WeatherError) {
          return { contents: [{ uri: uri.toString(), mimeType: "text/plain", text: err.message }] };
        }
        throw err;
      }
    }
  );

  // ---------------------------------------------------------------------------
  // Prompts
  // ---------------------------------------------------------------------------

  server.registerPrompt(
    "plan-outing",
    {
      title: "Plan an Outing",
      description:
        "Checks the weather for a city and asks the AI to advise whether an activity is a good idea.",
      argsSchema: {
        city: z.string().describe("The city for the outing"),
        activity: z.string().describe("The planned activity (e.g., 'picnic', 'hiking')"),
      },
    },
    async ({ city, activity }) => {
      return {
        messages: [
          {
            role: "user",
            content: {
              type: "text",
              text: `Should I plan "${activity}" in "${city}"? Use the get-forecast tool to check the weather, then advise.\n\nCall: get-forecast(city="${city}", days=3)\n\nConsider temperature, precipitation probability, wind, and conditions. Give a clear go / no-go recommendation with reasons, plus the best day if the forecast covers multiple days.`,
            },
          },
        ],
      };
    }
  );

  server.registerPrompt(
    "weather-alert",
    {
      title: "Weather Alert Check",
      description:
        "Checks the current weather and forecast for a city and asks the AI to flag anything worth worrying about.",
      argsSchema: {
        city: z.string().describe("The city to check"),
      },
    },
    async ({ city }) => {
      return {
        messages: [
          {
            role: "user",
            content: {
              type: "text",
              text: `Check the weather in "${city}" for anything worth worrying about. Use the get-weather and get-forecast tools, then summarize.\n\nCalls:\n- get-weather(city="${city}")\n- get-forecast(city="${city}", days=3)\n\nFlag extreme temperatures, high precipitation probability, strong wind, thunderstorms, snow, or fog. If nothing looks severe, say so plainly.`,
            },
          },
        ],
      };
    }
  );

  return server;
}
