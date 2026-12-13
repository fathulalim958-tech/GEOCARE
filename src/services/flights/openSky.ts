import { INDONESIA_MAP_BOUNDS } from "@/lib/geo";
import { isWithinIndonesiaPolygon } from "@/lib/indonesia-boundary";
import {
  classifyFlightFreshness,
  computeFlightCounts,
  FLIGHT_FRESHNESS_CONFIG,
  normalizeOpenSkyStates,
} from "./normalization";
import type {
  AdsbConnectionStatus,
  FlightFeed,
  FlightFeedStatus,
  FlightPosition,
} from "@/types/flights";

const OPEN_SKY_API_URL = "https://opensky-network.org/api/states/all";
const OPEN_SKY_TOKEN_URL =
  "https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token";
const TOKEN_REFRESH_MARGIN_SECONDS = 30;
const REQUEST_TIMEOUT_MS = process.env.VERCEL ? 4_500 : 12_000;
const TOKEN_TIMEOUT_MS = process.env.VERCEL ? 5_000 : 15_000;
const MAX_BACKOFF_SECONDS = 300;
const BASE_BACKOFF_SECONDS = 30;

function getRefreshSeconds(authenticated: boolean): number {
  const envVal = authenticated
    ? Number(process.env.OPENSKY_REFRESH_SECONDS)
    : Number(process.env.OPENSKY_ANONYMOUS_REFRESH_SECONDS);
  if (Number.isFinite(envVal) && envVal >= 15 && envVal <= 3600) {
    return Math.round(envVal);
  }
  return authenticated ? 120 : 900;
}

interface CachedToken {
  accessToken: string;
  expiresAt: number;
}

interface CachedFlightFeed {
  expiresAt: number;
  feed: FlightFeed;
}

interface GoodSnapshot {
  flights: FlightPosition[];
  snapshotTime: number | null;
  lastSuccessfulFetchAt: string;
  rawStateCount: number;
  ignoredStateCount: number;
}

let cachedToken: CachedToken | null = null;
let cachedFeed: CachedFlightFeed | null = null;
let lastGoodSnapshot: GoodSnapshot | null = null;
let flightRequest: Promise<FlightFeed> | null = null;
let consecutiveFailures = 0;

