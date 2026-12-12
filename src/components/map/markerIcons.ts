import { getHazardStatusBadgeText, getHazardTitle } from "@/lib/geo";
import type {
  CommunityReport,
  GeologicalHazard,
} from "@/types/geology";

export type MarkerColorVariant =
  | "normal"
  | "waspada"
  | "siaga"
  | "awas"
  | "tsunami-info"
  | "report";

export interface MarkerVisualMeta {
  variant: MarkerColorVariant;
  bg: string;
  border: string;
  text: string;
  /** Numeric severity (1-4) used by MapLibre clusterProperties max aggregation. */
  severity: number;
  shouldPing: boolean;
  shortLabel: string;
}

const PALETTE_BY_VARIANT: Record<
  MarkerColorVariant,
  { bg: string; border: string; text: string }
> = {
  normal: {
    bg: "#064E3B",
    border: "#34D399",
    text: "#A7F3D0",
  },
  waspada: {
    bg: "#422006",
    border: "#FACC15",
    text: "#FEF08A",
  },
  siaga: {
    bg: "#431407",
    border: "#FB923C",
    text: "#FED7AA",
  },
  awas: {
    bg: "#4C0519",
    border: "#F43F5E",
    text: "#FECDD3",
  },
  "tsunami-info": {
    bg: "#0C192C",
    border: "#38BDF8",
    text: "#E0F2FE",
  },
  report: {
    bg: "#0F172A",
    border: "#2DD4BF",
    text: "#CCFBF1",
  },
};

export function getHazardVisualMeta(hazard: GeologicalHazard): MarkerVisualMeta {
  if (hazard.kind === "volcano") {
    if (hazard.level === 4) {
      return {
        variant: "awas",
        ...PALETTE_BY_VARIANT.awas,
        severity: 4,
        shouldPing: true,
        shortLabel: hazard.name,
      };
    }
    if (hazard.level === 3) {
      return {
        variant: "siaga",
        ...PALETTE_BY_VARIANT.siaga,
        severity: 3,
        shouldPing: true,
        shortLabel: hazard.name,
      };
    }
    if (hazard.level === 2) {
      return {
        variant: "waspada",
        ...PALETTE_BY_VARIANT.waspada,
        severity: 2,
        shouldPing: false,
        shortLabel: hazard.name,
      };
    }
    return {
      variant: "normal",
      ...PALETTE_BY_VARIANT.normal,
      severity: 1,
      shouldPing: false,
      shortLabel: hazard.name,
    };
  }

  if (hazard.kind === "earthquake") {
    if (hazard.magnitude >= 6.0 || hazard.tsunamiPotential === "WASPADA_TSUNAMI") {
      return {
        variant: "awas",
        ...PALETTE_BY_VARIANT.awas,
        severity: 4,
        shouldPing: true,
        shortLabel: `M${hazard.magnitude.toFixed(1)}`,
      };
    }
    if (hazard.magnitude >= 5.0) {
      return {
        variant: "siaga",
        ...PALETTE_BY_VARIANT.siaga,
        severity: 3,
        shouldPing: true,
        shortLabel: `M${hazard.magnitude.toFixed(1)}`,
      };
    }
    if (hazard.magnitude >= 4.0) {
      return {
        variant: "waspada",
        ...PALETTE_BY_VARIANT.waspada,
        severity: 2,
        shouldPing: false,
        shortLabel: `M${hazard.magnitude.toFixed(1)}`,
      };
    }
    return {
      variant: "normal",
      ...PALETTE_BY_VARIANT.normal,
      severity: 1,
      shouldPing: false,
      shortLabel: `M${hazard.magnitude.toFixed(1)}`,
    };
  }

  if (hazard.kind === "landslide") {
    if (hazard.susceptibilityLevel === "TINGGI") {
      return {
        variant: "siaga",
        ...PALETTE_BY_VARIANT.siaga,
        severity: 3,
        shouldPing: true,
        shortLabel: "Longsor Tinggi",
      };
    }
    if (hazard.susceptibilityLevel === "MENENGAH") {
      return {
        variant: "waspada",
        ...PALETTE_BY_VARIANT.waspada,
        severity: 2,
        shouldPing: false,
        shortLabel: "Longsor Sedang",
      };
    }
    return {
      variant: "normal",
      ...PALETTE_BY_VARIANT.normal,
      severity: 1,
      shouldPing: false,
      shortLabel: "Longsor Rendah",
    };
  }

  // Tsunami advisory: ocean blue for normal/info, escalating edge/severity for warnings.
  if (hazard.advisoryLevel === "AWAS") {
    return {
      variant: "awas",
      ...PALETTE_BY_VARIANT.awas,
      severity: 4,
      shouldPing: true,
      shortLabel: "Tsunami Awas",
    };
  }
  if (hazard.advisoryLevel === "SIAGA") {
    return {
      variant: "siaga",
      ...PALETTE_BY_VARIANT.siaga,
      severity: 3,
      shouldPing: true,
      shortLabel: "Tsunami Siaga",
    };
  }
  if (hazard.advisoryLevel === "WASPADA") {
    return {
      variant: "waspada",
      ...PALETTE_BY_VARIANT.waspada,
      severity: 2,
      shouldPing: false,
      shortLabel: "Tsunami Waspada",
    };
  }
  return {
    variant: "tsunami-info",
    ...PALETTE_BY_VARIANT["tsunami-info"],
    severity: 1,
    shouldPing: false,
    shortLabel: "Pantau Tsunami",
  };
}

