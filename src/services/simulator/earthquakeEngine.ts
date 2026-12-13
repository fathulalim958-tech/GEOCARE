import { createGeoJsonCircle } from "@/lib/geo";
import { getAutomaticGeographicData } from "@/services/simulator/geographicDataService";
import type {
  EarthquakeInput,
  EarthquakeSimulationResult,
  EarthquakeSoilType,
  EarthquakeZoneRing,
} from "@/services/simulator/types";

export const EARTHQUAKE_MODEL_VERSION =
  "GEoCARE-EQ-GMPE v1.1 (BJF97 Kerak Dangkal / Youngs-1997 Subduksi + Worden-2012 GMICE)";

type GmpeRegime = "subduction" | "crustal";

/**
 * Pemilihan rezim GMPE berdasarkan input skenario (bukan data sesar aktual):
 * - Kedalaman >= 30 km                      -> Youngs et al. (1997) subduksi (intraslab/interface).
 * - Mw >= 7.5 dan kedalaman 10-30 km        -> Youngs et al. (1997) interface (indikasi megathrust).
 * - Lainnya                                 -> Boore-Joyner-Fumal (1997) kerak dangkal.
 */
function selectGmpeRegime(mw: number, depthKm: number): GmpeRegime {
  if (depthKm >= 30) return "subduction";
  if (mw >= 7.5 && depthKm >= 10) return "subduction";
  return "crustal";
}

export function describeGmpe(mw: number, depthKm: number): string {
  return selectGmpeRegime(mw, depthKm) === "subduction"
    ? "Youngs et al. (1997) Subduksi, batuan (PGA)"
    : "Boore-Joyner-Fumal (1997) Kerak Dangkal, Vs30 760 m/s (PGA)";
}

/**
 * Faktor amplifikasi situs F_pga terhadap batuan referensi (Vs30 ~ 760 m/s),
 * disederhanakan dari tabel faktor situs SNI 1726:2019 dengan redaman nonlinier
 * pada percepatan batuan tinggi (> 0.2 g).
 */
function getSiteAmplification(soilType: EarthquakeSoilType, rockPgaG: number): number {
  if (soilType === "hard") return 1.0;
  const baseFactor = soilType === "soft" ? 1.55 : 1.22;
  const damping = 1 / (1 + Math.max(0, rockPgaG - 0.2) * 0.85);
  return Number(Math.max(1.0, 1 + (baseFactor - 1) * damping).toFixed(3));
}

/**
 * Median PGA batuan (g) dari GMPE terdokumentasi.
 *
 * Youngs et al. (1997), PGA batuan:
 *   ln y = 0.2418 + 1.414 M + C1 + C2(10-M)^3 + C3 ln(r + 1.7818 e^{0.554 M}) + 0.00607 H + 0.3846 Zt
 *   PGA: C1 = 0, C2 = 0, C3 = -2.552; Zt = 0 interface, 1 intraslab; H = kedalaman (km).
 *   r = jarak hiposentrum (km), dipakai sebagai pendekatan jarak ke bidang rupture (sumber titik).
 *
 * Boore-Joyner-Fumal (1997), PGA (semua mekanisme):
 *   ln y = b1 + b2 (M-6) + b5 ln sqrt(Rjb^2 + h^2) + bV ln(Vs30/Vref)
 *   b1 = -0.242, b2 = 0.527, b5 = -0.778, bV = -0.371, Vref = 1396 m/s, h = 5.57 km.
 *   Kedalaman skenario dipakai sebagai jarak vertikal efektif: h_eff = max(5.57, kedalaman).
 *
 * Batas domain: BJF97 valid Mw 5.5-7.7 dan Youngs97 Mw 5-8.2. Di luar rentang dilakukan
 * penjenuhan/ekstrapolasi yang dilaporkan pada keterbatasan hasil.
 */
function computeRockPgaG(mw: number, epiDistKm: number, depthKm: number): number {
  const regime = selectGmpeRegime(mw, depthKm);

  if (regime === "subduction") {
    const mEff = Math.min(mw, 8.5);
    const rHyp = Math.hypot(epiDistKm, Math.max(depthKm, 5));
    const zt = depthKm >= 50 ? 1 : 0;
    const lnPga =
      0.2418 +
      1.414 * mEff -
      2.552 * Math.log(rHyp + 1.7818 * Math.exp(0.554 * mEff)) +
      0.00607 * Math.max(depthKm, 5) +
      0.3846 * zt;
    return Math.min(2.0, Math.max(1e-6, Math.exp(lnPga)));
  }

  // BJF97 kerak dangkal
  const hEff = Math.max(5.57, depthKm);
  const r = Math.hypot(epiDistKm, hEff);
  const vsRock = 760;
  const siteTerm = -0.371 * Math.log(vsRock / 1396);
  const mDomain = Math.min(Math.max(mw, 5.5), 7.7);
  let lnPga = -0.242 + 0.527 * (mDomain - 6) - 0.778 * Math.log(r) + siteTerm;
  if (mw < 5.5) {
    // Ekstrapolasi skala magnitudo di bawah domain BJF97 (kemiringan ln PGA ~ 1.4 per unit Mw)
    lnPga -= 1.4 * (5.5 - mw);
  }
  return Math.min(2.0, Math.max(1e-6, Math.exp(lnPga)));
}

