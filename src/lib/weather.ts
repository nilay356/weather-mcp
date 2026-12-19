/**
 * Weather client backed by the free Open-Meteo Forecast API.
 *
 * No API key required.
 * Docs: https://open-meteo.com/en/docs
 */

import { cityToCoords, type Coords } from "./geocode.js";

export class WeatherError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WeatherError";
  }
}

/** WMO weather-code-to-text map (https://open-meteo.com/en/docs). */
export const WMO_WEATHER_CODES: Record<number, string> = {
  0: "Clear sky",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Depositing rime fog",
  51: "Light drizzle",
  53: "Moderate drizzle",
  55: "Dense drizzle",
  56: "Light freezing drizzle",
  57: "Dense freezing drizzle",
  61: "Slight rain",
  63: "Moderate rain",
  65: "Heavy rain",
  66: "Light freezing rain",
  67: "Heavy freezing rain",
  71: "Slight snow",
  73: "Moderate snow",
  75: "Heavy snow",
  77: "Snow grains",
  80: "Slight rain showers",
  81: "Moderate rain showers",
  82: "Violent rain showers",
  85: "Slight snow showers",
  86: "Heavy snow showers",
  95: "Thunderstorm",
  96: "Thunderstorm with slight hail",
  99: "Thunderstorm with heavy hail",
};

export function weatherCodeToText(code: number): string {
  return WMO_WEATHER_CODES[code] ?? `Unknown (code ${code})`;
}

export interface CurrentConditions {
  location: Coords;
  temperature: number;
  feelsLike: number;
  humidity: number;
  windSpeed: number;
  condition: string;
  weatherCode: number;
  time: string;
}

export interface ForecastDay {
  date: string;
  max: number;
  min: number;
  precipitationProbabilityMax: number;
  condition: string;
  weatherCode: number;
}

export interface Forecast {
  location: Coords;
  days: ForecastDay[];
}

interface ForecastApiResponse {
  current?: {
    time: string;
    temperature_2m: number;
    relative_humidity_2m: number;
    apparent_temperature: number;
    weather_code: number;
    wind_speed_10m: number;
  };
  daily?: {
    time: string[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    precipitation_probability_max: number[];
    weather_code: number[];
  };
}

function validateDays(days: number): void {
  if (!Number.isInteger(days) || days < 1 || days > 7) {
    throw new WeatherError(`Days must be an integer between 1 and 7 (got ${days}).`);
  }
}

/**
 * fetch with retries on network-level failures (DNS blips, resets, timeouts).
 * HTTP error statuses are returned normally - only thrown TypeErrors retry.
 */
export async function fetchWithRetry(url: string, attempts = 3): Promise<Response> {
  let lastErr: unknown = null;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fetch(url);
    } catch (err) {
      lastErr = err;
      if (i < attempts - 1) {
        await new Promise((r) => setTimeout(r, 400 * (i + 1)));
      }
    }
  }
  throw lastErr;
}

async function fetchForecastJson(lat: number, lon: number, extra: string): Promise<ForecastApiResponse> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m` +
    `&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code` +
    `&timezone=auto${extra}`;
  let res: Response;
  try {
    res = await fetchWithRetry(url);
  } catch (err) {
    throw new WeatherError(`Forecast request failed: ${(err as Error).message}`);
  }
  if (!res.ok) {
    throw new WeatherError(`Forecast API error (${res.status}).`);
  }
  return (await res.json()) as ForecastApiResponse;
}

/** Get current conditions for a city. */
export async function getCurrent(city: string): Promise<CurrentConditions> {
  const location = await cityToCoords(city);
  const data = await fetchForecastJson(location.latitude, location.longitude, "");
  const current = data.current;
  if (!current) {
    throw new WeatherError(`No current weather data returned for "${city}".`);
  }
  return {
    location,
    temperature: current.temperature_2m,
    feelsLike: current.apparent_temperature,
    humidity: current.relative_humidity_2m,
    windSpeed: current.wind_speed_10m,
    condition: weatherCodeToText(current.weather_code),
    weatherCode: current.weather_code,
    time: current.time,
  };
}

/** Get a daily forecast for a city (1-7 days). */
export async function getForecast(city: string, days = 3): Promise<Forecast> {
  validateDays(days);
  const location = await cityToCoords(city);
  const data = await fetchForecastJson(
    location.latitude,
    location.longitude,
    `&forecast_days=${days}`
  );
  const daily = data.daily;
  if (!daily || !daily.time) {
    throw new WeatherError(`No daily forecast data returned for "${city}".`);
  }
  const out: ForecastDay[] = daily.time.slice(0, days).map((date, i) => {
    const code = daily.weather_code?.[i] ?? -1;
    return {
      date,
      max: daily.temperature_2m_max?.[i] ?? NaN,
      min: daily.temperature_2m_min?.[i] ?? NaN,
      precipitationProbabilityMax: daily.precipitation_probability_max?.[i] ?? 0,
      condition: weatherCodeToText(code),
      weatherCode: code,
    };
  });
  return { location, days: out };
}

/** Format current conditions as human-readable text. */
export function formatCurrent(c: CurrentConditions): string {
  const place = c.location.country
    ? `${c.location.name}, ${c.location.country}`
    : c.location.name;
  return [
    `# Current weather in ${place}`,
    `Condition: ${c.condition}`,
    `Temperature: ${c.temperature}°C (feels like ${c.feelsLike}°C)`,
    `Humidity: ${c.humidity}%`,
    `Wind: ${c.windSpeed} km/h`,
    `Observed at: ${c.time}`,
  ].join("\n");
}

/** Format a forecast as human-readable text. */
export function formatForecast(f: Forecast): string {
  const place = f.location.country
    ? `${f.location.name}, ${f.location.country}`
    : f.location.name;
  const lines = [`# ${f.days.length}-day forecast for ${place}`, ""];
  for (const d of f.days) {
    lines.push(
      `${d.date}: ${d.condition}, ${d.min}°C – ${d.max}°C, precipitation probability ${d.precipitationProbabilityMax}%`
    );
  }
  return lines.join("\n");
}
