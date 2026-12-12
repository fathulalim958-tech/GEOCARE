import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { calculateHaversineKm, getHazardTitle } from "@/lib/geo";
import { magmaService } from "@/services/magma/client";

const OBJECT_TYPES = [
  "permukiman",
  "sekolah",
  "rumah_sakit",
  "puskesmas",
  "jalan",
  "tempat_evakuasi",
] as const;

type ObjectTypeId = (typeof OBJECT_TYPES)[number];

const HAZARD_SUBTYPES = ["awan_panas", "lava", "lahar", "hujan_abu"] as const;

const DIRECTION_SECTORS = [
  "ALL",
  "N",
  "NE",
  "E",
  "SE",
  "S",
  "SW",
  "W",
  "NW",
] as const;

export type DirectionSectorId = (typeof DIRECTION_SECTORS)[number];
type CompassSectorId = Exclude<DirectionSectorId, "ALL">;

const DIRECTION_LABELS: Record<DirectionSectorId, string> = {
  ALL: "Semua Arah",
  N: "Utara",
  NE: "Timur Laut",
  E: "Timur",
  SE: "Tenggara",
  S: "Selatan",
  SW: "Barat Daya",
  W: "Barat",
  NW: "Barat Laut",
};

const COMPASS_ORDER: CompassSectorId[] = [
  "N",
  "NE",
  "E",
  "SE",
  "S",
  "SW",
  "W",
  "NW",
];

const AnalyzeRequestSchema = z.object({
  hazardType: z.enum(["volcano", "earthquake", "tsunami", "landslide"]),
  hazardId: z.string().trim().min(1).max(100),
  scenario: z
    .enum(["official_radius", "eruption_buffer", "custom", "reference"])
    .optional()
    .default("official_radius"),
  searchRadiusKm: z.coerce.number().min(1).max(20).optional(),
  directionSector: z.enum(DIRECTION_SECTORS).optional().default("ALL"),
  selectedHazardTypes: z.array(z.enum(HAZARD_SUBTYPES)).optional(),
  selectedObjects: z.array(z.enum(OBJECT_TYPES)).optional(),
});

export interface SimulatorFacility {
  id: string;
  name: string;
  category:
    | "Permukiman"
    | "Sekolah"
    | "Rumah Sakit"
    | "Puskesmas / Klinik"
    | "Jalan Utama"
    | "Tempat Evakuasi"
    | "Fasilitas Publik";
  latitude: number;
  longitude: number;
  distanceKm: number;
  bearingDeg: number;
  directionSector: CompassSectorId;
  directionLabel: string;
  inExclusionZone: boolean;
  inSelectedSector: boolean;
}

function calculateBearingDeg(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number
): number {
  const rad = Math.PI / 180;
  const phi1 = fromLat * rad;
  const phi2 = toLat * rad;
  const dLambda = (toLng - fromLng) * rad;
  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  const deg = (Math.atan2(y, x) * 180) / Math.PI;
  return Math.round((deg + 360) % 360);
}

function bearingToSector(bearingDeg: number): CompassSectorId {
  const idx = Math.round(((bearingDeg % 360) + 360) / 45) % 8;
  return COMPASS_ORDER[idx];
}

const OBJECT_OVERPASS_SELECTORS: Record<ObjectTypeId, string[]> = {
  permukiman: ['node["place"~"village|hamlet|suburb"]'],
  sekolah: ['node["amenity"="school"]'],
  rumah_sakit: ['node["amenity"="hospital"]'],
  puskesmas: ['node["amenity"~"clinic|doctors"]'],
  jalan: ['way["highway"~"primary|secondary"]'],
  tempat_evakuasi: ['node["emergency"="assembly_point"]', 'node["amenity"="shelter"]'],
};