/**
 * GMICE Worden et al. (2012) untuk PGA (y dalam cm/s^2):
 *   MMI = 1.78 + 1.55 log10(y)      untuk log10(y) <= 1.57
 *   MMI = -1.60 + 3.70 log10(y)     untuk log10(y) >  1.57
 */
function pgaGToMmi(pgaG: number): number {
  const pgaCmS2 = Math.max(pgaG * 980.665, 1e-3);
  const logPga = Math.log10(pgaCmS2);
  const mmi = logPga <= 1.57 ? 1.78 + 1.55 * logPga : -1.6 + 3.7 * logPga;
  return Number(Math.max(1.0, Math.min(10.0, mmi)).toFixed(2));
}

function mmiToRoman(mmi: number): string {
  const rounded = Math.max(1, Math.min(10, Math.round(mmi)));
  const romans = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
  return romans[rounded - 1];
}

function mmiLabel(mmi: number): string {
  if (mmi >= 8.0) return "Sangat Kuat / Merusak Berat (VIII+ MMI)";
  if (mmi >= 7.0) return "Sangat Kuat (VII MMI)";
  if (mmi >= 6.0) return "Kuat (VI MMI)";
  if (mmi >= 5.0) return "Cukup Kuat (V MMI)";
  if (mmi >= 4.0) return "Ringan (IV MMI)";
  if (mmi >= 3.0) return "Lemah (III MMI)";
  return "Sangat Lemah (I–II MMI)";
}

/**
 * Batas jarak (km) yang masih berada dalam domain validitas GMPE:
 * BJF97 dikalibrasi hingga ~80 km (dipakai hingga 150 km), Youngs97 hingga ~500 km.
 */
function getMaxModelRadiusKm(mw: number, depthKm: number): number {
  return selectGmpeRegime(mw, depthKm) === "subduction" ? 500 : 150;
}

/** Invers GMICE Worden (2012): MMI -> PGA (g). */
function mmiToPgaG(mmi: number): number {
  const knee = 1.78 + 1.55 * 1.57; // MMI pada log10(y) = 1.57
  const logY = mmi <= knee ? (mmi - 1.78) / 1.55 : (mmi + 1.6) / 3.7;
  return Math.pow(10, logY) / 980.665;
}

function formatPga(g: number): string {
  return g >= 0.1 ? g.toFixed(2) : g.toFixed(3);
}

/**
 * Binary-search jarak episentral (km) tempat MMI permukaan turun hingga targetMmi.
 * capped = true jika model masih menghasilkan MMI >= target pada batas domain validitas.
 */
function solveRadiusForMmi(
  mw: number,
  depthKm: number,
  soilType: EarthquakeSoilType,
  targetMmi: number
): { radiusKm: number; capped: boolean } {
  const surfacePgaAt = (distKm: number) => {
    const rock = computeRockPgaG(mw, distKm, depthKm);
    return rock * getSiteAmplification(soilType, rock);
  };

  if (pgaGToMmi(surfacePgaAt(0)) < targetMmi) return { radiusKm: 0, capped: false };

  const maxR = getMaxModelRadiusKm(mw, depthKm);
  if (pgaGToMmi(surfacePgaAt(maxR)) >= targetMmi) {
    return { radiusKm: maxR, capped: true };
  }

  let lo = 0;
  let hi = maxR;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (pgaGToMmi(surfacePgaAt(mid)) >= targetMmi) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return { radiusKm: Number(lo.toFixed(1)), capped: false };
}

