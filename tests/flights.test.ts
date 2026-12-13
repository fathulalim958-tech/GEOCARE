import assert from "node:assert/strict";
import test from "node:test";
import { isWithinIndonesiaPolygon } from "../src/lib/indonesia-boundary";
import {
  classifyFlightFreshness,
  computeFlightCounts,
  normalizeOpenSkyStates,
} from "../src/services/flights/normalization";
import {
  appendFlightSamples,
  buildFlightRouteCollection,
} from "../src/services/flights/trackHistory";
import type { FlightPosition } from "../src/types/flights";

function openSkyRow(
  icao24: string,
  longitude: number | null,
  latitude: number | null,
  positionTime: number | null,
  lastContactTime: number | null,
  callsign = "GIA123",
  onGround: boolean | null = false
): unknown[] {
  return [
    icao24,
    callsign,
    "Indonesia",
    positionTime,
    lastContactTime,
    longitude,
    latitude,
    9000,
    onGround,
    210,
    270,
    0.5,
    null,
    9200,
    null,
    false,
    0,
  ];
}

function flightPosition(positionTime: number, latitude: number): FlightPosition {
  return {
    icao24: "a1b2c3",
    callsign: "GIA123",
    originCountry: "Indonesia",
    latitude,
    longitude: 106.8,
    positionTime,
    lastContactTime: positionTime,
    barometricAltitudeMeters: 9000,
    geometricAltitudeMeters: 9200,
    groundSpeedMetersPerSecond: 210,
    trackDegrees: 270,
    verticalRateMetersPerSecond: 0.5,
    onGround: false,
    positionSource: 0,
    freshness: "FRESH",
    positionAgeSeconds: 0,
    isStale: false,
  };
}

test("Indonesia polygon includes separated Indonesian islands and excludes nearby countries", () => {
  assert.equal(
    isWithinIndonesiaPolygon({ latitude: -6.2, longitude: 106.8 }),
    true
  );
  assert.equal(
    isWithinIndonesiaPolygon({ latitude: -2.5, longitude: 140.7 }),
    true
  );
  assert.equal(
    isWithinIndonesiaPolygon({ latitude: 1.35, longitude: 103.82 }),
    false
  );
  assert.equal(
    isWithinIndonesiaPolygon({ latitude: 91, longitude: 106.8 }),
    false
  );
});

test("freshness classification uses time_position thresholds (Fresh <=30s, Delayed 31-60s, Stale >60s)", () => {
  const now = 1_800_000_000;
  assert.equal(classifyFlightFreshness(now - 20, now).freshness, "FRESH");
  assert.equal(classifyFlightFreshness(now - 20, now).isStale, false);

  assert.equal(classifyFlightFreshness(now - 45, now).freshness, "DELAYED");
  assert.equal(classifyFlightFreshness(now - 45, now).isStale, false);

  assert.equal(classifyFlightFreshness(now - 75, now).freshness, "STALE");
  assert.equal(classifyFlightFreshness(now - 75, now).isStale, true);
});

test("OpenSky normalization rejects invalid/null time_position and computes separate counts without duplicates", () => {
  const now = 1_800_000_000;
  const { flights, rawStateCount, ignoredStateCount, counts } =
    normalizeOpenSkyStates(
      {
        time: now,
        states: [
          // Duplicate ICAO24: newer positionTime wins even if lastContactTime is older
          openSkyRow("a1b2c3", 106.8, -6.2, now - 25, now - 1, "OLD"),
          openSkyRow("a1b2c3", 106.9, -6.25, now - 10, now - 5, "GIA123", false),
          // Fresh on-ground aircraft inside Indonesia
          openSkyRow("a1b2c7", 106.66, -6.12, now - 20, now - 15, "LNI456", true),
          // Delayed (45s)
          openSkyRow("a1b2c8", 112.78, -7.38, now - 45, now - 1, "BTK789", false),
          // Stale (100s) retained for STALE status visibility (not counted as fresh)
          openSkyRow("a1b2c6", 106.8, -6.2, now - 100, now - 1, "STALE1", false),
          // Rejected: outside Indonesia (Singapore)
          openSkyRow("a1b2c4", 103.82, 1.35, now - 2, now - 1),
          // Rejected: missing longitude
          openSkyRow("a1b2c5", null, -6.2, now - 2, now - 1),
          // Rejected: null time_position (must NOT fall back to last_contact)
          openSkyRow("a1b2c9", 106.8, -6.2, null, now - 1),
          // Rejected: invalid ICAO24 hex
          openSkyRow("nothex", 106.8, -6.2, now - 2, now - 1),
        ],
      },
      now
    );

  assert.equal(rawStateCount, 9);
  assert.equal(ignoredStateCount, 4);
  assert.equal(flights.length, 4);

  const gia = flights.find((f) => f.icao24 === "a1b2c3");
  assert.equal(gia?.callsign, "GIA123");
  assert.equal(gia?.longitude, 106.9);
  assert.equal(gia?.freshness, "FRESH");

  assert.deepEqual(counts, {
    currentFlightCount: 2,
    delayedFlightCount: 1,
    staleFlightCount: 1,
    airborneCount: 1,
    onGroundCount: 1,
  });

  // Ensure computeFlightCounts agrees directly
  assert.deepEqual(computeFlightCounts(flights, now), counts);
});

test("OpenSky normalization handles empty states cleanly (EMPTY vs UNAVAILABLE)", () => {
  const now = 1_800_000_000;
  const res = normalizeOpenSkyStates({ time: now, states: [] }, now);
  assert.equal(res.flights.length, 0);
  assert.equal(res.rawStateCount, 0);
  assert.equal(res.counts.currentFlightCount, 0);
});

test("flight routes are built from observed points and split across long data gaps", () => {
  const history = appendFlightSamples(
    {},
    [
      flightPosition(100, -6.2),
      flightPosition(130, -6.3),
      flightPosition(400, -6.4),
      flightPosition(430, -6.5),
    ],
    500
  );
  const routeCollection = buildFlightRouteCollection(history, 500);

  assert.equal(routeCollection.features.length, 2);
  assert.deepEqual(
    routeCollection.features.map((feature) => feature.geometry.coordinates.length),
    [2, 2]
  );
});
