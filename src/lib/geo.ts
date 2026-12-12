import type { Coordinates, GeologicalHazard } from "@/types/geology";

const EARTH_RADIUS_KM = 6371;

export const INDONESIA_MAP_BOUNDS = {
  west: 94.5,
  south: -11.5,
  east: 141.5,
  north: 6.5,
} as const;

export function isWithinIndonesiaMapBounds(coords: Coordinates): boolean {
  return (
    coords.latitude >= INDONESIA_MAP_BOUNDS.south &&
    coords.latitude <= INDONESIA_MAP_BOUNDS.north &&
    coords.longitude >= INDONESIA_MAP_BOUNDS.west &&
    coords.longitude <= INDONESIA_MAP_BOUNDS.east
  );
}

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function calculateHaversineKm(a: Coordinates, b: Coordinates): number {
  const dLat = toRadians(b.latitude - a.latitude);
  const dLon = toRadians(b.longitude - a.longitude);
  const lat1 = toRadians(a.latitude);
  const lat2 = toRadians(b.latitude);

  const sinHalfLat = Math.sin(dLat / 2);
  const sinHalfLon = Math.sin(dLon / 2);

  const h =
    sinHalfLat * sinHalfLat +
    Math.cos(lat1) * Math.cos(lat2) * sinHalfLon * sinHalfLon;

  const centralAngle = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return Number((EARTH_RADIUS_KM * centralAngle).toFixed(2));
}

export function getHazardRadiusKm(hazard: GeologicalHazard): number {
  if (hazard.kind === "volcano") {
    return hazard.exclusionRadiusKm;
  }
  return hazard.impactRadiusKm;
}

export function getHazardTitle(hazard: GeologicalHazard): string {
  if (hazard.kind === "volcano") {
    return hazard.name;
  }
  return hazard.title;
}

export function getHazardStatusBadgeText(hazard: GeologicalHazard): string {
  switch (hazard.kind) {
    case "volcano":
      return hazard.statusLabel;
    case "earthquake":
      return `M ${hazard.magnitude.toFixed(1)} | ${hazard.depthKm} km`;
    case "tsunami":
      return `Tsunami: ${hazard.advisoryLevel}`;
    case "landslide":
      return `Gerakan Tanah: ${hazard.susceptibilityLevel}`;
  }
}

export type ProximitySafetyBand = "DALAM_RADIUS_BAHAYA" | "ZONA_WASPADA" | "AMAN_DARI_RADIUS";

export interface NearestHazardAssessment {
  hazard: GeologicalHazard;
  distanceKm: number;
  hazardRadiusKm: number;
  safetyBand: ProximitySafetyBand;
  summaryText: string;
}

export function assessNearestHazard(
  userLocation: Coordinates,
  hazards: GeologicalHazard[]
): NearestHazardAssessment | null {
  const assessableHazards = hazards.filter(
    (hazard) =>
      hazard.kind !== "volcano" || hazard.isReportAvailable !== false
  );
  if (assessableHazards.length === 0) {
    return null;
  }

  let nearest: GeologicalHazard = assessableHazards[0];
  let minDistance = calculateHaversineKm(userLocation, nearest.coordinates);

  for (let i = 1; i < assessableHazards.length; i += 1) {
    const candidate = assessableHazards[i];
    const dist = calculateHaversineKm(userLocation, candidate.coordinates);
    if (dist < minDistance) {
      minDistance = dist;
      nearest = candidate;
    }
  }

  const radiusKm = getHazardRadiusKm(nearest);
  const bufferRadiusKm = Number((radiusKm * 2).toFixed(1));
  const title = getHazardTitle(nearest);

  if (minDistance <= radiusKm) {
    return {
      hazard: nearest,
      distanceKm: minDistance,
      hazardRadiusKm: radiusKm,
      safetyBand: "DALAM_RADIUS_BAHAYA",
      summaryText: `Titik berada ${minDistance} km dari ${title}, masuk di dalam radius bahaya ${radiusKm} km. Ikuti rekomendasi resmi PVMBG dan jauhi zona merah.`,
    };
  }

  if (minDistance <= bufferRadiusKm) {
    return {
      hazard: nearest,
      distanceKm: minDistance,
      hazardRadiusKm: radiusKm,
      safetyBand: "ZONA_WASPADA",
      summaryText: `Titik berjarak ${minDistance} km dari ${title} (di luar radius inti ${radiusKm} km, namun di dalam zona penyangga ${bufferRadiusKm} km). Pantau arah angin dan jalur evakuasi desa.`,
    };
  }

  return {
    hazard: nearest,
    distanceKm: minDistance,
    hazardRadiusKm: radiusKm,
    safetyBand: "AMAN_DARI_RADIUS",
    summaryText: `Titik berjarak ${minDistance} km dari ${title}, berada di luar radius bahaya resmi (${radiusKm} km).`,
  };
}

export function createGeoJsonCircle(
  center: Coordinates,
  radiusKm: number,
  steps = 64
): GeoJSON.Feature<GeoJSON.Polygon> {
  const coords: [number, number][] = [];
  const latRad = toRadians(center.latitude);
  const distanceX = radiusKm / (111.32 * Math.cos(latRad));
  const distanceY = radiusKm / 110.574;

  for (let i = 0; i <= steps; i += 1) {
    const theta = (i / steps) * (2 * Math.PI);
    const x = distanceX * Math.cos(theta);
    const y = distanceY * Math.sin(theta);
    coords.push([center.longitude + x, center.latitude + y]);
  }

  return {
    type: "Feature",
    properties: {
      radiusKm,
    },
    geometry: {
      type: "Polygon",
      coordinates: [coords],
    },
  };
}
