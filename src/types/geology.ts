export type VolcanoAlertLevel = 1 | 2 | 3 | 4;

export type VolcanoStatusLabel =
  | "Level I (Normal)"
  | "Level II (Waspada)"
  | "Level III (Siaga)"
  | "Level IV (Awas)";

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface OfficialHazardZone {
  id: string;
  label: string;
  krbClass?: "KRB I" | "KRB II" | "KRB III";
  riskTier: "low" | "medium" | "high" | "very-high";
  description: string;
  source: string;
  geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon;
}

export interface EruptionNoticeSummary {
  id: string;
  localDatetime: string;
  timeZone: string;
  visualDescription: string;
  instrumentalDescription?: string;
  photoUrl?: string | null;
}

export interface VolcanoHazard {
  id: string;
  code?: string;
  kind: "volcano";
  name: string;
  province: string;
  coordinates: Coordinates;
  elevationMeters: number;
  level: VolcanoAlertLevel;
  statusLabel: VolcanoStatusLabel;
  exclusionRadiusKm: number;
  sectoralWarning?: string;
  visualObservation: string;
  seismicSummary: string;
  officialRecommendations: string[];
  technicalTerms: string[];
  observerPost: string;
  updatedAt: string;
  latestEruption?: EruptionNoticeSummary;
  sourceUrl?: string;
  isReportAvailable?: boolean;
  isSimulated?: boolean;
  officialZones?: OfficialHazardZone[];
}

export interface EarthquakeHazard {
  id: string;
  kind: "earthquake";
  title: string;
  region: string;
  coordinates: Coordinates;
  magnitude: number;
  depthKm: number;
  tsunamiPotential: "TIDAK_BERPOTENSI" | "WASPADA_TSUNAMI";
  feltScaleMMI: string;
  impactRadiusKm: number;
  tectonicMechanism: string;
  officialRecommendations: string[];
  technicalTerms: string[];
  updatedAt: string;
  isSimulated?: boolean;
  officialZones?: OfficialHazardZone[];
}

export interface TsunamiAdvisory {
  id: string;
  kind: "tsunami";
  title: string;
  sourceEarthquakeId?: string;
  coastalZones: string[];
  coordinates: Coordinates;
  advisoryLevel: "TIDAK_ADA" | "WASPADA" | "SIAGA" | "AWAS";
  estimatedWaveMeters?: number;
  impactRadiusKm: number;
  officialRecommendations: string[];
  technicalTerms: string[];
  updatedAt: string;
  isSimulated?: boolean;
  officialZones?: OfficialHazardZone[];
}

export interface LandslideHazard {
  id: string;
  kind: "landslide";
  title: string;
  region: string;
  province: string;
  coordinates: Coordinates;
  susceptibilityLevel: "RENDAH" | "MENENGAH" | "TINGGI";
  rainfallTrigger: string;
  impactRadiusKm: number;
  geologicalCondition: string;
  officialRecommendations: string[];
  technicalTerms: string[];
  updatedAt: string;
  isSimulated?: boolean;
  officialZones?: OfficialHazardZone[];
}

export type GeologicalHazard =
  | VolcanoHazard
  | EarthquakeHazard
  | TsunamiAdvisory
  | LandslideHazard;

export type ReportCategory =
  | "GUNUNG_API"
  | "GEMPA_BUMI"
  | "GERAKAN_TANAH"
  | "TSUNAMI"
  | "LAINNYA"
  | "HUJAN_ABU"
  | "GUNCANGAN_GEMPA"
  | "RETAKAN_TANAH"
  | "JALUR_EVAKUASI"
  | "VISUAL_KAWAH";

export type ReportStatus =
  | "DRAFT"
  | "MENUNGGU_VERIFIKASI"
  | "TERVERIFIKASI"
  | "DIPUBLIKASIKAN"
  | "DITOLAK";

export interface CommunityReport {
  id: string;
  kind: "report";
  reporterUnit: string;
  reporterRole: "PETUGAS" | "RELAWAN_TERVERIFIKASI" | "WARGA_TERDAFTAR";
  category: ReportCategory;
  status?: ReportStatus;
  title: string;
  description: string;
  locationName: string;
  coordinates: Coordinates;
  relatedHazardId?: string;
  photoDataUrl?: string;
  photoMimeType?: string;
  occurredAt?: string;
  createdAt: string;
  updatedAt?: string;
  createdBy?: string;
  updatedBy?: string;
  verifiedSession: boolean;
  isSimulatedExample?: boolean;
}

