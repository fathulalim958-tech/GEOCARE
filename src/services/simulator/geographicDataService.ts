import { calculateHaversineKm } from "@/lib/geo";
import { magmaService } from "@/services/magma/client";
import type {
  AutoGeographicData,
  DataAvailabilityStatus,
  DemGridCell,
} from "@/services/simulator/types";

async function fetchWithTimeout(url: string, timeoutMs = 6500): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal, cache: "no-store" });
  } finally {
    clearTimeout(id);
  }
}

/**
 * Fetches actual terrain elevation (in meters) from Open-Meteo Elevation API
 * (Copernicus DEM 90m / SRTM). Returns null values if unreachable.
 */
export async function fetchOpenMeteoElevations(
  coords: { latitude: number; longitude: number }[]
): Promise<{ elevations: number[] | null; status: DataAvailabilityStatus }> {
  if (coords.length === 0) {
    return { elevations: [], status: "AVAILABLE" };
  }
  try {
    const lats = coords.map((c) => c.latitude.toFixed(5)).join(",");
    const lngs = coords.map((c) => c.longitude.toFixed(5)).join(",");
    const url = `https://api.open-meteo.com/v1/elevation?latitude=${lats}&longitude=${lngs}`;
    const res = await fetchWithTimeout(url, 6500);
    if (!res.ok) return { elevations: null, status: "UNAVAILABLE" };
    const json = (await res.json()) as { elevation?: number[] };
    if (!Array.isArray(json.elevation) || json.elevation.length !== coords.length) {
      return { elevations: null, status: "UNAVAILABLE" };
    }
    return {
      elevations: json.elevation.map((v) =>
        typeof v === "number" && Number.isFinite(v) ? Number(v.toFixed(1)) : 0
      ),
      status: "AVAILABLE",
    };
  } catch {
    return { elevations: null, status: "UNAVAILABLE" };
  }
}

/**
 * Fetches recent 24-hour accumulated rainfall (mm) from Open-Meteo Forecast API.
 */
