import { createGeoJsonCircle, getHazardTitle } from "@/lib/geo";
import type { GeologicalHazard } from "@/types/geology";

export type ZoneRiskTier = "low" | "medium" | "high" | "very-high";

export const HAZARD_SEMANTIC_COLORS = {
  krb1: "#EAB308", // Kuning
  krb2: "#F97316", // Oranye
  krb3: "#EF4444", // Merah
  earthquakeOuter: "#A855F7", // Ungu
  earthquakeInner: "#7C3AED", // Ungu tegas
  tsunami: "#0EA5E9", // Biru terang
  landslide: "#D946EF", // Magenta
} as const;

export const ZONE_RISK_STYLE: Record<
  ZoneRiskTier,
  { color: string; fillOpacity: number; lineOpacity: number; label: string }
> = {
  low: {
    color: "#22C55E",
    fillOpacity: 0.15,
    lineOpacity: 0.7,
    label: "Risiko Rendah",
  },
  medium: {
    color: "#EAB308",
    fillOpacity: 0.17,
    lineOpacity: 0.75,
    label: "Risiko Sedang",
  },
  high: {
    color: "#F97316",
    fillOpacity: 0.2,
    lineOpacity: 0.82,
    label: "Risiko Tinggi",
  },
  "very-high": {
    color: "#EF4444",
    fillOpacity: 0.23,
    lineOpacity: 0.88,
    label: "Risiko Sangat Tinggi",
  },
};

export interface HazardZoneProperties {
  hazardId: string;
  hazardName: string;
  hazardKind: GeologicalHazard["kind"];
  zoneCategory: string;
  riskTier: ZoneRiskTier;
  fillColor: string;
  fillOpacity: number;
  lineColor: string;
  lineOpacity: number;
  description: string;
  source: string;
  updatedAt: string;
  isOfficial: boolean;
  accuracyLabel: string;
  extraMeta?: string;
}

function getVolcanoRiskTier(level: 1 | 2 | 3 | 4): ZoneRiskTier {
  if (level === 4) return "very-high";
  if (level === 3) return "high";
  if (level === 2) return "medium";
  return "low";
}

function getEarthquakeRiskTier(magnitude: number): ZoneRiskTier {
  if (magnitude >= 6.0) return "very-high";
  if (magnitude >= 5.0) return "high";
  if (magnitude >= 4.0) return "medium";
  return "low";
}

function getLandslideRiskTier(
  susceptibility: "RENDAH" | "MENENGAH" | "TINGGI"
): ZoneRiskTier {
  if (susceptibility === "TINGGI") return "high";
  if (susceptibility === "MENENGAH") return "medium";
  return "low";
}

