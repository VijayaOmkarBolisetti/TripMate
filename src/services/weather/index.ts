import "server-only";
import { cached, fetchJson } from "@/lib/http";
import { geoKey } from "@/lib/geo";
import { prisma } from "@/lib/prisma";
import type { WeatherDay, WeatherIcon, WeatherReport } from "@/types";

// Weather from Open-Meteo (free, no key, CC BY 4.0). Forecast horizon: 16 days.
const PROVIDER = "Open-Meteo";

const WMO: Record<number, [string, WeatherIcon]> = {
  0: ["Clear sky", "clear"],
  1: ["Mainly clear", "clear"],
  2: ["Partly cloudy", "partly"],
  3: ["Overcast", "cloudy"],
  45: ["Fog", "fog"],
  48: ["Rime fog", "fog"],
  51: ["Light drizzle", "drizzle"],
  53: ["Drizzle", "drizzle"],
  55: ["Heavy drizzle", "drizzle"],
  56: ["Freezing drizzle", "drizzle"],
  57: ["Freezing drizzle", "drizzle"],
  61: ["Light rain", "rain"],
  63: ["Rain", "rain"],
  65: ["Heavy rain", "rain"],
  66: ["Freezing rain", "rain"],
  67: ["Freezing rain", "rain"],
  71: ["Light snow", "snow"],
  73: ["Snow", "snow"],
  75: ["Heavy snow", "snow"],
  77: ["Snow grains", "snow"],
  80: ["Light showers", "rain"],
  81: ["Showers", "rain"],
  82: ["Violent showers", "rain"],
  85: ["Snow showers", "snow"],
  86: ["Heavy snow showers", "snow"],
  95: ["Thunderstorm", "storm"],
  96: ["Thunderstorm with hail", "storm"],
  99: ["Thunderstorm with heavy hail", "storm"],
};

const describe = (code: number): [string, WeatherIcon] => WMO[code] ?? ["Unknown", "cloudy"];
const SEVERE_CODES = new Set([65, 67, 75, 82, 86, 95, 96, 99]);

interface OpenMeteoResponse {
  latitude: number;
  longitude: number;
  timezone: string;
  current?: {
    time: string;
    temperature_2m: number;
    apparent_temperature?: number;
    relative_humidity_2m?: number;
    wind_speed_10m?: number;
    weather_code: number;
    is_day?: number;
  };
  daily?: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    precipitation_probability_max?: (number | null)[];
    precipitation_sum?: (number | null)[];
    wind_speed_10m_max?: (number | null)[];
    sunrise?: string[];
    sunset?: string[];
  };
}

function toReport(data: OpenMeteoResponse, fetchedAt: Date, stale: boolean): WeatherReport {
  const daily: WeatherDay[] = (data.daily?.time ?? []).map((date, index) => {
    const code = data.daily!.weather_code[index];
    const [condition, icon] = describe(code);
    const wind = data.daily!.wind_speed_10m_max?.[index] ?? null;
    const rain = data.daily!.precipitation_sum?.[index] ?? null;
    return {
      date,
      code,
      condition,
      icon,
      tempMax: data.daily!.temperature_2m_max[index],
      tempMin: data.daily!.temperature_2m_min[index],
      precipitationProbability: data.daily!.precipitation_probability_max?.[index] ?? null,
      precipitationMm: rain,
      windMax: wind,
      sunrise: data.daily!.sunrise?.[index]?.slice(11, 16) ?? null,
      sunset: data.daily!.sunset?.[index]?.slice(11, 16) ?? null,
      severe: SEVERE_CODES.has(code) || (wind ?? 0) >= 60 || (rain ?? 0) >= 50,
    };
  });
  const current = data.current;
  return {
    provider: PROVIDER,
    latitude: data.latitude,
    longitude: data.longitude,
    timezone: data.timezone,
    fetchedAt: fetchedAt.toISOString(),
    stale,
    current: current
      ? {
          time: current.time,
          temperature: current.temperature_2m,
          apparentTemperature: current.apparent_temperature ?? null,
          humidity: current.relative_humidity_2m ?? null,
          windSpeed: current.wind_speed_10m ?? null,
          code: current.weather_code,
          condition: describe(current.weather_code)[0],
          icon: describe(current.weather_code)[1],
          isDay: current.is_day !== 0,
        }
      : null,
    daily,
    horizonEnd: daily.at(-1)?.date ?? null,
    // Open-Meteo has no official warnings feed; "severe" flags are derived from the forecast itself.
    warningsSupported: false,
  };
}

/** Current conditions and 16-day forecast. Falls back to the last stored snapshot (marked stale). */
export async function getWeather(lat: number, lng: number): Promise<WeatherReport> {
  const key = geoKey(lat, lng);
  return cached(`weather:${key}`, 30 * 60_000, async () => {
    const params = new URLSearchParams({
      latitude: lat.toFixed(4),
      longitude: lng.toFixed(4),
      timezone: "auto",
      forecast_days: "16",
      current: "temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day",
      daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,sunrise,sunset",
    });
    try {
      const data = await fetchJson<OpenMeteoResponse>(`https://api.open-meteo.com/v1/forecast?${params}`, { timeoutMs: 10_000, provider: PROVIDER });
      const fetchedAt = new Date();
      prisma.weatherSnapshot
        .upsert({
          where: { geoKey_provider: { geoKey: key, provider: PROVIDER } },
          update: { data: data as object, fetchedAt },
          create: { geoKey: key, provider: PROVIDER, data: data as object, fetchedAt },
        })
        .catch(() => undefined);
      return toReport(data, fetchedAt, false);
    } catch (error) {
      const snapshot = await prisma.weatherSnapshot.findUnique({ where: { geoKey_provider: { geoKey: key, provider: PROVIDER } } }).catch(() => null);
      if (snapshot) return toReport(snapshot.data as unknown as OpenMeteoResponse, snapshot.fetchedAt, true);
      throw error;
    }
  });
}

/** IANA timezone for a coordinate (from the weather provider), or null if it cannot be resolved. */
export async function timezoneFor(lat: number, lng: number): Promise<string | null> {
  try {
    return (await getWeather(lat, lng)).timezone || null;
  } catch {
    return null;
  }
}

/** Forecast days that fall inside a trip, keyed by date. Days beyond the provider horizon are absent. */
export function forecastForDates(report: WeatherReport, dates: string[]): Map<string, WeatherDay> {
  const wanted = new Set(dates);
  return new Map(report.daily.filter((day) => wanted.has(day.date)).map((day) => [day.date, day]));
}

export function isWetDay(day: WeatherDay): boolean {
  return day.severe || (day.precipitationProbability ?? 0) >= 60 || ["rain", "storm", "snow"].includes(day.icon);
}
