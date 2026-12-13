import {
  fetchDemSlopeGrid,
  getAutomaticGeographicData,
} from "@/services/simulator/geographicDataService";
import type {
  LandslideClassDistribution,
  LandslideDisturbance,
  LandslideDrainage,
  LandslideInput,
  LandslideLandCover,
  LandslideSimulationResult,
  LandslideSoilType,
  LandslideWeightConfig,
} from "@/services/simulator/types";

export const LANDSLIDE_MODEL_VERSION =
  "GEoCARE-Landslide-WO v1.0 (Weighted Overlay Grid 5x5 + Copernicus DEM)";

/**
 * Centralized, calibratable Weighted Overlay configuration (sum = 1.00).
 */
export const LANDSLIDE_WEIGHT_CONFIG: LandslideWeightConfig = {
  slope: 0.25, // 25%
  rainfall: 0.25, // 25%
  geologySoil: 0.2, // 20%
  landCover: 0.15, // 15%
  drainage: 0.1, // 10%
  disturbance: 0.05, // 5%
};

export const LANDSLIDE_CLASSES = [
  {
    id: "sangat_rendah",
    min: 1.0,
    max: 1.8,
    label: "Sangat Rendah",
    color: "#166534", // Hijau tua
  },
  {
    id: "rendah",
    min: 1.81,
    max: 2.6,
    label: "Rendah",
    color: "#84CC16", // Hijau muda
  },
  {
    id: "sedang",
    min: 2.61,
    max: 3.4,
    label: "Sedang",
    color: "#EAB308", // Kuning
  },
  {
    id: "tinggi",
    min: 3.41,
    max: 4.2,
    label: "Tinggi",
    color: "#F97316", // Oranye
  },
  {
    id: "sangat_tinggi",
    min: 4.21,
    max: 5.0,
    label: "Sangat Tinggi",
    color: "#EF4444", // Merah
  },
] as const;

function scoreSlope(slopeDeg: number): number {
  if (slopeDeg < 8) return 1;
  if (slopeDeg < 15) return 2;
  if (slopeDeg < 25) return 3;
  if (slopeDeg < 40) return 4;
  return 5;
}

function scoreRainfall(mm24h: number): number {
  if (mm24h < 20) return 1;
  if (mm24h < 50) return 2;
  if (mm24h < 100) return 3;
  if (mm24h < 180) return 4;
  return 5;
}

function scoreSoil(soil: LandslideSoilType): number {
  switch (soil) {
    case "rocky":
      return 1;
    case "sand":
      return 3;
    case "mixed":
      return 3;
    case "silt":
      return 4;
    case "clay":
      return 5;
  }
}

function scoreLandCover(cover: LandslideLandCover): number {
  switch (cover) {
    case "forest":
      return 1;
    case "plantation":
      return 2;
    case "agriculture":
      return 3;
    case "settlement":
      return 4;
    case "bare":
      return 5;
  }
}

function scoreDrainage(drainage: LandslideDrainage): number {
  switch (drainage) {
    case "good":
      return 1;
    case "moderate":
      return 3;
    case "poor":
      return 5;
  }
}

function scoreDisturbance(dist: LandslideDisturbance): number {
  switch (dist) {
    case "none":
      return 1;
    case "moderate":
      return 3;
    case "high":
      return 5;
  }
}

function classifyIndex(index: number): (typeof LANDSLIDE_CLASSES)[number] {
  if (index <= 1.8) return LANDSLIDE_CLASSES[0];
  if (index <= 2.6) return LANDSLIDE_CLASSES[1];
  if (index <= 3.4) return LANDSLIDE_CLASSES[2];
  if (index <= 4.2) return LANDSLIDE_CLASSES[3];
  return LANDSLIDE_CLASSES[4];
}

function computeWeightedIndex(
  slopeDeg: number,
  rainfallMm24h: number,
  soil: LandslideSoilType,
  cover: LandslideLandCover,
  drainage: LandslideDrainage,
  disturbance: LandslideDisturbance,
  weights: LandslideWeightConfig
): number {
  const idx =
    weights.slope * scoreSlope(slopeDeg) +
    weights.rainfall * scoreRainfall(rainfallMm24h) +
    weights.geologySoil * scoreSoil(soil) +
    weights.landCover * scoreLandCover(cover) +
    weights.drainage * scoreDrainage(drainage) +
    weights.disturbance * scoreDisturbance(disturbance);
  return Number(Math.max(1.0, Math.min(5.0, idx)).toFixed(2));
}

