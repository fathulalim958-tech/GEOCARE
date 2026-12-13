import { isWithinIndonesiaPolygon } from "../../lib/indonesia-boundary";
import type {
  FlightCounts,
  FlightFreshness,
  FlightPosition,
} from "../../types/flights";

/**
 * Centralized, configurable freshness thresholds (in seconds) based strictly on
 * OpenSky `time_position` (never `last_contact` or API response clock).
 */
export const FLIGHT_FRESHNESS_CONFIG = {
  freshMaxAgeSeconds: 30,
  delayedMaxAgeSeconds: 60,
  /** Retain stale positions briefly so users see STALE instead of blank disappearance */
  retainMaxAgeSeconds: 300,
  maxFutureSkewSeconds: 10,
} as const;

export function classifyFlightFreshness(
  positionTime: number,
  nowSeconds = Math.floor(Date.now() / 1000)
): { freshness: FlightFreshness; positionAgeSeconds: number; isStale: boolean } {
  const age = Math.max(0, Math.floor(nowSeconds - positionTime));
  if (age <= FLIGHT_FRESHNESS_CONFIG.freshMaxAgeSeconds) {
    return { freshness: "FRESH", positionAgeSeconds: age, isStale: false };
  }
  if (age <= FLIGHT_FRESHNESS_CONFIG.delayedMaxAgeSeconds) {
    return { freshness: "DELAYED", positionAgeSeconds: age, isStale: false };
  }
  return { freshness: "STALE", positionAgeSeconds: age, isStale: true };
}

export function computeFlightCounts(
  flights: FlightPosition[],
  nowSeconds = Math.floor(Date.now() / 1000)
): FlightCounts {
  const seen = new Set<string>();
  let currentFlightCount = 0;
  let delayedFlightCount = 0;
  let staleFlightCount = 0;
  let airborneCount = 0;
  let onGroundCount = 0;

  for (const flight of flights) {
    if (seen.has(flight.icao24)) continue;
    if (
      !Number.isFinite(flight.latitude) ||
      !Number.isFinite(flight.longitude) ||
      !Number.isFinite(flight.positionTime) ||
      !isWithinIndonesiaPolygon({
        latitude: flight.latitude,
        longitude: flight.longitude,
      })
    ) {
      continue;
    }
    seen.add(flight.icao24);

    const { freshness } = classifyFlightFreshness(flight.positionTime, nowSeconds);
    if (freshness === "FRESH") {
      currentFlightCount += 1;
      if (flight.onGround === false) airborneCount += 1;
      else if (flight.onGround === true) onGroundCount += 1;
    } else if (freshness === "DELAYED") {
      delayedFlightCount += 1;
    } else {
      staleFlightCount += 1;
    }
  }

  return {
    currentFlightCount,
    delayedFlightCount,
    staleFlightCount,
    airborneCount,
    onGroundCount,
  };
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function nullableText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text.length > 0 ? text : null;
}

function normalizeHeading(value: unknown): number | null {
  const heading = finiteNumber(value);
  if (heading === null || heading < 0 || heading > 360) return null;
  return heading === 360 ? 0 : Number(heading.toFixed(1));
}

function normalizeFlightState(
  row: unknown[],
  nowSeconds: number
): FlightPosition | null {
  const icao24 = nullableText(row[0])?.toLowerCase() ?? null;
  const longitude = finiteNumber(row[5]);
  const latitude = finiteNumber(row[6]);
  // Strictly use time_position (row[3]) for coordinate freshness; never substitute last_contact (row[4])
  const positionTime = finiteNumber(row[3]);
  const lastContactTime = finiteNumber(row[4]);

  if (
    !icao24 ||
    !/^[a-f0-9]{6}$/.test(icao24) ||
    longitude === null ||
    latitude === null ||
    positionTime === null ||
    lastContactTime === null ||
    positionTime > nowSeconds + FLIGHT_FRESHNESS_CONFIG.maxFutureSkewSeconds ||
    lastContactTime > nowSeconds + FLIGHT_FRESHNESS_CONFIG.maxFutureSkewSeconds ||
    nowSeconds - positionTime > FLIGHT_FRESHNESS_CONFIG.retainMaxAgeSeconds ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180 ||
    !isWithinIndonesiaPolygon({ latitude, longitude })
  ) {
    return null;
  }

  const { freshness, positionAgeSeconds, isStale } = classifyFlightFreshness(
    positionTime,
    nowSeconds
  );

  const onGround = typeof row[8] === "boolean" ? row[8] : null;
  const altitude = finiteNumber(row[7]);
  const geometricAltitude = finiteNumber(row[13]);
  const groundSpeed = finiteNumber(row[9]);
  const verticalRate = finiteNumber(row[11]);
  const positionSource = finiteNumber(row[16]);

  return {
    icao24,
    callsign: nullableText(row[1]),
    originCountry: nullableText(row[2]),
    latitude,
    longitude,
    positionTime,
    lastContactTime,
    barometricAltitudeMeters: altitude,
    geometricAltitudeMeters: geometricAltitude,
    groundSpeedMetersPerSecond:
      groundSpeed !== null && groundSpeed >= 0 ? groundSpeed : null,
    trackDegrees: normalizeHeading(row[10]),
    verticalRateMetersPerSecond: verticalRate,
    onGround,
    positionSource:
      positionSource !== null && Number.isInteger(positionSource)
        ? positionSource
        : null,
    freshness,
    positionAgeSeconds,
    isStale,
  };
}

export function normalizeOpenSkyStates(
  payload: unknown,
  nowSeconds = Math.floor(Date.now() / 1000)
): {
  flights: FlightPosition[];
  snapshotTime: number | null;
  rawStateCount: number;
  ignoredStateCount: number;
  counts: FlightCounts;
} {
  if (typeof payload !== "object" || payload === null) {
    throw new Error("Respons OpenSky tidak berbentuk objek.");
  }

  const response = payload as { states?: unknown; time?: unknown };
  if (response.states !== null && !Array.isArray(response.states)) {
    throw new Error(
      "Respons OpenSky tidak memiliki daftar state vector yang valid."
    );
  }

  const states: unknown[] = Array.isArray(response.states)
    ? response.states
    : [];
  const uniqueFlights = new Map<string, FlightPosition>();
  let ignoredStateCount = 0;

  for (const row of states) {
    if (!Array.isArray(row)) {
      ignoredStateCount += 1;
      continue;
    }
    const flight = normalizeFlightState(row, nowSeconds);
    if (!flight) {
      ignoredStateCount += 1;
      continue;
    }

    const current = uniqueFlights.get(flight.icao24);
    // Prefer newer positionTime first; use lastContactTime only as tie-breaker
    if (
      !current ||
      flight.positionTime > current.positionTime ||
      (flight.positionTime === current.positionTime &&
        flight.lastContactTime > current.lastContactTime)
    ) {
      uniqueFlights.set(flight.icao24, flight);
    }
  }

  const flights = [...uniqueFlights.values()].sort((a, b) =>
    (a.callsign ?? a.icao24).localeCompare(b.callsign ?? b.icao24)
  );
  const snapshotTime = finiteNumber(response.time);
  const counts = computeFlightCounts(flights, nowSeconds);

  return {
    flights,
    snapshotTime,
    rawStateCount: states.length,
    ignoredStateCount,
    counts,
  };
}
