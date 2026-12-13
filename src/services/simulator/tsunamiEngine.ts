import { calculateHaversineKm, createGeoJsonCircle } from "@/lib/geo";
import {
  fetchOpenMeteoElevations,
  getAutomaticGeographicData,
} from "@/services/simulator/geographicDataService";
import type {
  TsunamiCoastalSample,
  TsunamiInput,
  TsunamiSimulationResult,
} from "@/services/simulator/types";

export const TSUNAMI_MODEL_VERSION =
  "GEoCARE-Tsunami-Tier1 v1.0 (Screening Ancaman Pesisir + DEM Elevasi)";

/**
 * Generates radial sample points around the epicenter (15 km, 35 km, 60 km)
 * across 12 bearings (36 points total) and fetches real DEM elevations in 1 call
 * to distinguish offshore water (<= 0 m), low-lying coastal land (0 < h <= 15 m),
 * and higher-ground evacuation reference areas (h >= 25 m).
 */
async function scanCoastalElevationRing(
  lat: number,
  lng: number
): Promise<{ samples: TsunamiCoastalSample[]; ok: boolean }> {
  const ringsKm = [15, 35, 60];
  const bearings = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];
  const cosLat = Math.max(Math.cos((lat * Math.PI) / 180), 0.15);

  const probes: { latitude: number; longitude: number; distKm: number }[] = [];
  for (const rKm of ringsKm) {
    for (const deg of bearings) {
      const rad = (deg * Math.PI) / 180;
      const pLat = lat + (rKm * Math.cos(rad)) / 111.32;
      const pLng = lng + (rKm * Math.sin(rad)) / (111.32 * cosLat);
      probes.push({
        latitude: Number(pLat.toFixed(4)),
        longitude: Number(pLng.toFixed(4)),
        distKm: rKm,
      });
    }
  }

  const { elevations, status } = await fetchOpenMeteoElevations(probes);
  if (!elevations || status !== "AVAILABLE") {
    return { samples: [], ok: false };
  }

  const samples: TsunamiCoastalSample[] = [];
  for (let i = 0; i < probes.length; i++) {
    const elev = elevations[i];
    const p = probes[i];
    if (elev > 0 && elev <= 15) {
      samples.push({
        latitude: p.latitude,
        longitude: p.longitude,
        elevationM: elev,
        distanceKm: calculateHaversineKm(
          { latitude: lat, longitude: lng },
          { latitude: p.latitude, longitude: p.longitude }
        ),
        category: "COASTAL_EXPOSURE",
      });
    } else if (elev >= 25) {
      samples.push({
        latitude: p.latitude,
        longitude: p.longitude,
        elevationM: elev,
        distanceKm: calculateHaversineKm(
          { latitude: lat, longitude: lng },
          { latitude: p.latitude, longitude: p.longitude }
        ),
        category: "HIGHER_GROUND",
      });
    }
  }

  return { samples, ok: true };
}