function formatDateId(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString("id-ID", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}

export function buildHazardZonesFeatureCollection(
  hazards: GeologicalHazard[],
  activeHazard: GeologicalHazard | null
): GeoJSON.FeatureCollection<GeoJSON.Polygon | GeoJSON.MultiPolygon, HazardZoneProperties> {
  const features: GeoJSON.Feature<
    GeoJSON.Polygon | GeoJSON.MultiPolygon,
    HazardZoneProperties
  >[] = [];

  // Render official polygon zones if provided, plus spatial reference zones for all active hazards across Indonesia
  for (const hazard of hazards) {
    const title = getHazardTitle(hazard);
    const isFocused = Boolean(activeHazard && hazard.id === activeHazard.id);
    const fillScale = isFocused ? 1 : 0.7;
    const lineScale = isFocused ? 1 : 0.65;

    // 1. Official Polygon / MultiPolygon zones (KRB I/II/III, Landslide Polygon, Tsunami Inundation Polygon)
    if (hazard.kind !== "earthquake" && hazard.officialZones && hazard.officialZones.length > 0) {
      for (const zone of hazard.officialZones) {
        const style = ZONE_RISK_STYLE[zone.riskTier];
        features.push({
          type: "Feature",
          geometry: zone.geometry,
          properties: {
            hazardId: hazard.id,
            hazardName: title,
            hazardKind: hazard.kind,
            zoneCategory: zone.krbClass ?? zone.label,
            riskTier: zone.riskTier,
            fillColor: style.color,
            fillOpacity: Number((style.fillOpacity * fillScale).toFixed(3)),
            lineColor: style.color,
            lineOpacity: Number((style.lineOpacity * lineScale).toFixed(3)),
            description: zone.description,
            source: zone.source,
            updatedAt: hazard.updatedAt,
            isOfficial: true,
            accuracyLabel: "Data Spasial Resmi",
          },
        });
      }
      continue;
    }

    if (hazard.kind === "volcano" && hazard.exclusionRadiusKm > 0) {
      const tier = getVolcanoRiskTier(hazard.level);
      const style = ZONE_RISK_STYLE[tier];
      const bufferRadiusKm = Number(
        Math.max(hazard.exclusionRadiusKm * 2.5, 8).toFixed(1)
      );
      const bufferCircle = createGeoJsonCircle(
        hazard.coordinates,
        bufferRadiusKm
      );
      features.push({
        type: "Feature",
        geometry: bufferCircle.geometry,
        properties: {
          hazardId: hazard.id,
          hazardName: title,
          hazardKind: "volcano",
          zoneCategory: `${hazard.statusLabel} · Area Penyangga (~${bufferRadiusKm} km)`,
          riskTier: tier,
          fillColor: style.color,
          fillOpacity: Number((style.fillOpacity * 0.55 * fillScale).toFixed(3)),
          lineColor: style.color,
          lineOpacity: Number((style.lineOpacity * 0.55 * lineScale).toFixed(3)),
          description: `Area visualisasi penyangga sekitar tubuh ${title}. Batas larangan aktivitas resmi PVMBG berada pada radius ${hazard.exclusionRadiusKm} km di dalam lingkaran inti.`,
          source: "MAGMA Indonesia, PVMBG",
          updatedAt: hazard.updatedAt,
          isOfficial: false,
          accuracyLabel: "Area Penyangga Referensi",
        },
      });

      const circle = createGeoJsonCircle(
        hazard.coordinates,
        hazard.exclusionRadiusKm
      );
      features.push({
        type: "Feature",
        geometry: circle.geometry,
        properties: {
          hazardId: hazard.id,
          hazardName: title,
          hazardKind: "volcano",
          zoneCategory: `${hazard.statusLabel} · Radius Referensi ${hazard.exclusionRadiusKm} km`,
          riskTier: tier,
          fillColor: style.color,
          fillOpacity: Number((style.fillOpacity * fillScale).toFixed(3)),
          lineColor: style.color,
          lineOpacity: Number((style.lineOpacity * lineScale).toFixed(3)),
          description:
            "Radius referensi jarak larangan aktivitas PVMBG. Poligon KRB I/II/III resmi dapat dilihat melalui layer Peta KRB Resmi PVMBG (WMS).",
          source: "MAGMA Indonesia, PVMBG",
          updatedAt: hazard.updatedAt,
          isOfficial: false,
          accuracyLabel: "Radius Referensi (Non-Poligon KRB)",
        },
      });
    } else if (hazard.kind === "earthquake" && hazard.impactRadiusKm > 0) {
      const outerTier = getEarthquakeRiskTier(hazard.magnitude);
      const innerTier: ZoneRiskTier =
        outerTier === "very-high"
          ? "very-high"
          : outerTier === "high"
            ? "very-high"
            : "high";

      const outerRadius = hazard.impactRadiusKm;
      const innerRadius = Number((outerRadius * 0.45).toFixed(1));

      const outerCircle = createGeoJsonCircle(hazard.coordinates, outerRadius);
      features.push({
        type: "Feature",
        geometry: outerCircle.geometry,
        properties: {
          hazardId: hazard.id,
          hazardName: title,
          hazardKind: "earthquake",
          zoneCategory: `Jangkauan Spasial Luar (~${outerRadius} km)`,
          riskTier: outerTier,
          fillColor: HAZARD_SEMANTIC_COLORS.earthquakeOuter,
          fillOpacity: Number((0.14 * fillScale).toFixed(3)),
          lineColor: HAZARD_SEMANTIC_COLORS.earthquakeOuter,
          lineOpacity: Number((0.72 * lineScale).toFixed(3)),
          description:
            "Visualisasi referensi spasial sekitar episentrum gempa, bukan batas pasti wilayah kerusakan atau prediksi dampak.",
          source: "MAGMA Indonesia / BMKG",
          updatedAt: hazard.updatedAt,
          isOfficial: false,
          accuracyLabel: "Visualisasi Referensi Spasial",
          extraMeta: `M ${hazard.magnitude.toFixed(1)} · Kedalaman ${hazard.depthKm} km · Jarak ~${outerRadius} km`,
        },
      });

      if (isFocused || hazard.magnitude >= 5.0) {
        const innerCircle = createGeoJsonCircle(hazard.coordinates, innerRadius);
        features.push({
          type: "Feature",
          geometry: innerCircle.geometry,
          properties: {
            hazardId: hazard.id,
            hazardName: title,
            hazardKind: "earthquake",
            zoneCategory: `Zona Episentrum Inti (~${innerRadius} km)`,
            riskTier: innerTier,
            fillColor: HAZARD_SEMANTIC_COLORS.earthquakeInner,
            fillOpacity: Number((0.22 * fillScale).toFixed(3)),
            lineColor: HAZARD_SEMANTIC_COLORS.earthquakeInner,
            lineOpacity: Number((0.88 * lineScale).toFixed(3)),
            description:
              "Cincin konsentris referensi di sekitar episentrum gempa, bukan batas pasti kerusakan.",
            source: "MAGMA Indonesia / BMKG",
            updatedAt: hazard.updatedAt,
            isOfficial: false,
            accuracyLabel: "Visualisasi Referensi Spasial",
            extraMeta: `M ${hazard.magnitude.toFixed(1)} · Kedalaman ${hazard.depthKm} km · Jarak ~${innerRadius} km`,
          },
        });
      }
    } else if (hazard.kind === "landslide" && hazard.impactRadiusKm > 0) {
      const tier = getLandslideRiskTier(hazard.susceptibilityLevel);
      const circle = createGeoJsonCircle(
        hazard.coordinates,
        hazard.impactRadiusKm
      );
      features.push({
        type: "Feature",
        geometry: circle.geometry,
        properties: {
          hazardId: hazard.id,
          hazardName: title,
          hazardKind: "landslide",
          zoneCategory: `Kerentanan ${hazard.susceptibilityLevel} (Ilustratif ~${hazard.impactRadiusKm} km)`,
          riskTier: tier,
          fillColor: HAZARD_SEMANTIC_COLORS.landslide,
          fillOpacity: Number((0.18 * fillScale).toFixed(3)),
          lineColor: HAZARD_SEMANTIC_COLORS.landslide,
          lineOpacity: Number((0.82 * lineScale).toFixed(3)),
          description:
            "Zona ilustratif sekitar koordinat kejadian gerakan tanah (poligon batas resmi belum tersedia pada data titik ini).",
          source: "MAGMA Indonesia, PVMBG",
          updatedAt: hazard.updatedAt,
          isOfficial: false,
          accuracyLabel: "Zona Ilustratif (Koordinat Titik)",
        },
      });
    }
    // Note: For tsunami without officialZones inundation polygon, intentionally do NOT fabricate a circular zone.
  }

  return {
    type: "FeatureCollection",
    features,
  };
}

export function createZonePopupElement(props: HazardZoneProperties): HTMLElement {
  const root = document.createElement("div");
  root.className =
    "min-w-[245px] max-w-[300px] rounded-xl bg-[#0B1120] p-3.5 text-slate-100 font-sans";

  const topRow = document.createElement("div");
  topRow.className = "mb-1.5 flex items-center justify-between gap-2 pr-5";

  const kindEl = document.createElement("span");
  kindEl.className =
    "text-[10px] font-semibold uppercase tracking-wider text-emerald-400";
  kindEl.textContent =
    props.hazardKind === "volcano"
      ? "Zona Bahaya Gunung Api"
      : props.hazardKind === "earthquake"
        ? "Area Referensi Gempa"
        : props.hazardKind === "landslide"
          ? "Zona Gerakan Tanah"
          : "Zona Tsunami";

  const accuracyBadge = document.createElement("span");
  accuracyBadge.className = props.isOfficial
    ? "rounded px-1.5 py-0.5 text-[10px] font-semibold bg-emerald-950 text-emerald-300 border border-emerald-500/40"
    : "rounded px-1.5 py-0.5 text-[10px] font-semibold bg-slate-800 text-slate-300 border border-slate-600/60";
  accuracyBadge.textContent = props.isOfficial ? "Data Resmi" : "Ilustrasi";

  topRow.appendChild(kindEl);
  topRow.appendChild(accuracyBadge);

  const titleEl = document.createElement("h3");
  titleEl.className = "text-[14px] font-bold leading-snug text-slate-50";
  titleEl.textContent = props.hazardName;

  const zoneBadge = document.createElement("div");
  zoneBadge.className =
    "mt-1.5 inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold";
  zoneBadge.style.border = `1px solid ${props.lineColor}`;
  zoneBadge.style.color = "#F8FAFC";
  zoneBadge.style.backgroundColor = "rgba(15, 23, 42, 0.85)";
  zoneBadge.textContent = props.zoneCategory;

  root.appendChild(topRow);
  root.appendChild(titleEl);
  root.appendChild(zoneBadge);

  if (props.extraMeta) {
    const metaEl = document.createElement("p");
    metaEl.className = "mt-2 font-mono text-[11.5px] font-medium text-amber-200";
    metaEl.textContent = props.extraMeta;
    root.appendChild(metaEl);
  }

  const descEl = document.createElement("p");
  descEl.className =
    "mt-2 rounded-lg border border-slate-800 bg-slate-900/80 p-2 text-[11.5px] leading-relaxed text-slate-300";
  descEl.textContent = props.description;
  root.appendChild(descEl);

  const footer = document.createElement("div");
  footer.className =
    "mt-2.5 space-y-1 border-t border-slate-800 pt-2 text-[11.5px]";

  const srcRow = document.createElement("div");
  srcRow.className = "flex justify-between gap-2";
  srcRow.innerHTML = `<span class="text-slate-400">Sumber</span>`;
  const srcVal = document.createElement("span");
  srcVal.className = "font-medium text-slate-200 text-right";
  srcVal.textContent = props.source;
  srcRow.appendChild(srcVal);

  const timeRow = document.createElement("div");
  timeRow.className = "flex justify-between gap-2";
  timeRow.innerHTML = `<span class="text-slate-400">Pembaruan</span>`;
  const timeVal = document.createElement("span");
  timeVal.className = "font-medium text-slate-200 text-right";
  timeVal.textContent = formatDateId(props.updatedAt);
  timeRow.appendChild(timeVal);

  const accRow = document.createElement("div");
  accRow.className = "flex justify-between gap-2";
  accRow.innerHTML = `<span class="text-slate-400">Keterangan</span>`;
  const accVal = document.createElement("span");
  accVal.className = "font-medium text-emerald-300 text-right";
  accVal.textContent = props.accuracyLabel;
  accRow.appendChild(accVal);

  footer.appendChild(srcRow);
  footer.appendChild(timeRow);
  footer.appendChild(accRow);
  root.appendChild(footer);

  return root;
}
