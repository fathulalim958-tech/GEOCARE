export type FlightFeedStatus =
  | "AVAILABLE"
  | "UNAVAILABLE"
  | "RATE_LIMITED"
  | "UNCONFIGURED";

export type FlightFreshness = "FRESH" | "DELAYED" | "STALE";

export type AdsbConnectionStatus =
  | "CONNECTED"
  | "UPDATING"
  | "DEGRADED"
  | "STALE"
  | "UNAVAILABLE"
  | "EMPTY";

export interface FlightCounts {
  /** Fresh positions (<= 30s) valid inside Indonesia polygon */
  currentFlightCount: number;
  /** Delayed positions (31s..60s) valid inside Indonesia polygon */
  delayedFlightCount: number;
  /** Stale positions (> 60s) retained for visibility/history */
  staleFlightCount: number;
  /** Fresh airborne aircraft (onGround === false) */
  airborneCount: number;
  /** Fresh on-ground aircraft (onGround === true) */
  onGroundCount: number;
}

export interface FlightPosition {
  icao24: string;
  callsign: string | null;
  originCountry: string | null;
  latitude: number;
  longitude: number;
  positionTime: number;
  lastContactTime: number;
  barometricAltitudeMeters: number | null;
  geometricAltitudeMeters: number | null;
  groundSpeedMetersPerSecond: number | null;
  trackDegrees: number | null;
  verticalRateMetersPerSecond: number | null;
  onGround: boolean | null;
  positionSource: number | null;
  freshness: FlightFreshness;
  positionAgeSeconds: number;
  isStale: boolean;
}

export interface FlightFeed {
  status: FlightFeedStatus;
  connectionStatus: AdsbConnectionStatus;
  flights: FlightPosition[];
  counts: FlightCounts;
  /** Timestamp of OpenSky's snapshot (seconds) if provided */
  snapshotTime: number | null;
  /** ISO timestamp when API data was last successfully fetched */
  lastSuccessfulFetchAt: string | null;
  /** ISO timestamp of the latest API fetch attempt */
  lastAttemptAt: string | null;
  /** Backward-compatible alias for lastSuccessfulFetchAt */
  fetchedAt: string | null;
  refreshAfterSeconds: number;
  retryAfterSeconds: number | null;
  authMode: "ANONYMOUS" | "OAUTH2";
  cacheHit: boolean;
  isFallbackSnapshot: boolean;
  remainingCredits: number | null;
  rawStateCount: number;
  ignoredStateCount: number;
  error: string | null;
}
