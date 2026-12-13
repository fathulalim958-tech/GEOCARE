import type { Coordinates, LocationAwarenessResult } from "@/types/geology";

export type SimulationHazardType =
  | "volcano"
  | "earthquake"
  | "tsunami"
  | "landslide";

export type DataAvailabilityStatus = "AVAILABLE" | "PARTIAL" | "UNAVAILABLE";

export type EarthquakeSoilType = "hard" | "medium" | "soft";
export type TsunamiDeformationLevel = "unknown" | "low" | "moderate" | "high";
export type LandslideSoilType =
  | "clay"
  | "sand"
  | "silt"
  | "rocky"
  | "mixed";
export type LandslideLandCover =
  | "forest"
  | "plantation"
  | "agriculture"
  | "settlement"
  | "bare";
export type LandslideDrainage = "good" | "moderate" | "poor";
export type LandslideDisturbance = "none" | "moderate" | "high";

export interface EarthquakeInput {
  magnitude: number; // 3.0 - 9.0 Mw
  depthKm: number; // 0 - 300 km
  latitude: number;
  longitude: number;
  soilType: EarthquakeSoilType;
}

export interface TsunamiInput {
  magnitude: number; // 5.0 - 9.0 Mw
  depthKm: number; // 0 - 100 km
  latitude: number;
  longitude: number;
  deformation: TsunamiDeformationLevel;
  initialWaveHeightM?: number; // optional scenario input (0 - 30 m)
}

export interface LandslideInput {
  latitude: number;
  longitude: number;
  rainfallMm24h: number; // 0 - 500 mm/24h
  slopeDeg: number; // 0 - 90 deg
  soilType: LandslideSoilType;
  landCover: LandslideLandCover;
  drainage: LandslideDrainage;
  disturbance: LandslideDisturbance;
}

export interface AutoGeographicData {
  coordinates: Coordinates;
  locationName: string;
  elevationM: number | null;
  elevationStatus: DataAvailabilityStatus;
  rainfall24hMm: number | null;
  rainfallStatus: DataAvailabilityStatus;
  bathymetryStatus: DataAvailabilityStatus;
  krbAwareness: LocationAwarenessResult | null;
  krbStatus: DataAvailabilityStatus;
  nearbyEarthquakeCount: number;
  nearbyLandslideCount: number;
  fetchedAt: string;
  sources: string[];
}

export interface DemGridCell {
  row: number;
  col: number;
  centerLat: number;
  centerLng: number;
  elevationM: number;
  slopeDeg: number;
  bounds: [number, number, number, number]; // [west, south, east, north]
}

export interface EarthquakeZoneRing {
  mmiRoman: string;
  mmiValue: number;
  label: string;
  pgaRangeG: string;
  radiusKm: number;
  color: string;
  fillOpacity: number;
  description: string;
}

export interface EarthquakeSimulationResult {
  hazardType: "earthquake";
  modelVersion: string;
  gmpeModelName: string;
  simulatedAt: string;
  dataStatus: DataAvailabilityStatus;
  locationName: string;
  coordinates: Coordinates;
  inputParameters: EarthquakeInput;
  autoParameters: AutoGeographicData;
  epicenterPgaG: number;
  epicenterMmi: number;
  epicenterMmiRoman: string;
  epicenterIntensityLabel: string;
  siteFactor: number;
  uncertaintySigmaLnPga: number;
  zones: EarthquakeZoneRing[];
  geoJson: GeoJSON.FeatureCollection;
  dominantFactors: string[];
  mitigationRecommendations: string[];
  limitations: string[];
  sources: string[];
}

export interface TsunamiCoastalSample {
  latitude: number;
  longitude: number;
  elevationM: number;
  distanceKm: number;
  category: "COASTAL_EXPOSURE" | "HIGHER_GROUND";
}

export interface TsunamiSimulationResult {
  hazardType: "tsunami";
  modelVersion: string;
  simulatedAt: string;
  dataStatus: DataAvailabilityStatus;
  tier1Status: "AVAILABLE" | "PARTIAL";
  tier2InundationStatus: "UNAVAILABLE";
  tier2UnavailableReason: string;
  locationName: string;
  coordinates: Coordinates;
  inputParameters: TsunamiInput;
  autoParameters: AutoGeographicData;
  isOffshoreOrCoastal: boolean;
  potentialLevel: "SANGAT_RENDAH" | "RENDAH" | "SEDANG" | "TINGGI";
  potentialLabel: string;
  coastalExposureCount: number;
  higherGroundCount: number;
  minCoastalDistanceKm: number | null;
  scenarioWaveNote: string;
  samples: TsunamiCoastalSample[];
  geoJson: GeoJSON.FeatureCollection;
  dominantFactors: string[];
  mitigationRecommendations: string[];
  limitations: string[];
  sources: string[];
}

export interface LandslideWeightConfig {
  slope: number;
  rainfall: number;
  geologySoil: number;
  landCover: number;
  drainage: number;
  disturbance: number;
}

export interface LandslideClassDistribution {
  id: "sangat_rendah" | "rendah" | "sedang" | "tinggi" | "sangat_tinggi";
  label: string;
  color: string;
  cellCount: number;
  areaPercent: number;
}

export interface LandslideSimulationResult {
  hazardType: "landslide";
  modelVersion: string;
  simulatedAt: string;
  dataStatus: DataAvailabilityStatus;
  usedDemGrid: boolean;
  locationName: string;
  coordinates: Coordinates;
  inputParameters: LandslideInput;
  autoParameters: AutoGeographicData;
  weightConfig: LandslideWeightConfig;
  overallIndex: number;
  classification: string;
  classificationColor: string;
  factorScores: {
    factor: string;
    weightPercent: number;
    score: number;
    weightedContribution: number;
  }[];
  classDistribution: LandslideClassDistribution[];
  geoJson: GeoJSON.FeatureCollection;
  dominantFactors: string[];
  mitigationRecommendations: string[];
  limitations: string[];
  sources: string[];
}

export type HybridSimulationResult =
  | EarthquakeSimulationResult
  | TsunamiSimulationResult
  | LandslideSimulationResult;

export interface SimulationHistoryRecord {
  id: string;
  hazardType: Exclude<SimulationHazardType, "volcano">;
  locationName: string;
  coordinates: Coordinates;
  modelVersion: string;
  createdAt: string;
  summaryHeadline: string;
  result: HybridSimulationResult;
}
