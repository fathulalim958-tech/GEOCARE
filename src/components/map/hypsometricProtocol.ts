import maplibregl from "maplibre-gl";

/**
 * Custom MapLibre protocol that fetches real AWS Terrarium DEM elevation tiles
 * (public, CORS-enabled, no API key required), decodes actual pixel elevation in meters:
 *   elevation = (R * 256 + G + B / 256) - 32768
 * and applies smooth hypsometric tinting using the GEoCARE Earth & Elevation palette
 * plus subtle contour-line accents at major elevation thresholds.
 */

export const HYPSOMETRIC_PROTOCOL_NAME = "terrarium-hypsometric";

export const TERRARIUM_DEM_TILE_URL =
  "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";

export const HYPSOMETRIC_TILE_URL = `${HYPSOMETRIC_PROTOCOL_NAME}://{z}/{x}/{y}`;

// Transparent reference overlay (roads, labels, rivers, administrative boundaries)
export const TOPO_REFERENCE_OVERLAY_URL =
  "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}";

export const HYPSOMETRIC_ATTRIBUTION =
  "DEM Elevasi: Mapzen/AWS Terrarium (SRTM, ETOPO1, GMTED) · Batas & Label © Esri";

export interface ElevationStop {
  elevationMeters: number;
  rgb: [number, number, number];
}

export interface ElevationLegendCategory {
  id: string;
  range: string;
  color: string;
  label: string;
  meaning: string;
}

/**
 * Configurable hypsometric elevation color stops (Earth & Elevation palette).
 * Linearly interpolated in RGB space for smooth natural transitions.
 */
export const DEFAULT_ELEVATION_STOPS: ElevationStop[] = [
  { elevationMeters: -3000, rgb: [47, 94, 130] }, // Deep ocean (#2F5E82)
  { elevationMeters: -1, rgb: [73, 127, 165] }, // Shallow coastal water (#497FA5)
  { elevationMeters: 0, rgb: [40, 124, 117] }, // 0–200 mdpl start (#287C75)
  { elevationMeters: 200, rgb: [40, 124, 117] }, // 0–200 mdpl (#287C75)
  { elevationMeters: 500, rgb: [120, 166, 107] }, // 200–500 mdpl (#78A66B)
  { elevationMeters: 1000, rgb: [182, 165, 104] }, // 500–1.000 mdpl (#B6A568)
  { elevationMeters: 2000, rgb: [185, 120, 79] }, // 1.000–2.000 mdpl (#B9784F)
  { elevationMeters: 3000, rgb: [121, 91, 85] }, // > 2.000 mdpl (#795B55)
  { elevationMeters: 4500, rgb: [104, 78, 74] }, // High volcanic summit (#684E4A)
];

export const ELEVATION_LEGEND_CATEGORIES: ElevationLegendCategory[] = [
  {
    id: "water",
    range: "≤ 0 mdpl",
    color: "#497FA5",
    label: "Perairan",
    meaning: "Laut, selat, dan perairan pesisir",
  },
  {
    id: "lowland",
    range: "0 – 200 mdpl",
    color: "#287C75",
    label: "Dataran Rendah",
    meaning: "Pesisir, muara sungai, & lembah rendah",
  },
  {
    id: "foothill",
    range: "200 – 500 mdpl",
    color: "#78A66B",
    label: "Perbukitan Rendah",
    meaning: "Lereng bawah & area permukiman luas",
  },
  {
    id: "upland",
    range: "500 – 1.000 mdpl",
    color: "#B6A568",
    label: "Dataran Tinggi",
    meaning: "Perbukitan sedang & lereng tengah gunung",
  },
  {
    id: "montane",
    range: "1.000 – 2.000 mdpl",
    color: "#B9784F",
    label: "Pegunungan",
    meaning: "Lereng curam & zona vulkanik aktif",
  },
  {
    id: "alpine",
    range: "> 2.000 mdpl",
    color: "#795B55",
    label: "Puncak Tinggi",
    meaning: "Punggungan tinggi & area kawah gunung api",
  },
];

// Major elevation contour thresholds (in meters)
const CONTOUR_THRESHOLDS = [200, 500, 1000, 2000, 3000];

