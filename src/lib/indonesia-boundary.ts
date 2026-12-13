import indonesiaBoundary from "../data/indonesia-boundary.json";
import type { Coordinates } from "../types/geology";

const boundaryFeature = indonesiaBoundary as unknown as GeoJSON.Feature<GeoJSON.MultiPolygon>;

const indonesiaPolygons = boundaryFeature.geometry.coordinates.map((rings) => {
  let west = Number.POSITIVE_INFINITY;
  let south = Number.POSITIVE_INFINITY;
  let east = Number.NEGATIVE_INFINITY;
  let north = Number.NEGATIVE_INFINITY;

  for (const [longitude, latitude] of rings[0] ?? []) {
    west = Math.min(west, longitude);
    south = Math.min(south, latitude);
    east = Math.max(east, longitude);
    north = Math.max(north, latitude);
  }

  return { rings, west, south, east, north };
});

function isPointOnSegment(
  longitude: number,
  latitude: number,
  start: GeoJSON.Position,
  end: GeoJSON.Position
): boolean {
  const [startLng, startLat] = start;
  const [endLng, endLat] = end;
  const lengthSquared =
    (endLng - startLng) ** 2 + (endLat - startLat) ** 2;
  if (lengthSquared === 0) {
    return (
      Math.abs(longitude - startLng) <= 1e-10 &&
      Math.abs(latitude - startLat) <= 1e-10
    );
  }

  const cross =
    (longitude - startLng) * (endLat - startLat) -
    (latitude - startLat) * (endLng - startLng);
  if (Math.abs(cross) > 1e-10) return false;

  const dot =
    (longitude - startLng) * (endLng - startLng) +
    (latitude - startLat) * (endLat - startLat);
  if (dot < 0) return false;

  return dot <= lengthSquared;
}

function isInsideRing(
  longitude: number,
  latitude: number,
  ring: GeoJSON.Position[]
): boolean {
  let inside = false;

  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const current = ring[i];
    const previous = ring[j];
    if (!current || !previous) continue;

    const [currentLng, currentLat] = current;
    const [previousLng, previousLat] = previous;
    if (
      isPointOnSegment(longitude, latitude, current, previous)
    ) {
      return true;
    }

    const crossesLatitude =
      (currentLat > latitude) !== (previousLat > latitude);
    if (
      crossesLatitude &&
      longitude <
        ((previousLng - currentLng) * (latitude - currentLat)) /
          (previousLat - currentLat) +
          currentLng
    ) {
      inside = !inside;
    }
  }

  return inside;
}

function isInsidePolygon(
  longitude: number,
  latitude: number,
  polygon: GeoJSON.Position[][]
): boolean {
  const [outerRing, ...holes] = polygon;
  if (!outerRing || !isInsideRing(longitude, latitude, outerRing)) {
    return false;
  }
  return !holes.some((hole) => isInsideRing(longitude, latitude, hole));
}

export function isWithinIndonesiaPolygon(
  coords: Coordinates
): boolean {
  const { latitude, longitude } = coords;
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return false;
  }

  return indonesiaPolygons.some(
    (polygon) =>
      longitude >= polygon.west &&
      longitude <= polygon.east &&
      latitude >= polygon.south &&
      latitude <= polygon.north &&
      isInsidePolygon(longitude, latitude, polygon.rings)
  );
}
