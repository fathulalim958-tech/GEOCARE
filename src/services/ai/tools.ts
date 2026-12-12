import { z } from "zod";
import {
  assessNearestHazard,
  getHazardRadiusKm,
  getHazardStatusBadgeText,
  getHazardTitle,
  isWithinIndonesiaMapBounds,
} from "@/lib/geo";
import { retrieveKnowledge } from "@/services/ai/knowledgeBase";
import { magmaService } from "@/services/magma/client";
import { communityReportStore } from "@/services/reports/store";
import type {
  CommunityReport,
  Coordinates,
  CopilotChartData,
  CopilotMapAction,
  CopilotTableData,
  GeologicalHazard,
  GeologyApiResponse,
  VolcanoHazard,
} from "@/types/geology";

export interface ToolExecutionContext {
  geology: GeologyApiResponse;
  allHazards: GeologicalHazard[];
  reports: CommunityReport[];
  userCoordinates?: Coordinates | null;
  collectedTables: CopilotTableData[];
  collectedCharts: CopilotChartData[];
  collectedMapActions: CopilotMapAction[];
  collectedSources: Set<string>;
}

const VOLCANO_LEVEL_MAP: Record<string, number> = {
  normal: 1,
  i: 1,
  "1": 1,
  waspada: 2,
  ii: 2,
  "2": 2,
  siaga: 3,
  iii: 3,
  "3": 3,
  awas: 4,
  iv: 4,
  "4": 4,
};