function sampleElevationColor(
  elevation: number,
  stops: ElevationStop[]
): [number, number, number] {
  if (elevation <= stops[0].elevationMeters) {
    return stops[0].rgb;
  }
  const last = stops[stops.length - 1];
  if (elevation >= last.elevationMeters) {
    return last.rgb;
  }

  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (elevation >= a.elevationMeters && elevation <= b.elevationMeters) {
      const span = b.elevationMeters - a.elevationMeters;
      const t = span === 0 ? 0 : (elevation - a.elevationMeters) / span;
      return [
        Math.round(a.rgb[0] + (b.rgb[0] - a.rgb[0]) * t),
        Math.round(a.rgb[1] + (b.rgb[1] - a.rgb[1]) * t),
        Math.round(a.rgb[2] + (b.rgb[2] - a.rgb[2]) * t),
      ];
    }
  }
  return last.rgb;
}

function getContourBand(elevation: number): number {
  if (elevation < 0) return -1;
  let band = 0;
  for (let i = 0; i < CONTOUR_THRESHOLDS.length; i++) {
    if (elevation >= CONTOUR_THRESHOLDS[i]) {
      band = i + 1;
    }
  }
  return band;
}

let isProtocolRegistered = false;

export function ensureHypsometricProtocolRegistered(
  stops: ElevationStop[] = DEFAULT_ELEVATION_STOPS
): void {
  if (typeof window === "undefined" || isProtocolRegistered) return;

  maplibregl.addProtocol(
    HYPSOMETRIC_PROTOCOL_NAME,
    async (params, abortController) => {
      const match = params.url.match(
        new RegExp(`^${HYPSOMETRIC_PROTOCOL_NAME}://(\\d+)/(\\d+)/(\\d+)`)
      );
      if (!match) {
        throw new Error(`Invalid hypsometric tile URL: ${params.url}`);
      }

      const [, z, x, y] = match;
      const demUrl = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;

      const response = await fetch(demUrl, { signal: abortController.signal });
      if (!response.ok) {
        throw new Error(`DEM tile fetch failed: ${response.status}`);
      }

      const blob = await response.blob();
      const bitmap = await createImageBitmap(blob);

      const width = bitmap.width;
      const height = bitmap.height;

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) {
        bitmap.close();
        throw new Error("Could not acquire 2D canvas context");
      }

      ctx.drawImage(bitmap, 0, 0);
      bitmap.close();

      const imgData = ctx.getImageData(0, 0, width, height);
      const pixels = imgData.data;

      // Pre-decode elevation grid so we can draw crisp 1px contour cues
      const elevGrid = new Float32Array(width * height);
      const bandGrid = new Int8Array(width * height);

      for (let i = 0; i < width * height; i++) {
        const p = i * 4;
        const r = pixels[p];
        const g = pixels[p + 1];
        const b = pixels[p + 2];
        const elev = r * 256 + g + b / 256 - 32768;
        elevGrid[i] = elev;
        bandGrid[i] = getContourBand(elev);
      }

      for (let py = 0; py < height; py++) {
        for (let px = 0; px < width; px++) {
          const idx = py * width + px;
          const elev = elevGrid[idx];
          const p = idx * 4;

          let [tr, tg, tb] = sampleElevationColor(elev, stops);

          // Subtle coastline crisp edge (0 m crossing)
          const band = bandGrid[idx];
          let isContour = false;
          if (px + 1 < width && bandGrid[idx + 1] !== band) {
            isContour = true;
          } else if (py + 1 < height && bandGrid[idx + width] !== band) {
            isContour = true;
          }

          if (isContour) {
            // Subtle dark sepia contour line for strong readability without harsh clutter
            tr = Math.round(tr * 0.72);
            tg = Math.round(tg * 0.72);
            tb = Math.round(tb * 0.72);
          }

          pixels[p] = tr;
          pixels[p + 1] = tg;
          pixels[p + 2] = tb;
          pixels[p + 3] = 255;
        }
      }

      ctx.putImageData(imgData, 0, 0);

      const outBlob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((res) => {
          if (res) resolve(res);
          else reject(new Error("Failed to encode hypsometric tile"));
        }, "image/png");
      });

      const arrayBuffer = await outBlob.arrayBuffer();
      return { data: arrayBuffer };
    }
  );

  isProtocolRegistered = true;
}