const ISOSEISMAL_BANDS: {
  mmiThreshold: number;
  mmiRoman: string;
  label: string;
  pgaRangeG: string;
  color: string;
  fillOpacity: number;
  description: string;
}[] = [
  {
    mmiThreshold: 3.0,
    mmiRoman: "III",
    label: "Guncangan Lemah (MMI III)",
    pgaRangeG: "0.005 – 0.015 g",
    color: "#8B5CF6",
    fillOpacity: 0.11,
    description: "Dirasakan nyata dalam rumah, terasa seperti truk berlalu.",
  },
  {
    mmiThreshold: 4.5,
    mmiRoman: "IV–V",
    label: "Guncangan Sedang (MMI IV–V)",
    pgaRangeG: "0.015 – 0.09 g",
    color: "#A855F7",
    fillOpacity: 0.16,
    description: "Benda tergantung bergoyang, barang kecil dapat bergeser/jatuh.",
  },
  {
    mmiThreshold: 6.0,
    mmiRoman: "VI",
    label: "Guncangan Kuat (MMI VI)",
    pgaRangeG: "0.09 – 0.18 g",
    color: "#F59E0B",
    fillOpacity: 0.21,
    description: "Potensi kerusakan ringan pada bangunan non-tahan gempa.",
  },
  {
    mmiThreshold: 7.0,
    mmiRoman: "VII",
    label: "Guncangan Sangat Kuat (MMI VII)",
    pgaRangeG: "0.18 – 0.34 g",
    color: "#F97316",
    fillOpacity: 0.25,
    description: "Potensi kerusakan sedang pada bangunan biasa, retakan dinding.",
  },
  {
    mmiThreshold: 8.0,
    mmiRoman: "VIII+",
    label: "Guncangan Merusak (MMI VIII+)",
    pgaRangeG: "> 0.34 g",
    color: "#EF4444",
    fillOpacity: 0.3,
    description: "Potensi kerusakan berat pada struktur yang tidak memenuhi SNI.",
  },
];