export const AI_TOOL_DEFINITIONS = [
  {
    type: "function" as const,
    function: {
      name: "get_site_overview",
      description:
        "Ambil ringkasan statistik data bencana geologi aktif di seluruh website GEoCARE (jumlah gunung api per level, gempa, gerakan tanah, tsunami, laporan warga, dan status cache/live).",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "get_volcano_status",
      description:
        "Ambil daftar gunung api Indonesia dari data MAGMA berdasarkan status (AWAS, SIAGA, WASPADA, NORMAL) atau provinsi.",
      parameters: {
        type: "object",
        properties: {
          status: {
            type: "string",
            description: "Opsional: AWAS, SIAGA, WASPADA, atau NORMAL.",
          },
          province: {
            type: "string",
            description: "Opsional: filter nama provinsi, misal Jawa Tengah.",
          },
          includeChart: {
            type: "boolean",
            description: "Sertakan grafik distribusi status gunung api.",
          },
        },
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "get_volcano_detail",
      description:
        "Ambil rincian laporan harian terbaru sebuah gunung api tertentu (pengamatan visual, kegempaan, radius bahaya, pos pengamatan, rekomendasi resmi).",
      parameters: {
        type: "object",
        properties: {
          name: {
            type: "string",
            description: "Nama gunung api, misal Semeru, Merapi, Slamet, Krakatau.",
          },
        },
        required: ["name"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "get_latest_earthquakes",
      description:
        "Ambil daftar gempa bumi terbaru dari data aktif GEoCARE/MAGMA, opsional filter wilayah atau magnitudo minimum.",
      parameters: {
        type: "object",
        properties: {
          region: {
            type: "string",
            description: "Opsional: kata kunci wilayah, misal Sulawesi, Jawa, NTT.",
          },
          minMagnitude: {
            type: "number",
            description: "Opsional: magnitudo minimum.",
          },
          limit: {
            type: "number",
            description: "Maksimum jumlah baris (default 6).",
          },
        },
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "get_landslide_info",
      description:
        "Ambil daftar zona kerentanan gerakan tanah / longsor dari data aktif.",
      parameters: {
        type: "object",
        properties: {
          province: { type: "string", description: "Opsional: filter provinsi/wilayah." },
          level: {
            type: "string",
            description: "Opsional: RENDAH, MENENGAH, atau TINGGI.",
          },
        },
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "get_tsunami_info",
      description: "Ambil status pemantauan atau peringatan tsunami aktif.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "get_community_reports",
      description:
        "Cari laporan warga / relawan yang masuk di tab Respons Warga GEoCARE.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "Opsional: kata kunci lokasi atau topik laporan.",
          },
        },
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "analyze_location_risk",
      description:
        "Analisis risiko bahaya geologi di sekitar koordinat GPS/lokasi peta pengguna menggunakan jarak Haversine dan data KRB PVMBG jika tersedia.",
      parameters: {
        type: "object",
        properties: {
          latitude: { type: "number" },
          longitude: { type: "number" },
        },
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "search_knowledge_base",
      description:
        "Cari pedoman resmi mitigasi bencana, penjelasan tingkat aktivitas PVMBG, KRB, istilah geologi, atau panduan fitur GEoCARE dari Basis Pengetahuan (RAG).",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Pertanyaan atau kata kunci edukasi/mitigasi." },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "control_map",
      description:
        "Kirim perintah terstruktur yang aman ke peta MapLibre GEoCARE untuk memfilter marker, memfokuskan lokasi/gunung, mengubah layer (area bahaya, 3D, peta dasar), membuka detail kejadian, atau mereset filter.",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: [
              "FOCUS_LOCATION",
              "FILTER_MARKERS",
              "TOGGLE_MAP_LAYER",
              "SHOW_EVENT_DETAILS",
              "RESET_MAP_FILTER",
            ],
          },
          targetName: {
            type: "string",
            description: "Nama gunung/kejadian untuk FOCUS_LOCATION atau SHOW_EVENT_DETAILS.",
          },
          category: {
            type: "string",
            enum: ["ALL", "VOLCANO", "EARTHQUAKE", "LANDSLIDE", "REPORT"],
            description: "Untuk FILTER_MARKERS.",
          },
          status: {
            type: "string",
            enum: ["AWAS", "SIAGA", "WASPADA", "NORMAL"],
            description: "Opsional untuk FILTER_MARKERS gunung api.",
          },
          layer: {
            type: "string",
            enum: ["hazard_zones", "3d", "basemap", "wms"],
            description: "Untuk TOGGLE_MAP_LAYER.",
          },
          enabled: {
            type: "boolean",
            description: "Untuk TOGGLE_MAP_LAYER.",
          },
        },
        required: ["action"],
      },
    },
  },
];

export function findVolcanoByName(
  volcanoes: VolcanoHazard[],
  rawName: string
): VolcanoHazard | undefined {
  const normalized = rawName
    .toLowerCase()
    .replace(/\b(gunung|api|g\.|gn\.|mount|mt\.)\b/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .trim();
  if (!normalized) return undefined;

  const exact = volcanoes.find((v) => {
    const vn = v.name
      .toLowerCase()
      .replace(/\b(gunung|api|g\.|gn\.)\b/g, " ")
      .replace(/[^a-z0-9\s]/g, " ")
      .trim();
    return vn === normalized || vn.includes(normalized) || normalized.includes(vn);
  });
  if (exact) return exact;

  const tokens = normalized.split(/\s+/).filter((t) => t.length >= 3);
  if (tokens.length === 0) return undefined;
  return volcanoes.find((v) => {
    const vn = v.name.toLowerCase();
    return tokens.every((t) => vn.includes(t));
  });
}

function buildVolcanoDistributionChart(
  volcanoes: VolcanoHazard[]
): CopilotChartData {
  const count = (lvl: 1 | 2 | 3 | 4) =>
    volcanoes.filter((v) => v.level === lvl).length;
  return {
    title: "Distribusi Status Gunung Api Indonesia",
    unit: "gunung",
    bars: [
      { label: "Level IV (Awas)", value: count(4), color: "#EF4444" },
      { label: "Level III (Siaga)", value: count(3), color: "#F97316" },
      { label: "Level II (Waspada)", value: count(2), color: "#EAB308" },
      { label: "Level I (Normal)", value: count(1), color: "#22C55E" },
    ],
  };
}

export async function executeAiTool(
  name: string,
  rawArgs: unknown,
  ctx: ToolExecutionContext
): Promise<unknown> {
  const args =
    rawArgs && typeof rawArgs === "object"
      ? (rawArgs as Record<string, unknown>)
      : {};

  switch (name) {
    case "get_site_overview": {
      ctx.collectedSources.add("MAGMA Indonesia (PVMBG)");
      const { geology, reports } = ctx;
      const chart = buildVolcanoDistributionChart(geology.volcanoes);
      ctx.collectedCharts.push(chart);
      return {
        source: geology.meta.attributionSource,
        dataMode: geology.meta.dataSourceMode,
        cacheHit: geology.meta.cacheHit,
        fetchedAt: geology.meta.fetchedAt,
        counts: {
          volcanoesTotal: geology.volcanoes.length,
          volcanoAwas: geology.volcanoes.filter((v) => v.level === 4).length,
          volcanoSiaga: geology.volcanoes.filter((v) => v.level === 3).length,
          volcanoWaspada: geology.volcanoes.filter((v) => v.level === 2).length,
          volcanoNormal: geology.volcanoes.filter((v) => v.level === 1).length,
          earthquakes: geology.earthquakes.length,
          landslides: geology.landslides.length,
          tsunamis: geology.tsunamis.length,
          communityReports: reports.length,
        },
      };
    }

    case "get_volcano_status": {
      ctx.collectedSources.add("MAGMA Indonesia (PVMBG)");
      const statusStr =
        typeof args.status === "string" ? args.status.toLowerCase().trim() : "";
      const provStr =
        typeof args.province === "string"
          ? args.province.toLowerCase().trim()
          : "";
      const targetLevel = statusStr ? VOLCANO_LEVEL_MAP[statusStr] : undefined;

      let list = ctx.geology.volcanoes;
      if (targetLevel) list = list.filter((v) => v.level === targetLevel);
      if (provStr)
        list = list.filter((v) => v.province.toLowerCase().includes(provStr));

      if (args.includeChart || !statusStr) {
        ctx.collectedCharts.push(
          buildVolcanoDistributionChart(ctx.geology.volcanoes)
        );
      }

      if (list.length > 0 && list.length <= 15) {
        ctx.collectedTables.push({
          title: targetLevel
            ? `Daftar Gunung Api Level ${targetLevel}`
            : "Status Gunung Api Aktif",
          columns: ["Gunung Api", "Provinsi", "Status", "Radius"],
          rows: list.slice(0, 10).map((v) => [
            v.name,
            v.province,
            v.statusLabel.replace("Level ", "Lv. "),
            `${v.exclusionRadiusKm} km`,
          ]),
        });
      }

      return {
        fetchedAt: ctx.geology.meta.fetchedAt,
        totalMatched: list.length,
        volcanoes: list.slice(0, 15).map((v) => ({
          id: v.id,
          name: v.name,
          province: v.province,
          level: v.level,
          statusLabel: v.statusLabel,
          exclusionRadiusKm: v.exclusionRadiusKm,
          updatedAt: v.updatedAt,
        })),
      };
    }

    case "get_volcano_detail": {
      ctx.collectedSources.add("MAGMA Indonesia (PVMBG)");
      const queryName = typeof args.name === "string" ? args.name : "";
      const v = findVolcanoByName(ctx.geology.volcanoes, queryName);
      if (!v) {
        return {
          found: false,
          message: `Gunung api "${queryName}" tidak ditemukan dalam data aktif MAGMA saat ini.`,
        };
      }
      return {
        found: true,
        id: v.id,
        name: v.name,
        province: v.province,
        elevationMeters: v.elevationMeters,
        level: v.level,
        statusLabel: v.statusLabel,
        exclusionRadiusKm: v.exclusionRadiusKm,
        sectoralWarning: v.sectoralWarning ?? null,
        observerPost: v.observerPost,
        visualObservation: v.visualObservation,
        seismicSummary: v.seismicSummary,
        officialRecommendations: v.officialRecommendations,
        updatedAt: v.updatedAt,
        isReportAvailable: v.isReportAvailable !== false,
      };
    }

    case "get_latest_earthquakes": {
      ctx.collectedSources.add("MAGMA Indonesia / BMKG");
      const regionStr =
        typeof args.region === "string" ? args.region.toLowerCase().trim() : "";
      const minMag =
        typeof args.minMagnitude === "number" ? args.minMagnitude : 0;
      const limit =
        typeof args.limit === "number"
          ? Math.max(1, Math.min(10, Math.round(args.limit)))
          : 6;

      let list = ctx.geology.earthquakes;
      if (regionStr) {
        list = list.filter(
          (q) =>
            q.region.toLowerCase().includes(regionStr) ||
            q.title.toLowerCase().includes(regionStr)
        );
      }
      if (minMag > 0) list = list.filter((q) => q.magnitude >= minMag);

      if (list.length > 0) {
        ctx.collectedTables.push({
          title: regionStr
            ? `Gempa Bumi di Sekitar ${args.region}`
            : "Kejadian Gempa Bumi Terbaru",
          columns: ["Lokasi", "Mag", "Kedalaman", "Tsunami"],
          rows: list.slice(0, limit).map((q) => [
            q.title,
            `M${q.magnitude.toFixed(1)}`,
            `${q.depthKm} km`,
            q.tsunamiPotential === "WASPADA_TSUNAMI" ? "Waspada" : "Tidak",
          ]),
        });
      }

      return {
        fetchedAt: ctx.geology.meta.fetchedAt,
        totalMatched: list.length,
        earthquakes: list.slice(0, limit).map((q) => ({
          id: q.id,
          title: q.title,
          region: q.region,
          magnitude: q.magnitude,
          depthKm: q.depthKm,
          feltScaleMMI: q.feltScaleMMI,
          tsunamiPotential: q.tsunamiPotential,
          updatedAt: q.updatedAt,
        })),
      };
    }

    case "get_landslide_info": {
      ctx.collectedSources.add("MAGMA Indonesia (PVMBG)");
      const provStr =
        typeof args.province === "string"
          ? args.province.toLowerCase().trim()
          : "";
      const lvlStr =
        typeof args.level === "string" ? args.level.toUpperCase().trim() : "";

      let list = ctx.geology.landslides;
      if (provStr) {
        list = list.filter(
          (l) =>
            l.province.toLowerCase().includes(provStr) ||
            l.region.toLowerCase().includes(provStr) ||
            l.title.toLowerCase().includes(provStr)
        );
      }
      if (lvlStr) {
        list = list.filter((l) => l.susceptibilityLevel === lvlStr);
      }

      if (list.length > 0) {
        ctx.collectedTables.push({
          title: "Zona Kerentanan Gerakan Tanah",
          columns: ["Lokasi", "Provinsi", "Kerentanan"],
          rows: list.slice(0, 6).map((l) => [
            l.title,
            l.province,
            l.susceptibilityLevel,
          ]),
        });
      }

      return {
        fetchedAt: ctx.geology.meta.fetchedAt,
        totalMatched: list.length,
        landslides: list.slice(0, 8).map((l) => ({
          id: l.id,
          title: l.title,
          region: l.region,
          province: l.province,
          susceptibilityLevel: l.susceptibilityLevel,
          rainfallTrigger: l.rainfallTrigger,
          updatedAt: l.updatedAt,
        })),
      };
    }

    case "get_tsunami_info": {
      ctx.collectedSources.add("MAGMA Indonesia / BMKG");
      return {
        fetchedAt: ctx.geology.meta.fetchedAt,
        totalActive: ctx.geology.tsunamis.length,
        tsunamis: ctx.geology.tsunamis.map((t) => ({
          id: t.id,
          title: t.title,
          advisoryLevel: t.advisoryLevel,
          coastalZones: t.coastalZones,
          estimatedWaveMeters: t.estimatedWaveMeters ?? null,
          updatedAt: t.updatedAt,
        })),
      };
    }

    case "get_community_reports": {
      ctx.collectedSources.add("Respons Warga GEoCARE");
      const q = typeof args.query === "string" ? args.query.toLowerCase().trim() : "";
      const list = q
        ? ctx.reports.filter((r) =>
            `${r.title} ${r.locationName} ${r.description} ${r.category}`
              .toLowerCase()
              .includes(q)
          )
        : ctx.reports;

      return {
        totalMatched: list.length,
        reports: list.slice(0, 6).map((r) => ({
          id: r.id,
          title: r.title,
          category: r.category,
          locationName: r.locationName,
          reporterUnit: r.reporterUnit,
          description: r.description,
          createdAt: r.createdAt,
          isSimulatedExample: Boolean(r.isSimulatedExample),
        })),
      };
    }

    case "analyze_location_risk": {
      const lat =
        typeof args.latitude === "number"
          ? args.latitude
          : ctx.userCoordinates?.latitude;
      const lng =
        typeof args.longitude === "number"
          ? args.longitude
          : ctx.userCoordinates?.longitude;

      if (typeof lat !== "number" || typeof lng !== "number") {
        return {
          available: false,
          message:
            "Koordinat lokasi pengguna belum diaktifkan. Sarankan pengguna menekan tombol Cek GPS atau Klik Peta.",
        };
      }
      if (!isWithinIndonesiaMapBounds({ latitude: lat, longitude: lng })) {
        return {
          available: false,
          message: "Koordinat berada di luar cakupan peta Indonesia.",
        };
      }

      ctx.collectedSources.add("MAGMA Indonesia (PVMBG)");
      const coords = { latitude: lat, longitude: lng };
      const nearest = assessNearestHazard(coords, ctx.allHazards);
      let krb: Awaited<ReturnType<typeof magmaService.getLocationAwareness>> | null =
        null;
      try {
        krb = await magmaService.getLocationAwareness(
          coords.latitude,
          coords.longitude
        );
      } catch {
        krb = null;
      }

      return {
        available: true,
        coordinates: coords,
        region: krb
          ? [krb.kabKota, krb.provinsi].filter(Boolean).join(", ") || null
          : null,
        nearestHazard: nearest
          ? {
              title: getHazardTitle(nearest.hazard),
              kind: nearest.hazard.kind,
              status: getHazardStatusBadgeText(nearest.hazard),
              distanceKm: nearest.distanceKm,
              radiusKm: getHazardRadiusKm(nearest.hazard),
              safetyBand: nearest.safetyBand,
            }
          : null,
        officialKrb: krb
          ? {
              volcanoKrb: krb.volcanoKrb,
              groundMovementZone: krb.groundMovementZone,
              earthquakeKrb: krb.earthquakeKrb,
              tsunamiKrb: krb.tsunamiKrb,
              upstreamStatus: krb.upstreamStatus,
            }
          : null,
        note: "Jarak Haversine bukan jaminan aman/bahaya mutlak; tetap patuhi peringatan dan peta KRB resmi PVMBG/BMKG.",
      };
    }

    case "search_knowledge_base": {
      const q = typeof args.query === "string" ? args.query : "";
      const docs = retrieveKnowledge(q, 3);
      for (const d of docs) {
        ctx.collectedSources.add(d.source);
      }
      return {
        results: docs.map((d) => ({
          title: d.title,
          source: d.source,
          content: d.content,
        })),
      };
    }

    case "control_map": {
      const ActionSchema = z.object({
        action: z.enum([
          "FOCUS_LOCATION",
          "FILTER_MARKERS",
          "TOGGLE_MAP_LAYER",
          "SHOW_EVENT_DETAILS",
          "RESET_MAP_FILTER",
        ]),
        targetName: z.string().optional(),
        category: z
          .enum(["ALL", "VOLCANO", "EARTHQUAKE", "LANDSLIDE", "REPORT"])
          .optional(),
        status: z.enum(["AWAS", "SIAGA", "WASPADA", "NORMAL"]).optional(),
        layer: z.enum(["hazard_zones", "3d", "basemap", "wms"]).optional(),
        enabled: z.boolean().optional(),
      });

      const parsed = ActionSchema.safeParse(args);
      if (!parsed.success) {
        return { ok: false, message: "Parameter aksi peta tidak valid." };
      }
      const p = parsed.data;

      if (p.action === "RESET_MAP_FILTER") {
        ctx.collectedMapActions.push({ action: "RESET_MAP_FILTER" });
        return { ok: true, applied: "RESET_MAP_FILTER" };
      }

      if (p.action === "FILTER_MARKERS") {
        ctx.collectedMapActions.push({
          action: "FILTER_MARKERS",
          payload: {
            category: p.category ?? "ALL",
            status: p.status,
          },
        });
        return { ok: true, applied: "FILTER_MARKERS", category: p.category ?? "ALL", status: p.status };
      }

      if (p.action === "TOGGLE_MAP_LAYER" && p.layer) {
        ctx.collectedMapActions.push({
          action: "TOGGLE_MAP_LAYER",
          payload: {
            layer: p.layer,
            enabled: p.enabled ?? true,
          },
        });
        return { ok: true, applied: "TOGGLE_MAP_LAYER", layer: p.layer, enabled: p.enabled ?? true };
      }

      if (
        (p.action === "FOCUS_LOCATION" || p.action === "SHOW_EVENT_DETAILS") &&
        p.targetName
      ) {
        const vol = findVolcanoByName(ctx.geology.volcanoes, p.targetName);
        const match =
          vol ??
          ctx.allHazards.find((h) =>
            getHazardTitle(h).toLowerCase().includes(p.targetName!.toLowerCase())
          );
        if (!match) {
          return {
            ok: false,
            message: `Lokasi "${p.targetName}" tidak ditemukan di data peta GEoCARE.`,
          };
        }
        if (p.action === "FOCUS_LOCATION") {
          ctx.collectedMapActions.push({
            action: "FOCUS_LOCATION",
            payload: {
              label: getHazardTitle(match),
              latitude: match.coordinates.latitude,
              longitude: match.coordinates.longitude,
              zoom: match.kind === "volcano" ? 10.5 : 9,
              hazardId: match.id,
            },
          });
        } else {
          ctx.collectedMapActions.push({
            action: "SHOW_EVENT_DETAILS",
            payload: {
              hazardId: match.id,
              label: getHazardTitle(match),
            },
          });
        }
        return { ok: true, applied: p.action, target: getHazardTitle(match) };
      }

      return { ok: false, message: "Aksi peta tidak lengkap." };
    }

    default:
      return { error: `Tool "${name}" tidak dikenali.` };
  }
}

export function createToolContext(
  geology: GeologyApiResponse,
  userCoordinates?: Coordinates | null
): ToolExecutionContext {
  const allHazards: GeologicalHazard[] = [
    ...geology.volcanoes,
    ...geology.earthquakes,
    ...geology.landslides,
    ...geology.tsunamis,
  ];
  return {
    geology,
    allHazards,
    reports: communityReportStore.list(),
    userCoordinates,
    collectedTables: [],
    collectedCharts: [],
    collectedMapActions: [],
    collectedSources: new Set<string>(),
  };
}