async function fetchRealOsmObjects(
  lat: number,
  lng: number,
  radiusKm: number,
  exclusionRadiusKm: number,
  selectedObjects: ObjectTypeId[]
): Promise<{
  facilities: SimulatorFacility[];
  status: "AVAILABLE" | "UNAVAILABLE";
}> {
  if (selectedObjects.length === 0) {
    return { facilities: [], status: "AVAILABLE" };
  }

  const radiusMeters = Math.min(Math.max(Math.round(radiusKm * 1000), 1000), 15000);
  const clauses = selectedObjects
    .flatMap((obj) => OBJECT_OVERPASS_SELECTORS[obj] ?? [])
    .map((sel) => `${sel}(around:${radiusMeters},${lat.toFixed(4)},${lng.toFixed(4)});`);

  const query = `[out:json][timeout:6];(${clauses.join("")});out center 30;`;

  try {
    const res = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "GEoCARE-MAGMA-Simulator/2.0",
      },
      body: `data=${encodeURIComponent(query)}`,
      signal: AbortSignal.timeout(7000),
    });

    if (!res.ok) {
      return { facilities: [], status: "UNAVAILABLE" };
    }

    const json = (await res.json()) as {
      elements?: {
        id: number;
        lat?: number;
        lon?: number;
        center?: { lat: number; lon: number };
        tags?: Record<string, string | undefined>;
      }[];
    };

    const facilities: SimulatorFacility[] = [];
    for (const el of json.elements ?? []) {
      const eLat = el.lat ?? el.center?.lat;
      const eLon = el.lon ?? el.center?.lon;
      if (typeof eLat !== "number" || typeof eLon !== "number") continue;

      const tags = el.tags ?? {};
      const name = tags.name?.trim();
      if (!name) continue;

      let category: SimulatorFacility["category"] = "Fasilitas Publik";
      if (tags.place) category = "Permukiman";
      else if (tags.amenity === "school") category = "Sekolah";
      else if (tags.amenity === "hospital") category = "Rumah Sakit";
      else if (tags.amenity === "clinic" || tags.amenity === "doctors")
        category = "Puskesmas / Klinik";
      else if (tags.highway) category = "Jalan Utama";
      else if (tags.emergency === "assembly_point" || tags.amenity === "shelter")
        category = "Tempat Evakuasi";

      const distKm = calculateHaversineKm(
        { latitude: lat, longitude: lng },
        { latitude: eLat, longitude: eLon }
      );
      const bearingDeg = calculateBearingDeg(lat, lng, eLat, eLon);
      const dirSector = bearingToSector(bearingDeg);

      facilities.push({
        id: `osm-${el.id}`,
        name,
        category,
        latitude: Number(eLat.toFixed(5)),
        longitude: Number(eLon.toFixed(5)),
        distanceKm: distKm,
        bearingDeg,
        directionSector: dirSector,
        directionLabel: DIRECTION_LABELS[dirSector],
        inExclusionZone: distKm <= exclusionRadiusKm,
        inSelectedSector: false,
      });
    }

    facilities.sort((a, b) => a.distanceKm - b.distanceKm);
    return { facilities: facilities.slice(0, 45), status: "AVAILABLE" };
  } catch {
    return { facilities: [], status: "UNAVAILABLE" };
  }
}

function extractVolcanoHazardTypes(
  text: string,
  requested?: readonly string[]
): string[] {
  const lower = text.toLowerCase();
  const candidates: { id: string; label: string; match: boolean }[] = [
    {
      id: "awan_panas",
      label: "Awan Panas",
      match: lower.includes("awan panas"),
    },
    {
      id: "lava",
      label: "Aliran / Guguran Lava",
      match: lower.includes("lava") || lower.includes("guguran"),
    },
    {
      id: "lahar",
      label: "Banjir Lahar",
      match: lower.includes("lahar"),
    },
    {
      id: "hujan_abu",
      label: "Hujan Abu Vulkanik",
      match: lower.includes("abu"),
    },
  ];

  return candidates
    .filter((c) => c.match && (!requested || requested.length === 0 || requested.includes(c.id)))
    .map((c) => c.label);
}