export async function runEarthquakeSimulation(
  input: EarthquakeInput
): Promise<EarthquakeSimulationResult> {
  const auto = await getAutomaticGeographicData(input.latitude, input.longitude);

  const rockPgaAtEpi = computeRockPgaG(input.magnitude, 0, input.depthKm);
  const siteFactor = getSiteAmplification(input.soilType, rockPgaAtEpi);
  const epicenterPgaG = Number((rockPgaAtEpi * siteFactor).toFixed(4));
  const epicenterMmi = pgaGToMmi(epicenterPgaG);
  const epicenterMmiRoman = mmiToRoman(epicenterMmi);

  const zones: EarthquakeZoneRing[] = [];
  const features: GeoJSON.Feature[] = [];

  const cappedBands: string[] = [];
  for (let bi = 0; bi < ISOSEISMAL_BANDS.length; bi++) {
    const bandDef = ISOSEISMAL_BANDS[bi];
    const nextDef = ISOSEISMAL_BANDS[bi + 1];
    const loPga = mmiToPgaG(bandDef.mmiThreshold);
    const band = {
      ...bandDef,
      pgaRangeG: nextDef
        ? `${formatPga(loPga)} – ${formatPga(mmiToPgaG(nextDef.mmiThreshold))} g`
        : `≥ ${formatPga(loPga)} g`,
    };
    const solved = solveRadiusForMmi(
      input.magnitude,
      input.depthKm,
      input.soilType,
      band.mmiThreshold
    );
    const radiusKm = solved.radiusKm;
    if (radiusKm < 0.5) continue;
    if (solved.capped) cappedBands.push(`MMI ${band.mmiRoman}`);

    zones.push({
      mmiRoman: band.mmiRoman,
      mmiValue: band.mmiThreshold,
      label: band.label,
      pgaRangeG: band.pgaRangeG,
      radiusKm,
      color: band.color,
      fillOpacity: band.fillOpacity,
      description: band.description,
    });

    const poly = createGeoJsonCircle(
      { latitude: input.latitude, longitude: input.longitude },
      radiusKm
    );
    features.push({
      ...poly,
      properties: {
        kind: "earthquake-zone",
        title: band.label,
        subtitle: `Radius ${solved.capped ? "≥ " : "~"}${radiusKm} km · PGA ${band.pgaRangeG}`,
        description: band.description,
        color: band.color,
        opacity: band.fillOpacity,
        lineColor: band.color,
        lineWidth: band.mmiThreshold >= 7 ? 2.2 : 1.5,
      },
    });
  }

  const regimeName = describeGmpe(input.magnitude, input.depthKm);

  const soilLabel =
    input.soilType === "soft"
      ? "Tanah Lunak (amplifikasi tinggi)"
      : input.soilType === "medium"
        ? "Tanah Sedang (amplifikasi moderat)"
        : "Tanah Keras / Batuan (F_pga = 1.0)";

  const domainNotes: string[] = [];
  if (cappedBands.length > 0) {
    domainNotes.push(
      `Radius ${cappedBands.join(", ")} dibatasi pada ${getMaxModelRadiusKm(input.magnitude, input.depthKm)} km (batas domain validitas GMPE); jangkauan sebenarnya menurut model lebih jauh dan tidak diekstrapolasi.`
    );
  }
  const regimeUsed = selectGmpeRegime(input.magnitude, input.depthKm);
  if (regimeUsed === "crustal" && (input.magnitude < 5.5 || input.magnitude > 7.7)) {
    domainNotes.push(
      "Mw di luar domain validitas BJF97 (5.5–7.7): nilai diekstrapolasi/dijenuhkan dan kurang tervalidasi."
    );
  }
  if (regimeUsed === "subduction" && (input.magnitude < 5.0 || input.magnitude > 8.2)) {
    domainNotes.push(
      "Mw di luar domain validitas Youngs et al. (1997) (5.0–8.2): skala magnitudo dijenuhkan pada Mw 8.5."
    );
  }
  if (input.magnitude >= 7.5 && input.depthKm >= 10 && input.depthKm < 30) {
    domainNotes.push(
      "Skenario dengan Mw ≥ 7.5 pada kedalaman 10–30 km dimodelkan sebagai interface subduksi (indikasi megathrust), bukan berdasarkan data sesar aktual."
    );
  }

  const dominantFactors: string[] = [
    `Magnitudo skenario Mw ${input.magnitude.toFixed(1)} pada kedalaman ${input.depthKm} km (${input.depthKm < 30 ? "gempa dangkal, atenuasi dekat lebih tajam" : "gempa menengah/dalam, sebaran lebih luas"}).`,
    `Kondisi situs: ${soilLabel} (Faktor amplifikasi F_pga ≈ ${siteFactor}×).`,
  ];

  if (auto.krbAwareness?.earthquakeKrb) {
    dominantFactors.push(
      `Kelas KRB Gempa PVMBG pada lokasi: ${auto.krbAwareness.earthquakeKrb.className}.`
    );
  }
  if (auto.nearbyEarthquakeCount > 0) {
    dominantFactors.push(
      `Tercatat ${auto.nearbyEarthquakeCount} kejadian gempa terbaru dalam radius 250 km pada feed MAGMA.`
    );
  }

  const mitigationRecommendations: string[] = [
    "Saat guncangan: terapkan Drop, Cover, Hold On (berlindung di bawah meja kokoh, lindungi kepala, jauhi kaca dan lemari tinggi).",
    "Setelah guncangan reda: keluar menuju ruang terbuka secara tertib, hindari lift, tiang listrik, dan bangunan retak.",
  ];
  if (epicenterMmi >= 6.0) {
    mitigationRecommendations.push(
      "Intensitas skenario ≥ VI MMI: periksa struktur bangunan non-engineered (dinding bata tanpa kolom praktis) dan siapkan titik kumpul darurat."
    );
  }
  if (input.soilType === "soft") {
    mitigationRecommendations.push(
      "Lokasi tanah lunak mengalami amplifikasi guncangan lebih besar; perhatikan potensi likuefaksi pada endapan aluvial jenuh air."
    );
  }

  const dataStatus =
    auto.elevationStatus === "AVAILABLE" && auto.krbStatus === "AVAILABLE"
      ? "AVAILABLE"
      : auto.elevationStatus === "AVAILABLE" || auto.krbStatus === "AVAILABLE"
        ? "PARTIAL"
        : "UNAVAILABLE";

  return {
    hazardType: "earthquake",
    modelVersion: EARTHQUAKE_MODEL_VERSION,
    gmpeModelName: regimeName,
    simulatedAt: new Date().toISOString(),
    dataStatus,
    locationName: auto.locationName,
    coordinates: { latitude: input.latitude, longitude: input.longitude },
    inputParameters: input,
    autoParameters: auto,
    epicenterPgaG,
    epicenterMmi,
    epicenterMmiRoman,
    epicenterIntensityLabel: mmiLabel(epicenterMmi),
    siteFactor,
    uncertaintySigmaLnPga: 0.65,
    zones,
    geoJson: {
      type: "FeatureCollection",
      features,
    },
    dominantFactors,
    mitigationRecommendations,
    limitations: [
      ...domainNotes,
      "Model GMPE menghasilkan estimasi median isotropik (simetris radial) dengan ketidakpastian standar σ(ln PGA) ≈ 0.65.",
      "Belum memperhitungkan geometri bidang sesar 3D (finite fault directivity), efek cekungan sedimen lokal, maupun data Vs30 pengukuran bor setempat.",
      "Hasil merupakan skenario analisis mitigasi, bukan prediksi gempa atau pengganti ShakeMap resmi BMKG.",
    ],
    sources: [
      "GMPE Boore-Joyner-Fumal (1997) & Youngs et al. (1997); GMICE Worden et al. (2012)",
      "SNI 1726:2019 (Faktor Situs Referensi)",
      ...auto.sources,
    ],
  };
}