export interface CacheMetadata {
  fetchedAt: string;
  expiresAt: string;
  cacheAgeSeconds: number;
  ttlSeconds: number;
  cacheHit: boolean;
  dataSourceMode: "SIMULATION_MOCK" | "LIVE_MAGMA_API";
  upstreamStatus?: "LIVE" | "STALE_CACHE" | "MOCK_FALLBACK" | "SIMULATION";
  isStaleFallback?: boolean;
  attributionSource: "MAGMA Indonesia, PVMBG";
  disclaimer: "Aplikasi ini bukan kanal peringatan resmi PVMBG";
  tokenStatus: {
    hasCachedToken: boolean;
    tokenExpiresAt: string | null;
    authCountLastHour: number;
  };
}

export interface LocationAwarenessResult {
  coordinates: Coordinates;
  provinsi: string | null;
  kabKota: string | null;
  volcanoKrb: {
    name: string;
    krbLevel: number;
    remark: string;
  } | null;
  volcanoAdvisory: {
    remark: string;
  } | null;
  groundMovementZone: {
    level: string;
    description: string;
    area: string;
    zoneCode: string;
  } | null;
  earthquakeKrb: {
    className: string;
    description: string;
  } | null;
  tsunamiKrb: {
    level: string;
    area?: string;
    year?: string;
  } | null;
  cacheHit: boolean;
  upstreamStatus: "LIVE" | "STALE_CACHE" | "UNAVAILABLE_FALLBACK";
  fetchedAt: string;
}

export interface GeologyApiResponse {
  volcanoes: VolcanoHazard[];
  earthquakes: EarthquakeHazard[];
  tsunamis: TsunamiAdvisory[];
  landslides: LandslideHazard[];
  meta: CacheMetadata;
}

export interface GlossaryEntry {
  term: string;
  plainExplanation: string;
}

export type CopilotIntent =
  | "earthquake_latest"
  | "earthquake_analysis"
  | "volcano_status"
  | "volcano_detail"
  | "landslide_information"
  | "tsunami_information"
  | "geology_education"
  | "location_risk_analysis"
  | "comparative_analysis"
  | "disaster_mitigation"
  | "map_interaction"
  | "general_question";

export interface CopilotTableData {
  title: string;
  columns: string[];
  rows: string[][];
}

export interface CopilotChartBar {
  label: string;
  value: number;
  color?: string;
}

export interface CopilotChartData {
  title: string;
  unit?: string;
  bars: CopilotChartBar[];
}

export type CopilotMapAction =
  | {
      action: "FOCUS_LOCATION";
      payload: {
        label: string;
        latitude: number;
        longitude: number;
        zoom?: number;
        hazardId?: string;
      };
    }
  | {
      action: "FILTER_MARKERS";
      payload: {
        category: "ALL" | "VOLCANO" | "EARTHQUAKE" | "LANDSLIDE" | "REPORT";
        status?: "AWAS" | "SIAGA" | "WASPADA" | "NORMAL";
      };
    }
  | {
      action: "TOGGLE_MAP_LAYER";
      payload: {
        layer: "hazard_zones" | "3d" | "basemap" | "wms";
        enabled?: boolean;
        wmsLayerId?: string | null;
      };
    }
  | {
      action: "SHOW_EVENT_DETAILS";
      payload: {
        hazardId: string;
        label?: string;
      };
    }
  | {
      action: "RESET_MAP_FILTER";
      payload?: Record<string, never>;
    };

export interface CopilotGuidanceResponse {
  hazardId: string | null;
  officialStatusSummary: string;
  distanceContext: string | null;
  plainLanguageDigest: string;
  assistantReply: string;
  glossary: GlossaryEntry[];
  evacuationSteps: string[];
  goBagChecklist: {
    id: string;
    label: string;
    reason: string;
  }[];
  guardrailNote: string;
  aiConfigured: boolean;
  engineMode: "AI_PROVIDER" | "RULE_BASED_FALLBACK";
  engineBadgeLabel:
    | "Gemini AI Aktif"
    | "OpenAI Aktif"
    | "Groq AI Aktif"
    | "Mode Panduan Terstruktur";
  generatedAt: string;
  intent?: CopilotIntent;
  title?: string;
  dataStatusLabel?: string;
  sources?: string[];
  tables?: CopilotTableData[];
  charts?: CopilotChartData[];
  mapActions?: CopilotMapAction[];
  followUpQuestions?: string[];
}