export async function POST(request: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Payload JSON tidak valid." },
      { status: 400 }
    );
  }

  const parsed = AnalyzeRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Parameter simulasi tidak valid.",
        issues: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  try {
    const geology = await magmaService.getCombinedGeology();
    const {
      hazardType,
      hazardId,
      scenario,
      searchRadiusKm,
      directionSector,
      selectedHazardTypes,
      selectedObjects,
    } = parsed.data;

    if (hazardType === "volcano") {
      const volcano = geology.volcanoes.find((v) => v.id === hazardId);
      if (!volcano) {
        return NextResponse.json(
          { error: "Data gunung api yang dipilih tidak ditemukan." },
          { status: 404 }
        );
      }

      const exclusionRadiusKm = Math.max(volcano.exclusionRadiusKm || 0, 0);
      const analysisRadiusKm =
        scenario === "custom" && typeof searchRadiusKm === "number"
          ? Number(searchRadiusKm.toFixed(1))
          : scenario === "eruption_buffer"
            ? Number(Math.max(exclusionRadiusKm * 2.5, 8).toFixed(1))
            : Number(Math.max(exclusionRadiusKm, 3).toFixed(1));

      const activeObjects: ObjectTypeId[] =
        selectedObjects && selectedObjects.length > 0
          ? selectedObjects
          : [...OBJECT_TYPES];

      const [krbResult, facilityResult] = await Promise.all([
        magmaService
          .getLocationAwareness(
            volcano.coordinates.latitude,
            volcano.coordinates.longitude
          )
          .catch(() => null),
        fetchRealOsmObjects(
          volcano.coordinates.latitude,
          volcano.coordinates.longitude,
          analysisRadiusKm,
          exclusionRadiusKm,
          activeObjects
        ),
      ]);

      const enrichedFacilities = facilityResult.facilities.map((fac) => ({
        ...fac,
        inSelectedSector:
          directionSector === "ALL" || fac.directionSector === directionSector,
      }));

      const categoryCounts: Record<string, number> = {};
      const sectorMap: Record<CompassSectorId, { total: number; inExclusionZone: number }> = {
        N: { total: 0, inExclusionZone: 0 },
        NE: { total: 0, inExclusionZone: 0 },
        E: { total: 0, inExclusionZone: 0 },
        SE: { total: 0, inExclusionZone: 0 },
        S: { total: 0, inExclusionZone: 0 },
        SW: { total: 0, inExclusionZone: 0 },
        W: { total: 0, inExclusionZone: 0 },
        NW: { total: 0, inExclusionZone: 0 },
      };

      for (const fac of enrichedFacilities) {
        categoryCounts[fac.category] = (categoryCounts[fac.category] ?? 0) + 1;
        sectorMap[fac.directionSector].total += 1;
        if (fac.inExclusionZone) {
          sectorMap[fac.directionSector].inExclusionZone += 1;
        }
      }

      const sectorCounts = COMPASS_ORDER.map((id) => ({
        id,
        label: DIRECTION_LABELS[id],
        total: sectorMap[id].total,
        inExclusionZone: sectorMap[id].inExclusionZone,
      }));

      const inExclusionZoneCount = enrichedFacilities.filter(
        (f) => f.inExclusionZone
      ).length;
      const inSelectedSectorCount = enrichedFacilities.filter(
        (f) => f.inSelectedSector
      ).length;

      const combinedText = [
        volcano.visualObservation,
        volcano.sectoralWarning ?? "",
        ...volcano.officialRecommendations,
      ].join(" ");
      const hazardPotentials = extractVolcanoHazardTypes(
        combinedText,
        selectedHazardTypes
      );

      const scenarioLabel =
        scenario === "custom"
          ? `Custom Scenario (Radius pencarian ${analysisRadiusKm} km)`
          : scenario === "eruption_buffer"
            ? `Skenario Penyangga Erupsi (~${analysisRadiusKm} km)`
            : `Radius Larangan Resmi PVMBG (${exclusionRadiusKm} km)`;

      return NextResponse.json({
        modelAvailable: true,
        hazardType: "volcano",
        scenario,
        scenarioLabel,
        usedParameters: {
          searchRadiusKm: analysisRadiusKm,
          officialExclusionRadiusKm: exclusionRadiusKm,
          directionSector,
          directionLabel: DIRECTION_LABELS[directionSector],
          selectedHazardTypes: selectedHazardTypes ?? [...HAZARD_SUBTYPES],
          selectedObjects: activeObjects,
          windModel: "Tidak tersedia",
          rainfallModel: "Tidak tersedia",
        },
        subject: {
          id: volcano.id,
          name: volcano.name,
          province: volcano.province,
          statusLabel: volcano.statusLabel,
          level: volcano.level,
          elevationMeters: volcano.elevationMeters,
          coordinates: volcano.coordinates,
          observerPost: volcano.observerPost,
          visualObservation: volcano.visualObservation,
          seismicSummary: volcano.seismicSummary,
          officialRecommendations: volcano.officialRecommendations,
          updatedAt: volcano.updatedAt,
        },
        zones: {
          exclusionRadiusKm,
          analysisRadiusKm,
          hasOfficialPolygon: false,
          krbLookup: krbResult
            ? {
                provinsi: krbResult.provinsi,
                kabKota: krbResult.kabKota,
                volcanoKrb: krbResult.volcanoKrb,
                groundMovementZone: krbResult.groundMovementZone,
                upstreamStatus: krbResult.upstreamStatus,
              }
            : null,
          hazardPotentials,
        },
        facilities: {
          status: facilityResult.status,
          source: "OpenStreetMap Overpass API",
          items: enrichedFacilities,
          summary: {
            total: enrichedFacilities.length,
            inExclusionZone: inExclusionZoneCount,
            inSelectedSector: inSelectedSectorCount,
            categoryCounts,
            sectorCounts,
          },
        },
        metadata: {
          modelVersion: "GEoCARE-Volcano-MVP v2.1 (PVMBG Radius + Sektor Arah + OSM)",
          source: "MAGMA Indonesia (PVMBG) & OpenStreetMap",
          dataMode: geology.meta.dataSourceMode,
          cacheHit: geology.meta.cacheHit,
          fetchedAt: geology.meta.fetchedAt,
          disclaimer:
            "Simulasi ini berbasis radius larangan resmi, analisis sektor arah mata angin, dan data fasilitas publik yang tersedia. Parameter buatan pengguna tidak pernah mengubah batas KRB resmi PVMBG.",
        },
      });
    }

    const allOther = [
      ...geology.earthquakes,
      ...geology.tsunamis,
      ...geology.landslides,
    ];
    const match = allOther.find((h) => h.id === hazardId);

    const modelUnavailableMessage: Record<
      "earthquake" | "tsunami" | "landslide",
      string
    > = {
      earthquake:
        "Model guncangan tervalidasi (ShakeMap/GMPE) dan data tanah situs (Vs30) belum tersedia di server ini.",
      tsunami:
        "Model inundasi/genangan tsunami resmi belum tersedia di server ini. Layer KRB Tsunami Indonesia (WMS) tersedia pada peta utama.",
      landslide:
        "Dataset DEM kemiringan lereng, jenis tanah, dan poligon kerentanan gerakan tanah belum terintegrasi untuk simulasi numerik.",
    };

    return NextResponse.json({
      modelAvailable: false,
      hazardType,
      scenario,
      scenarioLabel: "Model Simulasi Belum Tersedia",
      subject: match
        ? {
            id: match.id,
            name: getHazardTitle(match),
            coordinates: match.coordinates,
            updatedAt: match.updatedAt,
          }
        : null,
      unavailableReason: modelUnavailableMessage[hazardType],
      metadata: {
        modelVersion: "Belum tersedia",
        source: "MAGMA Indonesia (PVMBG)",
        dataMode: geology.meta.dataSourceMode,
        cacheHit: geology.meta.cacheHit,
        fetchedAt: geology.meta.fetchedAt,
        disclaimer:
          "Tidak ada data simulasi palsu yang ditampilkan karena dataset/model tervalidasi belum tersedia.",
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Gagal menjalankan analisis simulasi dampak.",
      },
      { status: 500 }
    );
  }
}