export async function runLandslideSimulation(
  input: LandslideInput
): Promise<LandslideSimulationResult> {
  const [auto, demGrid] = await Promise.all([
    getAutomaticGeographicData(input.latitude, input.longitude),
    fetchDemSlopeGrid(input.latitude, input.longitude, 5, 0.5),
  ]);

  const w = LANDSLIDE_WEIGHT_CONFIG;
  const usedDemGrid = demGrid.status === "AVAILABLE" && demGrid.cells.length > 0;

  const features: GeoJSON.Feature[] = [];
  const counts: Record<LandslideClassDistribution["id"], number> = {
    sangat_rendah: 0,
    rendah: 0,
    sedang: 0,
    tinggi: 0,
    sangat_tinggi: 0,
  };

  let indexSum = 0;

  if (usedDemGrid) {
    // Center cell's DEM slope vs user's manual slope offset so user slider still adjusts scenario meaningfully
    const centerCell =
      demGrid.cells.find((c) => c.row === 2 && c.col === 2) ?? demGrid.cells[0];
    const slopeOffset = input.slopeDeg - centerCell.slopeDeg;

    for (const cell of demGrid.cells) {
      const effectiveSlope = Number(
        Math.max(0, Math.min(89, cell.slopeDeg + slopeOffset * 0.5)).toFixed(1)
      );
      const cellIndex = computeWeightedIndex(
        effectiveSlope,
        input.rainfallMm24h,
        input.soilType,
        input.landCover,
        input.drainage,
        input.disturbance,
        w
      );
      const cls = classifyIndex(cellIndex);
      counts[cls.id] += 1;
      indexSum += cellIndex;

      const [west, south, east, north] = cell.bounds;
      features.push({
        type: "Feature",
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [west, south],
              [east, south],
              [east, north],
              [west, north],
              [west, south],
            ],
          ],
        },
        properties: {
          kind: "landslide-grid-cell",
          title: `Grid (${cell.row + 1},${cell.col + 1}) · ${cls.label}`,
          subtitle: `Indeks ${cellIndex.toFixed(2)} / 5.00`,
          description: `Elevasi DEM: ${cell.elevationM} mdpl · Lereng efektif: ${effectiveSlope}° · Curah hujan skenario: ${input.rainfallMm24h} mm/24j`,
          index: cellIndex,
          classification: cls.label,
          color: cls.color,
          opacity: 0.42,
          lineColor: "#0F172A",
          lineWidth: 1,
        },
      });
    }
  } else {
    // Fallback single cell centered at input coordinates when DEM API is unavailable
    const idx = computeWeightedIndex(
      input.slopeDeg,
      input.rainfallMm24h,
      input.soilType,
      input.landCover,
      input.drainage,
      input.disturbance,
      w
    );
    const cls = classifyIndex(idx);
    counts[cls.id] = 1;
    indexSum = idx;

    const d = 0.0045;
    features.push({
      type: "Feature",
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [input.longitude - d, input.latitude - d],
            [input.longitude + d, input.latitude - d],
            [input.longitude + d, input.latitude + d],
            [input.longitude - d, input.latitude + d],
            [input.longitude - d, input.latitude - d],
          ],
        ],
      },
      properties: {
        kind: "landslide-grid-cell",
        title: `Area Analisis · ${cls.label}`,
        subtitle: `Indeks ${idx.toFixed(2)} / 5.00 (DEM tidak tersedia)`,
        description: `Lereng input: ${input.slopeDeg}° · Curah hujan: ${input.rainfallMm24h} mm/24j`,
        index: idx,
        classification: cls.label,
        color: cls.color,
        opacity: 0.42,
        lineColor: "#0F172A",
        lineWidth: 1.5,
      },
    });
  }

  const totalCells = usedDemGrid ? demGrid.cells.length : 1;
  const overallIndex = Number((indexSum / totalCells).toFixed(2));
  const overallClass = classifyIndex(overallIndex);

  const factorScores = [
    {
      factor: "Kemiringan Lereng",
      weightPercent: Math.round(w.slope * 100),
      score: scoreSlope(input.slopeDeg),
      weightedContribution: Number((w.slope * scoreSlope(input.slopeDeg)).toFixed(2)),
    },
    {
      factor: "Curah Hujan (24 Jam)",
      weightPercent: Math.round(w.rainfall * 100),
      score: scoreRainfall(input.rainfallMm24h),
      weightedContribution: Number(
        (w.rainfall * scoreRainfall(input.rainfallMm24h)).toFixed(2)
      ),
    },
    {
      factor: "Geologi & Jenis Tanah",
      weightPercent: Math.round(w.geologySoil * 100),
      score: scoreSoil(input.soilType),
      weightedContribution: Number(
        (w.geologySoil * scoreSoil(input.soilType)).toFixed(2)
      ),
    },
    {
      factor: "Tutupan Lahan",
      weightPercent: Math.round(w.landCover * 100),
      score: scoreLandCover(input.landCover),
      weightedContribution: Number(
        (w.landCover * scoreLandCover(input.landCover)).toFixed(2)
      ),
    },
    {
      factor: "Kondisi Drainase",
      weightPercent: Math.round(w.drainage * 100),
      score: scoreDrainage(input.drainage),
      weightedContribution: Number(
        (w.drainage * scoreDrainage(input.drainage)).toFixed(2)
      ),
    },
    {
      factor: "Gangguan Lereng",
      weightPercent: Math.round(w.disturbance * 100),
      score: scoreDisturbance(input.disturbance),
      weightedContribution: Number(
        (w.disturbance * scoreDisturbance(input.disturbance)).toFixed(2)
      ),
    },
  ].sort((a, b) => b.weightedContribution - a.weightedContribution);

  const classDistribution: LandslideClassDistribution[] = LANDSLIDE_CLASSES.map(
    (cls) => ({
      id: cls.id,
      label: cls.label,
      color: cls.color,
      cellCount: counts[cls.id],
      areaPercent: Number(((counts[cls.id] / totalCells) * 100).toFixed(1)),
    })
  );

  const dominantFactors: string[] = [
    `Faktor kontributor terbesar: ${factorScores[0].factor} (skor ${factorScores[0].score}/5, bobot ${factorScores[0].weightPercent}%).`,
    `Kontributor kedua: ${factorScores[1].factor} (skor ${factorScores[1].score}/5, bobot ${factorScores[1].weightPercent}%).`,
  ];
  if (auto.krbAwareness?.groundMovementZone) {
    dominantFactors.push(
      `Zona Gerakan Tanah PVMBG pada lokasi: ${auto.krbAwareness.groundMovementZone.level} (${auto.krbAwareness.groundMovementZone.area}).`
    );
  }
  if (auto.rainfall24hMm !== null) {
    dominantFactors.push(
      `Curah hujan aktual 24 jam (Open-Meteo): ${auto.rainfall24hMm} mm.`
    );
  }

  const mitigationRecommendations: string[] = [
    "Perbaiki saluran drainase lereng agar air hujan tidak meresap dan meningkatkan tekanan pori tanah.",
    "Pantau tanda awal gerakan tanah: retakan tapal kuda pada tanah, pohon/tiang miring, mata air keruh tiba-tiba, atau pintu/jendela sulit ditutup.",
  ];
  if (overallIndex >= 3.41) {
    mitigationRecommendations.push(
      "Indeks kerawanan skenario Tinggi/Sangat Tinggi: hindari pemotongan kaki lereng, tambah vegetasi berakar dalam, dan siapkan evakuasi bila hujan lebat berlangsung > 2 jam."
    );
  }

  return {
    hazardType: "landslide",
    modelVersion: LANDSLIDE_MODEL_VERSION,
    simulatedAt: new Date().toISOString(),
    dataStatus: usedDemGrid ? "AVAILABLE" : "PARTIAL",
    usedDemGrid,
    locationName: auto.locationName,
    coordinates: { latitude: input.latitude, longitude: input.longitude },
    inputParameters: input,
    autoParameters: auto,
    weightConfig: w,
    overallIndex,
    classification: overallClass.label,
    classificationColor: overallClass.color,
    factorScores,
    classDistribution,
    geoJson: {
      type: "FeatureCollection",
      features,
    },
    dominantFactors,
    mitigationRecommendations,
    limitations: [
      "Hasil merupakan INDEKS KERAWANAN BERBASIS SKENARIO (Weighted Overlay), bukan probabilitas atau prediksi waktu terjadinya longsor.",
      "Grid 5×5 memakai resolusi Copernicus DEM (~90 m) yang di-sampling per 500 m; ketebalan tanah pelapukan, kohesi, dan muka air tanah lokal belum diukur langsung.",
      "Tetap mengacu pada Peta Zona Kerentanan Gerakan Tanah resmi PVMBG dan imbauan BPBD setempat.",
    ],
    sources: [
      "Metode Weighted Overlay (I = Σ Wi × Si, bobot terkalibrasi awal)",
      ...auto.sources,
    ],
  };
}