function stripQuotes(value: string): string {
  return value.trim().replace(/^["']|["']$/g, "").trim();
}

function getCredentials(): { clientId: string; clientSecret: string } {
  return {
    clientId: stripQuotes(process.env.OPENSKY_CLIENT_ID ?? ""),
    clientSecret: stripQuotes(process.env.OPENSKY_CLIENT_SECRET ?? ""),
  };
}

function parseRetryAfterHeader(headers: Headers, fallbackSeconds: number): number {
  const openSkyRetry = headers.get("X-Rate-Limit-Retry-After-Seconds");
  if (openSkyRetry !== null) {
    const num = Number(openSkyRetry);
    if (Number.isFinite(num) && num > 0) {
      return Math.max(15, Math.ceil(num));
    }
  }

  const stdRetry = headers.get("Retry-After");
  if (stdRetry !== null) {
    const num = Number(stdRetry);
    if (Number.isFinite(num) && num > 0) {
      return Math.max(15, Math.ceil(num));
    }
    const parsedDate = Date.parse(stdRetry);
    if (Number.isFinite(parsedDate)) {
      const diffSec = Math.ceil((parsedDate - Date.now()) / 1000);
      if (diffSec > 0) return Math.max(15, diffSec);
    }
  }

  return fallbackSeconds;
}

function computeBackoffSeconds(failures: number): number {
  const exp = Math.min(failures - 1, 4);
  return Math.min(MAX_BACKOFF_SECONDS, BASE_BACKOFF_SECONDS * Math.pow(2, exp));
}

function logAdsbEvent(event: Record<string, unknown>): void {
  const line = JSON.stringify({
    service: "geocare-opensky",
    ts: new Date().toISOString(),
    ...event,
  });
  if (event.level === "warn" || event.level === "error") {
    console.warn(line);
  } else {
    console.info(line);
  }
}

async function getAccessToken(
  credentials: { clientId: string; clientSecret: string },
  forceRefresh = false
): Promise<string> {
  if (
    !forceRefresh &&
    cachedToken &&
    cachedToken.expiresAt > Date.now() + TOKEN_REFRESH_MARGIN_SECONDS * 1000
  ) {
    return cachedToken.accessToken;
  }

  const response = await fetch(OPEN_SKY_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: credentials.clientId,
      client_secret: credentials.clientSecret,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(TOKEN_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`OpenSky OAuth2 gagal (HTTP ${response.status}).`);
  }

  const tokenData = (await response.json()) as {
    access_token?: unknown;
    expires_in?: unknown;
  };
  if (
    typeof tokenData.access_token !== "string" ||
    tokenData.access_token.length === 0
  ) {
    throw new Error("OpenSky OAuth2 tidak mengembalikan access token.");
  }

  const expiresIn =
    typeof tokenData.expires_in === "number" &&
    Number.isFinite(tokenData.expires_in)
      ? Math.max(tokenData.expires_in, TOKEN_REFRESH_MARGIN_SECONDS + 1)
      : 1800;
  cachedToken = {
    accessToken: tokenData.access_token,
    expiresAt: Date.now() + expiresIn * 1000,
  };
  return cachedToken.accessToken;
}

function buildFallbackFeed(
  status: FlightFeedStatus,
  authMode: FlightFeed["authMode"],
  refreshAfterSeconds: number,
  retryAfterSeconds: number | null,
  remainingCredits: number | null,
  error: string,
  attemptIso: string
): FlightFeed {
  const nowSeconds = Math.floor(Date.now() / 1000);

  if (lastGoodSnapshot && lastGoodSnapshot.flights.length > 0) {
    const retainedFlights = lastGoodSnapshot.flights
      .filter(
        (f) =>
          nowSeconds - f.positionTime <=
          FLIGHT_FRESHNESS_CONFIG.retainMaxAgeSeconds
      )
      .map((f) => {
        const cls = classifyFlightFreshness(f.positionTime, nowSeconds);
        return { ...f, ...cls };
      });

    if (retainedFlights.length > 0) {
      const counts = computeFlightCounts(retainedFlights, nowSeconds);
      const connectionStatus: AdsbConnectionStatus =
        counts.currentFlightCount + counts.delayedFlightCount > 0
          ? "DEGRADED"
          : "STALE";

      return {
        status,
        connectionStatus,
        flights: retainedFlights,
        counts,
        snapshotTime: lastGoodSnapshot.snapshotTime,
        lastSuccessfulFetchAt: lastGoodSnapshot.lastSuccessfulFetchAt,
        lastAttemptAt: attemptIso,
        fetchedAt: lastGoodSnapshot.lastSuccessfulFetchAt,
        refreshAfterSeconds,
        retryAfterSeconds,
        authMode,
        cacheHit: false,
        isFallbackSnapshot: true,
        remainingCredits,
        rawStateCount: lastGoodSnapshot.rawStateCount,
        ignoredStateCount: lastGoodSnapshot.ignoredStateCount,
        error,
      };
    }
  }

  return {
    status,
    connectionStatus: "UNAVAILABLE",
    flights: [],
    counts: {
      currentFlightCount: 0,
      delayedFlightCount: 0,
      staleFlightCount: 0,
      airborneCount: 0,
      onGroundCount: 0,
    },
    snapshotTime: lastGoodSnapshot?.snapshotTime ?? null,
    lastSuccessfulFetchAt: lastGoodSnapshot?.lastSuccessfulFetchAt ?? null,
    lastAttemptAt: attemptIso,
    fetchedAt: lastGoodSnapshot?.lastSuccessfulFetchAt ?? null,
    refreshAfterSeconds,
    retryAfterSeconds,
    authMode,
    cacheHit: false,
    isFallbackSnapshot: false,
    remainingCredits,
    rawStateCount: 0,
    ignoredStateCount: 0,
    error,
  };
}

function cacheFeed(feed: FlightFeed, ttlSeconds: number): FlightFeed {
  cachedFeed = {
    expiresAt: Date.now() + ttlSeconds * 1000,
    feed,
  };
  return feed;
}

async function fetchPublicAdsbProvider(
  name: string,
  buildUrl: (lat: number, lon: number) => string,
  centers: [number, number][]
): Promise<{
  provider: string;
  flights: FlightPosition[];
  rawStateCount: number;
  ignoredStateCount: number;
} | null> {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const unique = new Map<string, FlightPosition>();
  let rawStateCount = 0;
  let ignoredStateCount = 0;
  let anySuccess = false;
  const failures: string[] = [];

  const results = await Promise.allSettled(
    centers.map(async ([lat, lon]) => {
      const res = await fetch(buildUrl(lat, lon), {
        headers: {
          Accept: "application/json",
          "User-Agent": "GEoCARE/1.0 (Geological Hazard Monitoring)",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(5500),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as { ac?: Record<string, unknown>[] };
    })
  );

  for (const r of results) {
    if (r.status !== "fulfilled") {
      failures.push(
        r.reason instanceof Error ? r.reason.message : String(r.reason)
      );
      continue;
    }
    if (!Array.isArray(r.value.ac)) continue;
    anySuccess = true;
    for (const ac of r.value.ac) {
      rawStateCount += 1;
      const hex =
        typeof ac.hex === "string" ? ac.hex.trim().toLowerCase() : null;
      const lat = typeof ac.lat === "number" ? ac.lat : null;
      const lon = typeof ac.lon === "number" ? ac.lon : null;
      const seenPos =
        typeof ac.seen_pos === "number" && Number.isFinite(ac.seen_pos)
          ? ac.seen_pos
          : null;

      if (
        !hex ||
        !/^[a-f0-9]{6}$/.test(hex) ||
        lat === null ||
        lon === null ||
        seenPos === null ||
        !isWithinIndonesiaPolygon({ latitude: lat, longitude: lon })
      ) {
        ignoredStateCount += 1;
        continue;
      }

      const positionTime = Math.floor(nowSeconds - Math.max(0, seenPos));
      if (
        nowSeconds - positionTime >
        FLIGHT_FRESHNESS_CONFIG.retainMaxAgeSeconds
      ) {
        ignoredStateCount += 1;
        continue;
      }

      const altBaroFt = typeof ac.alt_baro === "number" ? ac.alt_baro : null;
      const altGeomFt = typeof ac.alt_geom === "number" ? ac.alt_geom : null;
      const gsKnots = typeof ac.gs === "number" ? ac.gs : null;
      const track =
        typeof ac.track === "number" && ac.track >= 0 && ac.track <= 360
          ? Number((ac.track === 360 ? 0 : ac.track).toFixed(1))
          : null;
      const baroRateFpm =
        typeof ac.baro_rate === "number" ? ac.baro_rate : null;
      const callsign =
        typeof ac.flight === "string" && ac.flight.trim().length > 0
          ? ac.flight.trim()
          : null;
      const onGround =
        ac.alt_baro === "ground" ? true : altBaroFt !== null ? false : null;

      const cls = classifyFlightFreshness(positionTime, nowSeconds);
      const flight: FlightPosition = {
        icao24: hex,
        callsign,
        originCountry: null,
        latitude: lat,
        longitude: lon,
        positionTime,
        lastContactTime: positionTime,
        barometricAltitudeMeters:
          altBaroFt !== null ? Math.round(altBaroFt * 0.3048) : null,
        geometricAltitudeMeters:
          altGeomFt !== null ? Math.round(altGeomFt * 0.3048) : null,
        groundSpeedMetersPerSecond:
          gsKnots !== null ? Number((gsKnots * 0.514444).toFixed(2)) : null,
        trackDegrees: track,
        verticalRateMetersPerSecond:
          baroRateFpm !== null
            ? Number((baroRateFpm * 0.00508).toFixed(2))
            : null,
        onGround,
        positionSource: 0,
        ...cls,
      };

      const prev = unique.get(hex);
      if (!prev || flight.positionTime > prev.positionTime) {
        unique.set(hex, flight);
      }
    }
  }

  if (!anySuccess) {
    logAdsbEvent({
      level: "warn",
      event: "fallback_provider_failed",
      provider: name,
      failures: failures.slice(0, 4),
    });
    return null;
  }

  return {
    provider: name,
    flights: [...unique.values()].sort((a, b) =>
      (a.callsign ?? a.icao24).localeCompare(b.callsign ?? b.icao24)
    ),
    rawStateCount,
    ignoredStateCount,
  };
}

async function fetchPublicAdsbFallback() {
  // 4 overlapping 250 NM centers spanning the Indonesian archipelago
  const centers: [number, number][] = [
    [-0.5, 101.0], // Sumatra
    [-7.3, 110.5], // Java & Bali
    [-0.5, 117.5], // Kalimantan & Sulawesi
    [-3.5, 129.0], // Maluku & western Papua
  ];

  // Try adsb.lol first (fast, open, cloud-friendly), then airplanes.live, then adsb.fi
  const providers: [string, (lat: number, lon: number) => string][] = [
    ["adsb.lol", (lat, lon) => `https://api.adsb.lol/v2/point/${lat}/${lon}/250`],
    [
      "airplanes.live",
      (lat, lon) => `https://api.airplanes.live/v2/point/${lat}/${lon}/250`,
    ],
    [
      "adsb.fi",
      (lat, lon) =>
        `https://opendata.adsb.fi/api/v2/lat/${lat}/lon/${lon}/dist/250`,
    ],
  ];

  for (const [name, buildUrl] of providers) {
    const res = await fetchPublicAdsbProvider(name, buildUrl, centers);
    if (res && res.flights.length > 0) return res;
  }
  return null;
}

async function requestStates(accessToken: string | null): Promise<Response> {
  const bounds = INDONESIA_MAP_BOUNDS;
  const params = new URLSearchParams({
    lamin: String(bounds.south),
    lomin: String(bounds.west),
    lamax: String(bounds.north),
    lomax: String(bounds.east),
  });

  return fetch(`${OPEN_SKY_API_URL}?${params.toString()}`, {
    headers: {
      Accept: "application/json",
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    cache: "no-store",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
}

async function fetchFlightFeed(): Promise<FlightFeed> {
  const attemptStartMs = Date.now();
  const attemptIso = new Date(attemptStartMs).toISOString();
  const credentials = getCredentials();
  const hasClientId = credentials.clientId.length > 0;
  const hasClientSecret = credentials.clientSecret.length > 0;

  if (hasClientId !== hasClientSecret) {
    const refreshAfterSeconds = getRefreshSeconds(false);
    logAdsbEvent({
      level: "warn",
      event: "unconfigured",
      message: "Incomplete OpenSky OAuth2 credentials",
    });
    return cacheFeed(
      buildFallbackFeed(
        "UNCONFIGURED",
        "OAUTH2",
        refreshAfterSeconds,
        null,
        null,
        "Konfigurasi akses layanan ADS-B belum lengkap di server.",
        attemptIso
      ),
      refreshAfterSeconds
    );
  }

  const authenticated = hasClientId && hasClientSecret;
  const authMode = authenticated ? "OAUTH2" : "ANONYMOUS";
  const refreshAfterSeconds = getRefreshSeconds(authenticated);

  try {
    const accessToken = authenticated
      ? await getAccessToken(credentials)
      : null;
    let response = await requestStates(accessToken);

    if (response.status === 401 && authenticated) {
      const refreshedToken = await getAccessToken(credentials, true);
      response = await requestStates(refreshedToken);
    }

    const durationMs = Date.now() - attemptStartMs;
    const remainingHeader = response.headers.get("X-Rate-Limit-Remaining");
    const remainingCredits =
      remainingHeader !== null && Number.isFinite(Number(remainingHeader))
        ? Number(remainingHeader)
        : null;

    if (response.status === 429) {
      consecutiveFailures += 1;
      const retryAfterSeconds = parseRetryAfterHeader(
        response.headers,
        Math.max(refreshAfterSeconds, computeBackoffSeconds(consecutiveFailures))
      );
      logAdsbEvent({
        level: "warn",
        event: "rate_limited",
        httpStatus: 429,
        durationMs,
        retryAfterSeconds,
        remainingCredits,
        authMode,
      });
      const feed = buildFallbackFeed(
        "RATE_LIMITED",
        authMode,
        retryAfterSeconds,
        retryAfterSeconds,
        remainingCredits,
        "Layanan data penerbangan sedang membatasi permintaan sementara.",
        attemptIso
      );
      return cacheFeed(feed, retryAfterSeconds);
    }

    if (!response.ok) {
      consecutiveFailures += 1;
      const backoffSeconds = computeBackoffSeconds(consecutiveFailures);
      const userMessage =
        response.status === 401 || response.status === 403
          ? "Akses layanan data penerbangan ditolak sementara."
          : "Layanan data penerbangan sedang mengalami gangguan.";
      logAdsbEvent({
        level: "warn",
        event: "http_error",
        httpStatus: response.status,
        durationMs,
        backoffSeconds,
        remainingCredits,
        authMode,
      });
      const feed = buildFallbackFeed(
        "UNAVAILABLE",
        authMode,
        backoffSeconds,
        backoffSeconds,
        remainingCredits,
        userMessage,
        attemptIso
      );
      return cacheFeed(feed, backoffSeconds);
    }

    const rawPayload: unknown = await response.json();
    const nowSeconds = Math.floor(Date.now() / 1000);
    const normalized = normalizeOpenSkyStates(rawPayload, nowSeconds);
    const successIso = new Date().toISOString();
    consecutiveFailures = 0;

    // Persist last successful snapshot separately from error state
    lastGoodSnapshot = {
      flights: normalized.flights,
      snapshotTime: normalized.snapshotTime,
      lastSuccessfulFetchAt: successIso,
      rawStateCount: normalized.rawStateCount,
      ignoredStateCount: normalized.ignoredStateCount,
    };

    const { counts } = normalized;
    let connectionStatus: AdsbConnectionStatus = "CONNECTED";
    if (normalized.flights.length === 0) {
      connectionStatus = "EMPTY";
    } else if (counts.currentFlightCount === 0 && counts.delayedFlightCount > 0) {
      connectionStatus = "DEGRADED";
    } else if (
      counts.currentFlightCount === 0 &&
      counts.delayedFlightCount === 0 &&
      counts.staleFlightCount > 0
    ) {
      connectionStatus = "STALE";
    }

    logAdsbEvent({
      level: "info",
      event: "fetch_ok",
      httpStatus: response.status,
      durationMs,
      authMode,
      remainingCredits,
      rawStateCount: normalized.rawStateCount,
      indonesiaFlightCount: normalized.flights.length,
      ignoredStateCount: normalized.ignoredStateCount,
      counts,
      connectionStatus,
    });

    const feed: FlightFeed = {
      status: "AVAILABLE",
      connectionStatus,
      flights: normalized.flights,
      counts,
      snapshotTime: normalized.snapshotTime,
      lastSuccessfulFetchAt: successIso,
      lastAttemptAt: attemptIso,
      fetchedAt: successIso,
      refreshAfterSeconds,
      retryAfterSeconds: null,
      authMode,
      cacheHit: false,
      isFallbackSnapshot: false,
      remainingCredits,
      rawStateCount: normalized.rawStateCount,
      ignoredStateCount: normalized.ignoredStateCount,
      error: null,
    };
    return cacheFeed(feed, refreshAfterSeconds);
  } catch (error) {
    consecutiveFailures += 1;
    const durationMs = Date.now() - attemptStartMs;
    const backoffSeconds = computeBackoffSeconds(consecutiveFailures);
    const isTimeout =
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError");
    const errorCause =
      error instanceof Error && "cause" in error && error.cause
        ? String((error.cause as { code?: string; message?: string }).code ?? error.cause)
        : undefined;
    logAdsbEvent({
      level: "error",
      event: isTimeout ? "timeout" : "network_error",
      durationMs,
      backoffSeconds,
      authMode,
      errorName: error instanceof Error ? error.name : "UnknownError",
      errorCause,
    });

    // Automatic fallback to open ADS-B feeds when OpenSky is blocked/unreachable on Vercel
    const fallbackData = await fetchPublicAdsbFallback().catch(() => null);
    if (fallbackData && fallbackData.flights.length > 0) {
      const nowSeconds = Math.floor(Date.now() / 1000);
      const counts = computeFlightCounts(fallbackData.flights, nowSeconds);
      const successIso = new Date().toISOString();
      consecutiveFailures = 0;

      lastGoodSnapshot = {
        flights: fallbackData.flights,
        snapshotTime: nowSeconds,
        lastSuccessfulFetchAt: successIso,
        rawStateCount: fallbackData.rawStateCount,
        ignoredStateCount: fallbackData.ignoredStateCount,
      };

      logAdsbEvent({
        level: "info",
        event: "fallback_adsb_ok",
        provider: fallbackData.provider,
        indonesiaFlightCount: fallbackData.flights.length,
        rawStateCount: fallbackData.rawStateCount,
        counts,
      });

      const fbFeed: FlightFeed = {
        status: "AVAILABLE",
        connectionStatus:
          counts.currentFlightCount > 0
            ? "CONNECTED"
            : counts.delayedFlightCount > 0
              ? "DEGRADED"
              : "STALE",
        flights: fallbackData.flights,
        counts,
        snapshotTime: nowSeconds,
        lastSuccessfulFetchAt: successIso,
        lastAttemptAt: attemptIso,
        fetchedAt: successIso,
        refreshAfterSeconds: 45,
        retryAfterSeconds: null,
        authMode,
        cacheHit: false,
        isFallbackSnapshot: true,
        remainingCredits: null,
        rawStateCount: fallbackData.rawStateCount,
        ignoredStateCount: fallbackData.ignoredStateCount,
        error: null,
      };
      return cacheFeed(fbFeed, 45);
    }

    const feed = buildFallbackFeed(
      "UNAVAILABLE",
      authMode,
      backoffSeconds,
      backoffSeconds,
      null,
      isTimeout
        ? "Waktu tunggu koneksi ke layanan ADS-B habis."
        : "Tidak dapat terhubung ke layanan data penerbangan saat ini.",
      attemptIso
    );
    return cacheFeed(feed, backoffSeconds);
  }
}

export async function getOpenSkyFlightFeed(): Promise<FlightFeed> {
  if (cachedFeed && cachedFeed.expiresAt > Date.now()) {
    const nowSeconds = Math.floor(Date.now() / 1000);
    const refreshedFlights = cachedFeed.feed.flights.map((f) => {
      const cls = classifyFlightFreshness(f.positionTime, nowSeconds);
      return { ...f, ...cls };
    });
    const counts = computeFlightCounts(refreshedFlights, nowSeconds);
    let connectionStatus = cachedFeed.feed.connectionStatus;
    if (cachedFeed.feed.status === "AVAILABLE") {
      if (refreshedFlights.length === 0) {
        connectionStatus = "EMPTY";
      } else if (counts.currentFlightCount > 0) {
        connectionStatus = "CONNECTED";
      } else if (counts.delayedFlightCount > 0) {
        connectionStatus = "DEGRADED";
      } else {
        connectionStatus = "STALE";
      }
    }
    return {
      ...cachedFeed.feed,
      flights: refreshedFlights,
      counts,
      connectionStatus,
      cacheHit: true,
    };
  }

  if (!flightRequest) {
    flightRequest = fetchFlightFeed().finally(() => {
      flightRequest = null;
    });
  }

  return flightRequest;
}