export function getReportVisualMeta(): MarkerVisualMeta {
  return {
    variant: "report",
    ...PALETTE_BY_VARIANT.report,
    severity: 1,
    shouldPing: false,
    shortLabel: "Laporan",
  };
}

export type MarkerKind = GeologicalHazard["kind"] | "report";

export function getMarkerIconId(kind: MarkerKind, variant: MarkerColorVariant): string {
  return `geocare-icon-${kind}-${variant}`;
}

function getCategoryGlyphSvg(kind: MarkerKind, strokeColor: string): string {
  switch (kind) {
    case "volcano":
      // Minimalist volcano peak with subtle crater notch
      return `
        <path d="M22 44 L31 24 L34 27 L38 24 L46 44 Z" fill="none" stroke="${strokeColor}" stroke-width="2.5" stroke-linejoin="round" />
        <path d="M31 24 L34 27 L38 24" fill="none" stroke="${strokeColor}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
        <path d="M28 36 L34 33 L40 36" fill="none" stroke="${strokeColor}" stroke-width="2" stroke-linecap="round" opacity="0.7" />
      `;
    case "earthquake":
      // Minimalist seismic wave + epicenter dot
      return `
        <path d="M20 34 H25 L28.5 25 L33 43 L37.5 27 L41 34 H48" fill="none" stroke="${strokeColor}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
      `;
    case "landslide":
      // Minimalist slope fracture + sliding mass
      return `
        <path d="M22 43 L32 25 L36 31 L46 43 Z" fill="none" stroke="${strokeColor}" stroke-width="2.4" stroke-linejoin="round" />
        <path d="M37 24 L44 31" fill="none" stroke="${strokeColor}" stroke-width="2.4" stroke-linecap="round" />
        <circle cx="44" cy="24" r="2.2" fill="${strokeColor}" />
      `;
    case "tsunami":
      // Minimalist ocean wave crest
      return `
        <path d="M21 37 C24 31, 29 25, 36 25 C40 25, 43 28, 42 32 C41 34, 38 35, 36 33 C35 32, 36 30, 38 30" fill="none" stroke="${strokeColor}" stroke-width="2.5" stroke-linecap="round" />
        <path d="M21 42 C25 42, 28 39, 32 39 C36 39, 39 42, 47 42" fill="none" stroke="${strokeColor}" stroke-width="2.4" stroke-linecap="round" />
      `;
    case "report":
      // Minimalist community report pin/check badge
      return `
        <rect x="25" y="23" width="18" height="22" rx="3" fill="none" stroke="${strokeColor}" stroke-width="2.3" />
        <path d="M29 29 H39 M29 34 H39 M29 39 H35" fill="none" stroke="${strokeColor}" stroke-width="2.2" stroke-linecap="round" />
      `;
  }
}