export async function runTsunamiSimulation(
  input: TsunamiInput
): Promise<TsunamiSimulationResult> {
  const [auto, ring] = await Promise.all([
    getAutomaticGeographicData(input.latitude, input.longitude),
    scanCoastalElevationRing(input.latitude, input.longitude),
  ]);

  const isOffshoreOrCoastal =
    auto.elevationM === null ? true : auto.elevationM <= 15;

  // Tier 1 BMKG/IOC-UNESCO screening criteria (not hydrodynamic wave propagation)
  let score = 0;
  if (input.magnitude >= 7.5) score += 3;
  else if (input.magnitude >= 7.0) score += 2;
  else if (input.magnitude >= 6.5) score += 1;

  if (input.depthKm <= 30) score += 2;
  else if (input.depthKm <= 70) score += 1;

  if (input.deformation === "high") score += 2;
  else if (input.deformation === "moderate") score += 1;

  if (!isOffshoreOrCoastal) {
    score = Math.max(0, score - 3);
  }

  let potentialLevel: TsunamiSimulationResult["potentialLevel"] = "SANGAT_RENDAH";
  let potentialLabel = "Potensi Sangat Rendah (Skenario Tier 1)";
  if (score >= 6) {
    potentialLevel = "TINGGI";
    potentialLabel = "Potensi Ancaman Pesisir Tinggi (Skenario Tier 1)";
  } else if (score >= 4) {
    potentialLevel = "SEDANG";
    potentialLabel = "Potensi Ancaman Pesisir Sedang (Skenario Tier 1)";
  } else if (score >= 2) {
    potentialLevel = "RENDAH";
    potentialLabel = "Potensi Ancaman Pesisir Rendah (Skenario Tier 1)";
  }

  const coastalSamples = ring.samples.filter(
    (s) => s.category === "COASTAL_EXPOSURE"
  );
  const higherGroundSamples = ring.samples.filter(
    (s) => s.category === "HIGHER_GROUND"
  );

  const minCoastalDistanceKm =
    coastalSamples.length > 0
      ? Math.min(...coastalSamples.map((s) => s.distanceKm))
      : null;

  const features: GeoJSON.Feature[] = [];

  // Reference coastal screening radius (explicitly NOT an inundation polygon)
  const screeningRadiusKm =
    potentialLevel === "TINGGI"
      ? 65
      : potentialLevel === "SEDANG"
        ? 45
        : 25;

  const refCircle = createGeoJsonCircle(
    { latitude: input.latitude, longitude: input.longitude },
    screeningRadiusKm
  );
  features.push({
    ...refCircle,
    properties: {
      kind: "tsunami-screening",
      title: `Area Screening Potensi Pesisir (~${screeningRadiusKm} km)`,
      subtitle: "Tier 1 · Bukan poligon genangan inundasi",
      description:
        "Batas referensi pencarian wilayah pesisir elevasi rendah (0–15 mdpl). Pemodelan inundasi numerik (Tier 2) belum tersedia.",
      color: "#0EA5E9",
      opacity: 0.12,
      lineColor: "#38BDF8",
      lineWidth: 2,
    },
  });

  // Low-lying coastal exposure zones identified from real DEM (0 < h <= 15 m)
  for (const cs of coastalSamples) {
    const patch = createGeoJsonCircle(
      { latitude: cs.latitude, longitude: cs.longitude },
      3.2,
      16
    );
    features.push({
      ...patch,
      properties: {
        kind: "tsunami-coastal-exposure",
        title: `Pesisir Elevasi Rendah (${cs.elevationM} mdpl)`,
        subtitle: `Jarak ${cs.distanceKm} km dari sumber`,
        description:
          "Teridentifikasi dari Copernicus DEM memiliki elevasi ≤ 15 mdpl. Perlu kewaspadaan evakuasi jika terjadi peringatan tsunami resmi BMKG.",
        color: "#0284C7",
        opacity: 0.32,
        lineColor: "#38BDF8",
        lineWidth: 1.5,
      },
    });
  }

  // Higher ground elevation references (>= 25 m)
  for (const hg of higherGroundSamples.slice(0, 10)) {
    const patch = createGeoJsonCircle(
      { latitude: hg.latitude, longitude: hg.longitude },
      2.4,
      14
    );
    features.push({
      ...patch,
      properties: {
        kind: "tsunami-higher-ground",
        title: `Area Elevasi Tinggi (${hg.elevationM} mdpl)`,
        subtitle: `Jarak ${hg.distanceKm} km · Referensi dataran tinggi`,
        description:
          "Elevasi ≥ 25 mdpl berdasarkan DEM. Dapat menjadi referensi arah evakuasi menuju tempat lebih tinggi (verifikasi jalur lokal BPBD).",
        color: "#10B981",
        opacity: 0.24,
        lineColor: "#34D399",
        lineWidth: 1.5,
      },
    });
  }

  const scenarioWaveNote =
    typeof input.initialWaveHeightM === "number" && input.initialWaveHeightM > 0
      ? `Input skenario tinggi gelombang awal: ${input.initialWaveHeightM} m (asumsi pengguna, bukan hasil propagasi hidrodinamika).`
      : "Tidak ada tinggi gelombang awal skenario yang dimasukkan.";

  const dominantFactors: string[] = [
    `Gempa pemicu skenario Mw ${input.magnitude.toFixed(1)}, kedalaman ${input.depthKm} km, deformasi dasar laut: ${input.deformation}.`,
    auto.elevationM !== null
      ? `Elevasi titik sumber (DEM): ${auto.elevationM} mdpl (${isOffshoreOrCoastal ? "laut/pesisir" : "daratan pedalaman"}).`
      : "Elevasi titik sumber belum tersedia.",
    `Teridentifikasi ${coastalSamples.length} titik pesisir elevasi rendah (≤ 15 mdpl) dan ${higherGroundSamples.length} titik dataran lebih tinggi (≥ 25 mdpl) dalam radius 60 km.`,
  ];
  if (auto.krbAwareness?.tsunamiKrb) {
    dominantFactors.push(
      `Status KRB Tsunami PVMBG di lokasi: ${auto.krbAwareness.tsunamiKrb.level}.`
    );
  }

  const mitigationRecommendations: string[] = [
    "Terapkan prinsip 20-20-20: jika merasakan gempa kuat > 20 detik di pesisir, segera evakuasi dalam < 20 menit menuju ketinggian ≥ 20 meter.",
    "Jangan menunggu air laut surut atau datangnya gelombang untuk mulai menjauh dari pantai dan muara sungai.",
    "Pantau peringatan dini tsunami resmi BMKG dan ikuti jalur evakuasi serta rambu BPBD setempat.",
  ];

  return {
    hazardType: "tsunami",
    modelVersion: TSUNAMI_MODEL_VERSION,
    simulatedAt: new Date().toISOString(),
    dataStatus: ring.ok ? "PARTIAL" : "UNAVAILABLE",
    tier1Status: ring.ok ? "AVAILABLE" : "PARTIAL",
    tier2InundationStatus: "UNAVAILABLE",
    tier2UnavailableReason:
      "Dataset batimetri laut resolusi tinggi (BATNAS) dan solver hidrodinamika gelombang dangkal (COMCOT/TUNAMI) belum tersedia di server ini. Oleh karena itu, waktu tiba gelombang, kedalaman genangan, dan poligon inundasi daratan TIDAK dihitung atau dikarang.",
    locationName: auto.locationName,
    coordinates: { latitude: input.latitude, longitude: input.longitude },
    inputParameters: input,
    autoParameters: auto,
    isOffshoreOrCoastal,
    potentialLevel,
    potentialLabel,
    coastalExposureCount: coastalSamples.length,
    higherGroundCount: higherGroundSamples.length,
    minCoastalDistanceKm,
    scenarioWaveNote,
    samples: ring.samples,
    geoJson: {
      type: "FeatureCollection",
      features,
    },
    dominantFactors,
    mitigationRecommendations,
    limitations: [
      "Simulasi ini berjalan pada TINGKAT 1 (Screening Ancaman Pesisir berbasis kriteria sumber gempa & elevasi DEM).",
      "Data batimetri laut tidak tersedia pada Copernicus/SRTM DEM (nilai laut = 0 m).",
      "TINGKAT 2 (pemodelan deformasi Okada, propagasi gelombang, dan kedalaman inundasi daratan) belum tersedia dan tidak digantikan oleh estimasi palsu.",
    ],
    sources: [
      "Kriteria Screening Tsunami BMKG / IOC-UNESCO (Tier 1)",
      ...auto.sources,
    ],
  };
}
