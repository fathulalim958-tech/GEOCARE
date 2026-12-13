import type { FlightPosition } from "../../types/flights";

const ROUTE_RETENTION_SECONDS = 6 * 60 * 60;
const MAX_TRACK_POINTS = 180;
const MAX_ROUTE_GAP_SECONDS = 180;

export interface FlightTrackPoint {
  latitude: number;
  longitude: number;
  positionTime: number;
  callsign: string | null;
}

export type FlightTrackHistory = Record<string, FlightTrackPoint[]>;

export interface FlightRouteProperties {
  icao24: string;
  callsign: string | null;
  startedAt: number;
  endedAt: number;
}

export function appendFlightSamples(
  history: FlightTrackHistory,
  flights: FlightPosition[],
  nowSeconds = Math.floor(Date.now() / 1000)
): FlightTrackHistory {
  const cutoff = nowSeconds - ROUTE_RETENTION_SECONDS;
  const nextHistory: FlightTrackHistory = {};

  for (const [icao24, points] of Object.entries(history)) {
    const retained = points.filter((point) => point.positionTime >= cutoff);
    if (retained.length > 0) {
      nextHistory[icao24] = retained.slice(-MAX_TRACK_POINTS);
    }
  }

  for (const flight of flights) {
    if (flight.isStale || flight.positionTime < cutoff) continue;

    const points = nextHistory[flight.icao24] ?? [];
    const previous = points[points.length - 1];
    if (previous && flight.positionTime <= previous.positionTime) continue;

    points.push({
      latitude: flight.latitude,
      longitude: flight.longitude,
      positionTime: flight.positionTime,
      callsign: flight.callsign,
    });
    nextHistory[flight.icao24] = points.slice(-MAX_TRACK_POINTS);
  }

  return nextHistory;
}

export function buildFlightRouteCollection(
  history: FlightTrackHistory,
  nowSeconds = Math.floor(Date.now() / 1000)
): GeoJSON.FeatureCollection<GeoJSON.LineString, FlightRouteProperties> {
  const cutoff = nowSeconds - ROUTE_RETENTION_SECONDS;
  const features: GeoJSON.Feature<
    GeoJSON.LineString,
    FlightRouteProperties
  >[] = [];

  for (const [icao24, storedPoints] of Object.entries(history)) {
    const points = storedPoints.filter((point) => point.positionTime >= cutoff);
    let segment: FlightTrackPoint[] = [];
    let segmentIndex = 0;

    const appendSegment = () => {
      if (segment.length >= 2) {
        const first = segment[0];
        const last = segment[segment.length - 1];
        if (first && last) {
          features.push({
            type: "Feature",
            id: `${icao24}-${segmentIndex}`,
            properties: {
              icao24,
              callsign: last.callsign ?? first.callsign,
              startedAt: first.positionTime,
              endedAt: last.positionTime,
            },
            geometry: {
              type: "LineString",
              coordinates: segment.map((point) => [
                point.longitude,
                point.latitude,
              ]),
            },
          });
          segmentIndex += 1;
        }
      }
      segment = [];
    };

    for (const point of points) {
      const previous = segment[segment.length - 1];
      if (
        previous &&
        point.positionTime - previous.positionTime > MAX_ROUTE_GAP_SECONDS
      ) {
        appendSegment();
      }
      segment.push(point);
    }
    appendSegment();
  }

  return { type: "FeatureCollection", features };
}