export async function fetchOpenMeteoRainfall24h(
  lat: number,
  lng: number
): Promise<{ rainfallMm: number | null; status: DataAvailabilityStatus }> {
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}&daily=precipitation_sum&past_days=1&forecast_days=1&timezone=Asia%2FJakarta`;
    const res = await fetchWithTimeout(url, 6500);
    if (!res.ok) return { rainfallMm: null, status: "UNAVAILABLE" };
    const json = (await res.json()) as {
      daily?: { precipitation_sum?: (number | null)[] };
    };
    const sums = json.daily?.precipitation_sum;
    if (!Array.isArray(sums) || sums.length === 0) {
      return { rainfallMm: null, status: "UNAVAILABLE" };
    }
    const latest = sums[sums.length - 1] ?? sums[0];
    if (typeof latest !== "number" || !Number.isFinite(latest)) {
      return { rainfallMm: null, status: "UNAVAILABLE" };
    }
    return { rainfallMm: Number(Math.max(0, latest).toFixed(1)), status: "AVAILABLE" };
  } catch {
    return { rainfallMm: null, status: "UNAVAILABLE" };
  }
}

/**
 * Builds a real 5x5 DEM grid (~500m cell spacing = 2.5km x 2.5km window)
 * using Open-Meteo Elevation API and calculates actual terrain slope in degrees
 * via finite-difference gradients.
 */
export async function fetchDemSlopeGrid(
  centerLat: number,
  centerLng: number,
  gridSize = 5,
  stepKm = 0.5
): Promise<{ cells: DemGridCell[]; status: DataAvailabilityStatus }> {
  const half = Math.floor(gridSize / 2);
  const cosLat = Math.max(Math.cos((centerLat * Math.PI) / 180), 0.15);
  const dLatDeg = stepKm / 111.32;
  const dLngDeg = stepKm / (111.32 * cosLat);

  const sampleCoords: { row: number; col: number; latitude: number; longitude: number }[] =
    [];
  for (let r = 0; r < gridSize; r++) {
    for (let c = 0; c < gridSize; c++) {
      const lat = centerLat + (half - r) * dLatDeg;
      const lng = centerLng + (c - half) * dLngDeg;
      sampleCoords.push({ row: r, col: c, latitude: lat, longitude: lng });
    }
  }

  const { elevations, status } = await fetchOpenMeteoElevations(sampleCoords);
  if (!elevations || status !== "AVAILABLE") {
    return { cells: [], status: "UNAVAILABLE" };
  }

  const elevMatrix: number[][] = Array.from({ length: gridSize }, () =>
    Array(gridSize).fill(0)
  );
  sampleCoords.forEach((pt, idx) => {
    elevMatrix[pt.row][pt.col] = elevations[idx];
  });

  const stepMeters = stepKm * 1000;
  const cells: DemGridCell[] = [];

  for (let r = 0; r < gridSize; r++) {
    for (let c = 0; c < gridSize; c++) {
      const elev = elevMatrix[r][c];
      const left = elevMatrix[r][Math.max(0, c - 1)];
      const right = elevMatrix[r][Math.min(gridSize - 1, c + 1)];
      const up = elevMatrix[Math.max(0, r - 1)][c];
      const down = elevMatrix[Math.min(gridSize - 1, r + 1)][c];

      const dxDist = (c === 0 || c === gridSize - 1 ? 1 : 2) * stepMeters;
      const dyDist = (r === 0 || r === gridSize - 1 ? 1 : 2) * stepMeters;

      const dzdx = (right - left) / dxDist;
      const dzdy = (up - down) / dyDist;
      const slopeRad = Math.atan(Math.hypot(dzdx, dzdy));
      const slopeDeg = Number(
        Math.min(89, Math.max(0, (slopeRad * 180) / Math.PI)).toFixed(1)
      );

      const pt = sampleCoords[r * gridSize + c];
      const halfLat = dLatDeg / 2;
      const halfLng = dLngDeg / 2;

      cells.push({
        row: r,
        col: c,
        centerLat: Number(pt.latitude.toFixed(5)),
        centerLng: Number(pt.longitude.toFixed(5)),
        elevationM: elev,
        slopeDeg,
        bounds: [
          Number((pt.longitude - halfLng).toFixed(5)),
          Number((pt.latitude - halfLat).toFixed(5)),
          Number((pt.longitude + halfLng).toFixed(5)),
          Number((pt.latitude + halfLat).toFixed(5)),
        ],
      });
    }
  }

  return { cells, status: "AVAILABLE" };
}

/**
 * Fetches combined automatic geographic, meteorological, and PVMBG geology
 * context for any coordinate in Indonesia.
 */
export async function getAutomaticGeographicData(
  latitude: number,
  longitude: number
): Promise<AutoGeographicData> {
  const [elevRes, rainRes, krbRes, geologyRes] = await Promise.all([
    fetchOpenMeteoElevations([{ latitude, longitude }]),
    fetchOpenMeteoRainfall24h(latitude, longitude),
    magmaService.getLocationAwareness(latitude, longitude).catch(() => null),
    magmaService.getCombinedGeology().catch(() => null),
  ]);

  const elevationM =
    elevRes.status === "AVAILABLE" && elevRes.elevations
      ? elevRes.elevations[0]
      : null;

  const krbAvailable =
    krbRes !== null && krbRes.upstreamStatus !== "UNAVAILABLE_FALLBACK";

  const nearbyEarthquakeCount = geologyRes
    ? geologyRes.earthquakes.filter(
        (eq) =>
          calculateHaversineKm({ latitude, longitude }, eq.coordinates) <= 250
      ).length
    : 0;

  const nearbyLandslideCount = geologyRes
    ? geologyRes.landslides.filter(
        (ls) =>
          calculateHaversineKm({ latitude, longitude }, ls.coordinates) <= 100
      ).length
    : 0;

  const regionParts = [krbRes?.kabKota, krbRes?.provinsi].filter(Boolean);
  const locationName =
    regionParts.length > 0
      ? regionParts.join(", ")
      : `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;

  const sources: string[] = [];
  if (elevRes.status === "AVAILABLE") {
    sources.push("Open-Meteo Elevation API (Copernicus DEM 90m)");
  }
  if (rainRes.status === "AVAILABLE") {
    sources.push("Open-Meteo Forecast API (Curah Hujan 24 Jam)");
  }
  if (krbAvailable) {
    sources.push("MAGMA Indonesia / PVMBG Location Awareness");
  }
  if (geologyRes) {
    sources.push("MAGMA Indonesia Live Feed (PVMBG)");
  }

  return {
    coordinates: { latitude, longitude },
    locationName,
    elevationM,
    elevationStatus: elevRes.status,
    rainfall24hMm: rainRes.rainfallMm,
    rainfallStatus: rainRes.status,
    // Copernicus/SRTM DEM does not include ocean bathymetry depth below 0m
    bathymetryStatus: "UNAVAILABLE",
    krbAwareness: krbRes,
    krbStatus: krbAvailable ? "AVAILABLE" : "UNAVAILABLE",
    nearbyEarthquakeCount,
    nearbyLandslideCount,
    fetchedAt: new Date().toISOString(),
    sources,
  };
}