function buildMarkerSvgString(kind: MarkerKind, variant: MarkerColorVariant): string {
  const { bg, border, text } = PALETTE_BY_VARIANT[variant];
  const glyph = getCategoryGlyphSvg(kind, text);

  // 68x68 canvas rendered at pixelRatio=2 (34x34 CSS px) for ultra-crisp Retina rendering.
  // Subtle, proportional drop shadow + clean circular geometric container.
  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="68" height="68" viewBox="0 0 68 68">
      <defs>
        <filter id="s" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="2" stdDeviation="2.2" flood-color="#020617" flood-opacity="0.55" />
        </filter>
      </defs>
      <circle cx="34" cy="34" r="26" fill="${bg}" stroke="${border}" stroke-width="3.5" filter="url(#s)" />
      <circle cx="34" cy="34" r="22.5" fill="none" stroke="${text}" stroke-opacity="0.16" stroke-width="1" />
      ${glyph}
    </svg>
  `.trim();
}

const iconImageDataCache = new Map<string, ImageData>();

function svgToImageData(svg: string): Promise<ImageData | null> {
  return new Promise((resolve) => {
    const img = new Image(68, 68);
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 68;
        canvas.height = 68;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, 68, 68);
        resolve(ctx.getImageData(0, 0, 68, 68));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

export async function ensureMarkerIconsLoaded(map: maplibregl.Map): Promise<void> {
  const kinds: MarkerKind[] = [
    "volcano",
    "earthquake",
    "landslide",
    "tsunami",
    "report",
  ];
  const variants: MarkerColorVariant[] = [
    "normal",
    "waspada",
    "siaga",
    "awas",
    "tsunami-info",
    "report",
  ];

  const tasks: Promise<void>[] = [];

  for (const kind of kinds) {
    for (const variant of variants) {
      // Only register combinations that can actually occur
      if (kind === "report" && variant !== "report") continue;
      if (kind !== "report" && variant === "report") continue;
      if (kind !== "tsunami" && variant === "tsunami-info") continue;

      const id = getMarkerIconId(kind, variant);
      if (map.hasImage(id)) continue;

      const cached = iconImageDataCache.get(id);
      if (cached) {
        map.addImage(id, cached, { pixelRatio: 2 });
        continue;
      }

      const svg = buildMarkerSvgString(kind, variant);
      tasks.push(
        svgToImageData(svg).then((imageData) => {
          if (!imageData) return;
          iconImageDataCache.set(id, imageData);
          if (!map.hasImage(id)) {
            map.addImage(id, imageData, { pixelRatio: 2 });
          }
        })
      );
    }
  }

  await Promise.all(tasks);
}

function formatIsoTime(iso: string): string {
  try {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return iso;
    return date.toLocaleString("id-ID", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}

function createInfoRow(label: string, value: string): HTMLDivElement {
  const row = document.createElement("div");
  row.className = "flex items-baseline justify-between gap-3 text-[12px]";

  const labelEl = document.createElement("span");
  labelEl.className = "text-slate-400 shrink-0";
  labelEl.textContent = label;

  const valueEl = document.createElement("span");
  valueEl.className = "text-slate-100 font-medium text-right";
  valueEl.textContent = value;

  row.appendChild(labelEl);
  row.appendChild(valueEl);
  return row;
}

export function createHazardPopupElement(
  hazard: GeologicalHazard,
  onFocusDetail?: () => void
): HTMLElement {
  const meta = getHazardVisualMeta(hazard);
  const title = getHazardTitle(hazard);
  const badgeText = getHazardStatusBadgeText(hazard);

  const root = document.createElement("div");
  root.className =
    "min-w-[240px] max-w-[290px] rounded-xl bg-[#0B1120] p-3.5 text-slate-100 font-sans";

  const header = document.createElement("div");
  header.className = "mb-2 pr-5";

  const categoryLabel = document.createElement("div");
  categoryLabel.className =
    "mb-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-400";
  categoryLabel.textContent =
    hazard.kind === "volcano"
      ? "Gunung Api"
      : hazard.kind === "earthquake"
        ? "Gempa Bumi"
        : hazard.kind === "landslide"
          ? "Gerakan Tanah"
          : "Peringatan Tsunami";

  const titleEl = document.createElement("h3");
  titleEl.className = "text-[14px] font-bold leading-snug text-slate-50";
  titleEl.textContent = title;

  const badgeEl = document.createElement("span");
  badgeEl.className =
    "mt-1.5 inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold";
  badgeEl.style.backgroundColor = meta.bg;
  badgeEl.style.color = meta.text;
  badgeEl.style.border = `1px solid ${meta.border}`;
  badgeEl.textContent = badgeText;

  header.appendChild(categoryLabel);
  header.appendChild(titleEl);
  header.appendChild(badgeEl);
  root.appendChild(header);

  const details = document.createElement("div");
  details.className = "space-y-1.5 border-t border-slate-800 pt-2.5";

  if (hazard.kind === "volcano") {
    details.appendChild(createInfoRow("Lokasi", hazard.province));
    details.appendChild(
      createInfoRow("Ketinggian", `${hazard.elevationMeters.toLocaleString("id-ID")} mdpl`)
    );
    details.appendChild(createInfoRow("Pembaruan", formatIsoTime(hazard.updatedAt)));
    if (hazard.officialRecommendations[0]) {
      const rec = document.createElement("p");
      rec.className =
        "mt-2 rounded-lg border border-slate-800 bg-slate-900/80 p-2 text-[11.5px] leading-relaxed text-slate-300";
      rec.textContent = hazard.officialRecommendations[0];
      details.appendChild(rec);
    }
  } else if (hazard.kind === "earthquake") {
    details.appendChild(createInfoRow("Magnitudo", `M ${hazard.magnitude.toFixed(1)}`));
    details.appendChild(createInfoRow("Kedalaman", `${hazard.depthKm} km`));
    details.appendChild(createInfoRow("Lokasi", hazard.region));
    details.appendChild(createInfoRow("Waktu", formatIsoTime(hazard.updatedAt)));
    details.appendChild(
      createInfoRow(
        "Potensi Tsunami",
        hazard.tsunamiPotential === "WASPADA_TSUNAMI"
          ? "Waspada Tsunami"
          : "Tidak Berpotensi"
      )
    );
    if (hazard.feltScaleMMI) {
      details.appendChild(createInfoRow("Skala MMI", hazard.feltScaleMMI));
    }
  } else if (hazard.kind === "landslide") {
    details.appendChild(
      createInfoRow("Lokasi", `${hazard.region}, ${hazard.province}`)
    );
    details.appendChild(createInfoRow("Kerentanan", hazard.susceptibilityLevel));
    details.appendChild(createInfoRow("Pembaruan", formatIsoTime(hazard.updatedAt)));
    if (hazard.geologicalCondition) {
      const note = document.createElement("p");
      note.className =
        "mt-2 rounded-lg border border-slate-800 bg-slate-900/80 p-2 text-[11.5px] leading-relaxed text-slate-300";
      note.textContent = hazard.geologicalCondition;
      details.appendChild(note);
    }
  } else {
    details.appendChild(createInfoRow("Status", hazard.advisoryLevel));
    if (hazard.coastalZones.length > 0) {
      details.appendChild(
        createInfoRow("Zona Pesisir", hazard.coastalZones.slice(0, 2).join(", "))
      );
    }
    if (typeof hazard.estimatedWaveMeters === "number") {
      details.appendChild(
        createInfoRow("Estimasi Gelombang", `${hazard.estimatedWaveMeters} m`)
      );
    }
    details.appendChild(createInfoRow("Pembaruan", formatIsoTime(hazard.updatedAt)));
  }

  root.appendChild(details);

  if (onFocusDetail) {
    const actionBtn = document.createElement("button");
    actionBtn.type = "button";
    actionBtn.className =
      "mt-3 w-full rounded-lg border border-emerald-500/40 bg-emerald-950/60 px-3 py-1.5 text-[12px] font-semibold text-emerald-300 transition-colors hover:bg-emerald-900/70";
    actionBtn.textContent = "Lihat Detail di Panel";
    actionBtn.addEventListener("click", onFocusDetail);
    root.appendChild(actionBtn);
  }

  return root;
}

export function createReportPopupElement(report: CommunityReport): HTMLElement {
  const meta = getReportVisualMeta();

  const root = document.createElement("div");
  root.className =
    "min-w-[230px] max-w-[280px] rounded-xl bg-[#0B1120] p-3.5 text-slate-100 font-sans";

  const categoryLabel = document.createElement("div");
  categoryLabel.className =
    "mb-1 text-[10px] font-semibold uppercase tracking-wider text-teal-400";
  categoryLabel.textContent = "Laporan Warga";

  const titleEl = document.createElement("h3");
  titleEl.className = "pr-5 text-[14px] font-bold leading-snug text-slate-50";
  titleEl.textContent = report.title;

  const badgeEl = document.createElement("span");
  badgeEl.className =
    "mt-1.5 inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold";
  badgeEl.style.backgroundColor = meta.bg;
  badgeEl.style.color = meta.text;
  badgeEl.style.border = `1px solid ${meta.border}`;
  badgeEl.textContent = report.category.replace(/_/g, " ");

  root.appendChild(categoryLabel);
  root.appendChild(titleEl);
  root.appendChild(badgeEl);

  const details = document.createElement("div");
  details.className = "mt-2.5 space-y-1.5 border-t border-slate-800 pt-2.5";
  details.appendChild(createInfoRow("Lokasi", report.locationName));
  details.appendChild(createInfoRow("Pelapor", report.reporterUnit));
  details.appendChild(createInfoRow("Waktu", formatIsoTime(report.createdAt)));

  if (report.description) {
    const desc = document.createElement("p");
    desc.className =
      "mt-2 rounded-lg border border-slate-800 bg-slate-900/80 p-2 text-[11.5px] leading-relaxed text-slate-300";
    desc.textContent = report.description;
    details.appendChild(desc);
  }

  root.appendChild(details);
  return root;
}
