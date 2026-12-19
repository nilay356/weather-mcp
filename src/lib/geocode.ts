/**
 * Geocoding client backed by the free Open-Meteo Geocoding API.
 *
 * No API key required.
 * Docs: https://open-meteo.com/en/docs/geocoding-api
 */

import { WeatherError, fetchWithRetry } from "./weather.js";

export interface Coords {
  name: string;
  country: string;
  latitude: number;
  longitude: number;
}

interface GeocodingApiResult {
  name: string;
  country?: string;
  latitude: number;
  longitude: number;
}

interface GeocodingApiResponse {
  results?: GeocodingApiResult[];
}

/** Resolve a city name to coordinates. Throws WeatherError when no match is found. */
export async function cityToCoords(city: string): Promise<Coords> {
  const trimmed = city.trim();
  if (!trimmed) {
    throw new WeatherError("City must be a non-empty string.");
  }
  const url =
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmed)}` +
    `&count=1&language=en&format=json`;
  let res: Response;
  try {
    res = await fetchWithRetry(url);
  } catch (err) {
    throw new WeatherError(`Geocoding request failed for "${trimmed}": ${(err as Error).message}`);
  }
  if (!res.ok) {
    throw new WeatherError(`Geocoding API error (${res.status}) for "${trimmed}".`);
  }
  const data = (await res.json()) as GeocodingApiResponse;
  const first = data.results?.[0];
  if (!first) {
    throw new WeatherError(`No location found for "${trimmed}". Try a different spelling or a larger nearby city.`);
  }
  return {
    name: first.name,
    country: first.country ?? "",
    latitude: first.latitude,
    longitude: first.longitude,
  };
}
