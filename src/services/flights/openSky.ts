import { INDONESIA_MAP_BOUNDS } from "@/lib/geo";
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
const REQUEST_TIMEOUT_MS = 20_000;
const TOKEN_TIMEOUT_MS = 20_000;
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
    logAdsbEvent({
      level: "error",
      event: isTimeout ? "timeout" : "network_error",
      durationMs,
      backoffSeconds,
      authMode,
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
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
