"use client";

import React, { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import { createGeoJsonCircle } from "@/lib/geo";
import {
  ELEVATION_LEGEND_CATEGORIES,
  ensureHypsometricProtocolRegistered,
  HYPSOMETRIC_ATTRIBUTION,
  HYPSOMETRIC_TILE_URL,
  TERRARIUM_DEM_TILE_URL,
  TOPO_REFERENCE_OVERLAY_URL,
} from "@/components/map/hypsometricProtocol";
import { WindFlowOverlay } from "@/components/map/WindFlowOverlay";
import type { Coordinates } from "@/types/geology";

export type SimulatorBasemap = "topo" | "street";
export type SimulatorDirectionSector =
  | "ALL"
  | "N"
  | "NE"
  | "E"
  | "SE"
  | "S"
  | "SW"
  | "W"
  | "NW";

export interface SimulatorMapFacility {
  id: string;
  name: string;
  category: string;
  latitude: number;
  longitude: number;
  distanceKm: number;
  bearingDeg?: number;
  directionSector?: Exclude<SimulatorDirectionSector, "ALL">;
  directionLabel?: string;
  inExclusionZone: boolean;
  inSelectedSector?: boolean;
}

const SECTOR_BEARING_DEG: Record<
  Exclude<SimulatorDirectionSector, "ALL">,
  number
> = {
  N: 0,
  NE: 45,
  E: 90,
  SE: 135,
  S: 180,
  SW: 225,
  W: 270,
  NW: 315,
};

function createGeoJsonSectorWedge(
  center: Coordinates,
  radiusKm: number,
  centerBearingDeg: number,
  halfAngleDeg = 22.5,
  steps = 20
): GeoJSON.Feature<GeoJSON.Polygon> {
  const coords: [number, number][] = [[center.longitude, center.latitude]];
  const latRad = (center.latitude * Math.PI) / 180;
  const kmPerDegLat = 111.32;
  const kmPerDegLng = Math.max(111.32 * Math.cos(latRad), 0.1);

  for (let i = 0; i <= steps; i++) {
    const angleDeg =
      centerBearingDeg - halfAngleDeg + (2 * halfAngleDeg * i) / steps;
    const rad = (angleDeg * Math.PI) / 180;
    const dLat = (radiusKm * Math.cos(rad)) / kmPerDegLat;
    const dLng = (radiusKm * Math.sin(rad)) / kmPerDegLng;
    coords.push([center.longitude + dLng, center.latitude + dLat]);
  }
  coords.push([center.longitude, center.latitude]);

  return {
    type: "Feature",
    properties: {},
    geometry: {
      type: "Polygon",
      coordinates: [coords],
    },
  };
}

interface SimulatorMapCanvasProps {
  center: Coordinates;
  subjectName: string;
  hazardType: "volcano" | "earthquake" | "tsunami" | "landslide";
  exclusionRadiusKm: number;
  analysisRadiusKm: number;
  directionSector: SimulatorDirectionSector;
  simulationGeoJson?: GeoJSON.FeatureCollection | null;
  pickPointMode?: boolean;
  onPickPoint?: (coords: Coordinates) => void;
  basemap: SimulatorBasemap;
  onChangeBasemap?: (basemap: SimulatorBasemap) => void;
  showZones: boolean;
  showFacilities: boolean;
  showWind?: boolean;
  onToggleWind?: () => void;
  facilities: SimulatorMapFacility[];
  isVolcano: boolean;
}

const SIM_ZONE_SOURCE_ID = "sim-zones-source";
const SIM_ZONE_FILL_ID = "sim-zones-fill";
const SIM_ZONE_LINE_ID = "sim-zones-line";
const TOPO_LAYER_ID = "topo-layer";
const TOPO_HILLSHADE_LAYER_ID = "topo-hillshade-layer";
const TOPO_OVERLAY_LAYER_ID = "topo-overlay-layer";
const STREET_LAYER_ID = "street-layer";

export function SimulatorMapCanvas({
  center,
  subjectName,
  hazardType,
  exclusionRadiusKm,
  analysisRadiusKm,
  directionSector,
  simulationGeoJson = null,
  pickPointMode = false,
  onPickPoint,
  basemap,
  onChangeBasemap,
  showZones,
  showFacilities,
  showWind = false,
  onToggleWind,
  facilities,
  isVolcano,
}: SimulatorMapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const subjectMarkerRef = useRef<maplibregl.Marker | null>(null);
  const facilityMarkersRef = useRef<maplibregl.Marker[]>([]);
  const [styleRevision, setStyleRevision] = useState(0);
  const [legendOpen, setLegendOpen] = useState(false);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    ensureHypsometricProtocolRegistered();

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: {
        version: 8,
        sources: {
          topo: {
            type: "raster",
            tiles: [HYPSOMETRIC_TILE_URL],
            tileSize: 256,
            maxzoom: 14,
            attribution: HYPSOMETRIC_ATTRIBUTION,
          },
          "topo-dem": {
            type: "raster-dem",
            tiles: [TERRARIUM_DEM_TILE_URL],
            tileSize: 256,
            encoding: "terrarium",
            maxzoom: 14,
          },
          "topo-labels": {
            type: "raster",
            tiles: [TOPO_REFERENCE_OVERLAY_URL],
            tileSize: 256,
            maxzoom: 19,
          },
          street: {
            type: "raster",
            tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
            tileSize: 256,
            maxzoom: 19,
            attribution: "© OpenStreetMap contributors",
          },
        },
        layers: [
          {
            id: "bg",
            type: "background",
            paint: { "background-color": "#2F5E82" },
          },
          {
            id: TOPO_LAYER_ID,
            type: "raster",
            source: "topo",
            minzoom: 0,
            maxzoom: 19,
            layout: { visibility: basemap === "topo" ? "visible" : "none" },
          },
          {
            id: TOPO_HILLSHADE_LAYER_ID,
            type: "hillshade",
            source: "topo-dem",
            layout: { visibility: basemap === "topo" ? "visible" : "none" },
            paint: {
              "hillshade-exaggeration": 0.42,
              "hillshade-illumination-direction": 315,
              "hillshade-shadow-color": "#1E293B",
              "hillshade-highlight-color": "#F8FAFC",
              "hillshade-accent-color": "#334155",
            },
          },
          {
            id: TOPO_OVERLAY_LAYER_ID,
            type: "raster",
            source: "topo-labels",
            minzoom: 0,
            maxzoom: 19,
            layout: { visibility: basemap === "topo" ? "visible" : "none" },
            paint: {
              "raster-opacity": 0.85,
            },
          },
          {
            id: STREET_LAYER_ID,
            type: "raster",
            source: "street",
            minzoom: 0,
            maxzoom: 19,
            layout: { visibility: basemap === "street" ? "visible" : "none" },
          },
        ],
      },
      center: [center.longitude, center.latitude],
      zoom: 10.5,
      attributionControl: false,
    });

    map.addControl(
      new maplibregl.NavigationControl({ showCompass: true, showZoom: true }),
      "bottom-right"
    );
    map.addControl(
      new maplibregl.AttributionControl({ compact: true }),
      "top-left"
    );

    const bump = () => setStyleRevision((r) => r + 1);
    map.on("style.load", bump);
    map.once("load", bump);

    mapRef.current = map;

    return () => {
      subjectMarkerRef.current?.remove();
      facilityMarkersRef.current.forEach((m) => m.remove());
      facilityMarkersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Instant basemap switching without wiping overlays
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleRevision === 0) return;
    const topoVis = basemap === "topo" ? "visible" : "none";
    for (const id of [
      TOPO_LAYER_ID,
      TOPO_HILLSHADE_LAYER_ID,
      TOPO_OVERLAY_LAYER_ID,
    ]) {
      if (map.getLayer(id)) {
        map.setLayoutProperty(id, "visibility", topoVis);
      }
    }
    if (map.getLayer(STREET_LAYER_ID)) {
      map.setLayoutProperty(
        STREET_LAYER_ID,
        "visibility",
        basemap === "street" ? "visible" : "none"
      );
    }
  }, [basemap, styleRevision]);

  // Fly to new center when analysis runs or hazard type changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    let targetZoom = 10.6;
    if (hazardType === "landslide") {
      targetZoom = 13.0;
    } else if (hazardType === "earthquake") {
      targetZoom = 8.4;
    } else if (hazardType === "tsunami") {
      targetZoom = 8.6;
    } else {
      targetZoom =
        analysisRadiusKm >= 15 ? 9.6 : analysisRadiusKm >= 8 ? 10.6 : 11.5;
    }
    map.flyTo({
      center: [center.longitude, center.latitude],
      zoom: targetZoom,
      speed: 1.3,
      essential: true,
    });
  }, [center.latitude, center.longitude, analysisRadiusKm, hazardType]);

  // Interactive click-to-pick location or click-to-inspect simulated zone/grid cell
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleRevision === 0) return;

    const handleMapClick = (e: maplibregl.MapMouseEvent) => {
      if (pickPointMode && onPickPoint) {
        onPickPoint({
          latitude: Number(e.lngLat.lat.toFixed(5)),
          longitude: Number(e.lngLat.lng.toFixed(5)),
        });
        return;
      }

      if (!map.getLayer(SIM_ZONE_FILL_ID)) return;
      const hit = map.queryRenderedFeatures(e.point, {
        layers: [SIM_ZONE_FILL_ID],
      });
      if (!hit || hit.length === 0) return;

      // Pick the innermost / top-most feature
      const props = hit[hit.length - 1]?.properties as
        | { title?: string; subtitle?: string; description?: string; label?: string }
        | undefined;
      if (!props) return;

      const popupEl = document.createElement("div");
      popupEl.style.cssText =
        "background:#0B1120;color:#F8FAFC;padding:10px 12px;border-radius:10px;max-width:250px;font-size:12px;line-height:1.45;border:1px solid #334155;";

      const title = document.createElement("div");
      title.style.cssText = "font-weight:700;color:#F8FAFC;margin-bottom:2px;";
      title.textContent = props.title || props.label || "Zona Simulasi";
      popupEl.appendChild(title);

      if (props.subtitle) {
        const sub = document.createElement("div");
        sub.style.cssText = "font-size:11px;color:#5EEAD4;font-weight:600;margin-bottom:4px;";
        sub.textContent = props.subtitle;
        popupEl.appendChild(sub);
      }
      if (props.description) {
        const desc = document.createElement("div");
        desc.style.cssText = "font-size:11px;color:#CBD5E1;";
        desc.textContent = props.description;
        popupEl.appendChild(desc);
      }

      new maplibregl.Popup({ offset: 10, closeButton: true })
        .setLngLat(e.lngLat)
        .setDOMContent(popupEl)
        .addTo(map);
    };

    map.on("click", handleMapClick);
    return () => {
      map.off("click", handleMapClick);
    };
  }, [styleRevision, pickPointMode, onPickPoint]);

  // Subject marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    subjectMarkerRef.current?.remove();

    const el = document.createElement("div");
    el.style.cssText = [
      "width: 28px",
      "height: 28px",
      "border-radius: 9999px",
      "background: #431407",
      "border: 3px solid #F97316",
      "box-shadow: 0 2px 8px rgba(0,0,0,0.5)",
      "display: flex",
      "align-items: center",
      "justify-content: center",
      "color: #FED7AA",
      "font-size: 12px",
      "font-weight: 700",
    ].join(";");
    el.textContent = isVolcano ? "▲" : "●";

    const popup = new maplibregl.Popup({ offset: 16 }).setText(subjectName);
    subjectMarkerRef.current = new maplibregl.Marker({
      element: el,
      anchor: "center",
    })
      .setLngLat([center.longitude, center.latitude])
      .setPopup(popup)
      .addTo(map);
  }, [center.latitude, center.longitude, subjectName, isVolcano]);

  // Zone layers (volcano OR hybrid earthquake/tsunami/landslide GeoJSON)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleRevision === 0) return;

    let collection: GeoJSON.FeatureCollection;

    if (!isVolcano && simulationGeoJson) {
      collection = simulationGeoJson;
    } else {
      const features: GeoJSON.Feature<GeoJSON.Polygon>[] = [];

      // Graduated, translucent hazard shading so topographic contours stay legible
      if (isVolcano && analysisRadiusKm > exclusionRadiusKm) {
        const outerBuffer = createGeoJsonCircle(center, analysisRadiusKm);
        features.push({
          ...outerBuffer,
          properties: {
            color: "#D97706",
            opacity: 0.09,
            lineColor: "#92400E",
            lineWidth: 1.5,
            lineOpacity: 0.65,
            label: `Area Penyangga Luar (~${analysisRadiusKm} km)`,
          },
        });

        const midRadiusKm = Number(
          (
            exclusionRadiusKm +
            (analysisRadiusKm - exclusionRadiusKm) * 0.5
          ).toFixed(2)
        );
        if (midRadiusKm > exclusionRadiusKm) {
          const midBuffer = createGeoJsonCircle(center, midRadiusKm);
          features.push({
            ...midBuffer,
            properties: {
              color: "#EA580C",
              opacity: 0.13,
              lineColor: "#9A3412",
              lineWidth: 1.2,
              lineOpacity: 0.55,
              label: `Zona Transisi (~${midRadiusKm} km)`,
            },
          });
        }
      }

      if (isVolcano && exclusionRadiusKm > 0) {
        const exclCircle = createGeoJsonCircle(center, exclusionRadiusKm);
        features.push({
          ...exclCircle,
          properties: {
            color: "#DC2626",
            opacity: 0.2,
            lineColor: "#991B1B",
            lineWidth: 2,
            lineOpacity: 0.85,
            label: `Radius Larangan Resmi PVMBG (${exclusionRadiusKm} km)`,
          },
        });

        const innerCoreKm = Number((exclusionRadiusKm * 0.45).toFixed(2));
        if (innerCoreKm >= 0.4) {
          const coreCircle = createGeoJsonCircle(center, innerCoreKm);
          features.push({
            ...coreCircle,
            properties: {
              color: "#7F1D1D",
              opacity: 0.26,
              lineColor: "#7F1D1D",
              lineWidth: 1.2,
              lineOpacity: 0.6,
              label: `Zona Puncak Kawah (~${innerCoreKm} km)`,
            },
          });
        }
      }

      // Highlight selected compass direction sector wedge (45° arc)
      if (isVolcano && directionSector !== "ALL" && analysisRadiusKm > 0) {
        const wedge = createGeoJsonSectorWedge(
          center,
          analysisRadiusKm,
          SECTOR_BEARING_DEG[directionSector],
          22.5
        );
        features.push({
          ...wedge,
          properties: {
            color: "#0D9488",
            opacity: 0.2,
            lineColor: "#14B8A6",
            lineWidth: 2.2,
            lineOpacity: 0.9,
            label: `Sektor Arah ${directionSector}`,
          },
        });
      }

      collection = {
        type: "FeatureCollection",
        features,
      };
    }

    const visibility = showZones ? "visible" : "none";
    const existing = map.getSource(SIM_ZONE_SOURCE_ID) as
      | maplibregl.GeoJSONSource
      | undefined;

    if (existing) {
      existing.setData(collection);
      if (map.getLayer(SIM_ZONE_FILL_ID)) {
        map.setLayoutProperty(SIM_ZONE_FILL_ID, "visibility", visibility);
      }
      if (map.getLayer(SIM_ZONE_LINE_ID)) {
        map.setLayoutProperty(SIM_ZONE_LINE_ID, "visibility", visibility);
      }
    } else {
      map.addSource(SIM_ZONE_SOURCE_ID, { type: "geojson", data: collection });
      map.addLayer({
        id: SIM_ZONE_FILL_ID,
        type: "fill",
        source: SIM_ZONE_SOURCE_ID,
        layout: { visibility },
        paint: {
          "fill-color": ["coalesce", ["get", "color"], "#0EA5E9"],
          "fill-opacity": ["coalesce", ["get", "opacity"], 0.25],
        },
      });
      map.addLayer({
        id: SIM_ZONE_LINE_ID,
        type: "line",
        source: SIM_ZONE_SOURCE_ID,
        layout: { visibility },
        paint: {
          "line-color": ["coalesce", ["get", "lineColor"], "#38BDF8"],
          "line-width": ["coalesce", ["get", "lineWidth"], 1.5],
          "line-opacity": ["coalesce", ["get", "lineOpacity"], 0.85],
        },
      });
    }
  }, [
    styleRevision,
    center.latitude,
    center.longitude,
    exclusionRadiusKm,
    analysisRadiusKm,
    directionSector,
    simulationGeoJson,
    showZones,
    isVolcano,
  ]);

  // Public facility markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    facilityMarkersRef.current.forEach((m) => m.remove());
    facilityMarkersRef.current = [];

    if (!showFacilities) return;

    for (const fac of facilities) {
      const isHealth =
        fac.category.includes("Rumah Sakit") ||
        fac.category.includes("Puskesmas");
      const inSector =
        directionSector === "ALL" ||
        fac.directionSector === directionSector ||
        fac.inSelectedSector === true;

      const dot = document.createElement("div");
      dot.style.cssText = [
        "width: 14px",
        "height: 14px",
        "border-radius: 9999px",
        `background: ${isHealth ? "#10B981" : "#38BDF8"}`,
        `border: 2px solid ${
          fac.inExclusionZone
            ? "#EF4444"
            : inSector && directionSector !== "ALL"
              ? "#14B8A6"
              : "#0B1120"
        }`,
        `opacity: ${inSector ? "1" : "0.35"}`,
        "box-shadow: 0 1px 4px rgba(0,0,0,0.5)",
        "cursor: pointer",
      ].join(";");

      const content = document.createElement("div");
      content.style.cssText = "color:#0B1120;font-size:12px;line-height:1.4;";
      content.innerHTML = "";
      const titleEl = document.createElement("strong");
      titleEl.textContent = fac.name;
      const metaEl = document.createElement("div");
      const dirText = fac.directionLabel
        ? ` · ${fac.directionLabel}${typeof fac.bearingDeg === "number" ? ` (${fac.bearingDeg}°)` : ""}`
        : "";
      metaEl.textContent = `${fac.category} · ${fac.distanceKm} km${dirText}`;
      const zoneEl = document.createElement("div");
      zoneEl.style.fontWeight = "600";
      zoneEl.style.color = fac.inExclusionZone ? "#DC2626" : "#059669";
      zoneEl.textContent = fac.inExclusionZone
        ? "Di dalam radius larangan"
        : "Di luar radius larangan";
      content.appendChild(titleEl);
      content.appendChild(metaEl);
      content.appendChild(zoneEl);

      const marker = new maplibregl.Marker({ element: dot, anchor: "center" })
        .setLngLat([fac.longitude, fac.latitude])
        .setPopup(new maplibregl.Popup({ offset: 10 }).setDOMContent(content))
        .addTo(map);
      facilityMarkersRef.current.push(marker);
    }
  }, [facilities, showFacilities, directionSector]);

  return (
    <div className="relative h-full w-full overflow-hidden rounded-xl border border-slate-800 bg-tactical-canvas">
      <div
        ref={containerRef}
        className={`h-full w-full ${pickPointMode ? "cursor-crosshair" : ""}`}
        aria-label={`Peta ${basemap === "topo" ? "topografi" : "jalan"} simulasi dampak bencana GEoCARE`}
      />
      {pickPointMode && (
        <div
          role="status"
          className="pointer-events-none absolute left-1/2 top-12 z-20 -translate-x-1/2 rounded-full border border-emerald-400/80 bg-[#0B1120]/95 px-3.5 py-1 text-[11px] font-semibold text-emerald-300 shadow-lg"
        >
          Klik titik mana pun di peta untuk menetapkan lokasi simulasi
        </div>
      )}
      <WindFlowOverlay
        map={mapRef.current}
        enabled={showWind && styleRevision > 0}
        mode="point"
        focusCoords={center}
      />
      {(onChangeBasemap || onToggleWind) && (
        <div className="absolute right-3 top-3 z-10 flex items-center gap-1.5">
          {onToggleWind && (
            <button
              type="button"
              onClick={onToggleWind}
              aria-pressed={showWind}
              className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold shadow-lg backdrop-blur-sm transition-colors ${
                showWind
                  ? "border-sky-400/80 bg-sky-950/85 text-sky-200 hover:bg-sky-900"
                  : "border-slate-700/80 bg-[#0B1120]/90 text-slate-300 hover:bg-slate-800 hover:text-white"
              }`}
            >
              {showWind ? "Angin: ON" : "Angin: OFF"}
            </button>
          )}
          {onChangeBasemap && (
            <div
              className="inline-flex overflow-hidden rounded-lg border border-slate-700/80 bg-[#0B1120]/90 p-0.5 text-[11px] font-semibold shadow-lg backdrop-blur-sm"
              role="group"
              aria-label="Pilih peta dasar simulasi"
            >
              <button
                type="button"
                onClick={() => onChangeBasemap("topo")}
                aria-pressed={basemap === "topo"}
                className={`rounded-md px-2.5 py-1 transition-colors ${
                  basemap === "topo"
                    ? "bg-emerald-600/90 text-white"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                Topografi
              </button>
              <button
                type="button"
                onClick={() => onChangeBasemap("street")}
                aria-pressed={basemap === "street"}
                className={`rounded-md px-2.5 py-1 transition-colors ${
                  basemap === "street"
                    ? "bg-emerald-600/90 text-white"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                Peta Jalan
              </button>
            </div>
          )}
        </div>
      )}
      {/* Collapsible Interactive Elevation & Zone Legend */}
      <div className="absolute bottom-3 left-3 z-10 flex flex-col items-start gap-1.5">
        {legendOpen && (
          <div className="w-[260px] max-h-[60vh] overflow-y-auto rounded-xl border border-slate-700/80 bg-[#0B1120]/94 p-3 text-[11px] text-slate-200 shadow-2xl backdrop-blur-sm">
            {showZones && hazardType === "earthquake" && (
              <div className="mb-2.5 border-b border-slate-800 pb-2">
                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-purple-300">
                  Intensitas Guncangan (GMPE / MMI)
                </p>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-3 rounded-sm bg-[#EF4444]/70 border border-[#EF4444]" />
                    <span>MMI VIII+ (≥ 0.40 g · Merusak)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-3 rounded-sm bg-[#F97316]/65 border border-[#F97316]" />
                    <span>MMI VII (0.22–0.40 g · Sangat Kuat)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-3 rounded-sm bg-[#F59E0B]/60 border border-[#F59E0B]" />
                    <span>MMI VI (0.115–0.22 g · Kuat)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-3 rounded-sm bg-[#A855F7]/50 border border-[#A855F7]" />
                    <span>MMI IV–V (0.045–0.115 g · Sedang)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-3 rounded-sm bg-[#8B5CF6]/35 border border-[#8B5CF6]" />
                    <span>MMI III (0.006–0.045 g · Lemah)</span>
                  </div>
                </div>
              </div>
            )}

            {showZones && hazardType === "tsunami" && (
              <div className="mb-2.5 border-b border-slate-800 pb-2">
                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-300">
                  Screening Pesisir Tsunami (Tier 1)
                </p>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-3 rounded-sm bg-[#0284C7]/60 border border-[#38BDF8]" />
                    <span>Pesisir Elevasi Rendah (≤ 15 mdpl)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-3 rounded-sm bg-[#10B981]/50 border border-[#34D399]" />
                    <span>Area Elevasi Tinggi (≥ 25 mdpl)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-3 rounded-sm bg-[#0EA5E9]/25 border border-[#38BDF8]" />
                    <span>Area Screening (Bukan Inundasi)</span>
                  </div>
                </div>
              </div>
            )}

            {showZones && hazardType === "landslide" && (
              <div className="mb-2.5 border-b border-slate-800 pb-2">
                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  Kerawanan Gerakan Tanah (Grid)
                </p>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-3 rounded-sm bg-[#166534]" />
                    <span>1.00–1.80 · Sangat Rendah</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-3 rounded-sm bg-[#84CC16]" />
                    <span>1.81–2.60 · Rendah</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-3 rounded-sm bg-[#EAB308]" />
                    <span>2.61–3.40 · Sedang</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-3 rounded-sm bg-[#F97316]" />
                    <span>3.41–4.20 · Tinggi</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-3 rounded-sm bg-[#EF4444]" />
                    <span>4.21–5.00 · Sangat Tinggi</span>
                  </div>
                </div>
              </div>
            )}

            {showZones && isVolcano && (exclusionRadiusKm > 0 || analysisRadiusKm > 0) && (
              <div className="mb-2.5 border-b border-slate-800 pb-2">
                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Gradasi Zona Bahaya
                </p>
                <div className="flex flex-col gap-1">
                  {exclusionRadiusKm > 0 && (
                    <>
                      <div className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-sm border border-[#7F1D1D] bg-[#7F1D1D]/70" />
                        <span>
                          Zona Inti Puncak (~{(exclusionRadiusKm * 0.45).toFixed(1)} km)
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-sm border border-[#991B1B] bg-[#DC2626]/55" />
                        <span>
                          Radius Larangan Resmi ({exclusionRadiusKm} km)
                        </span>
                      </div>
                    </>
                  )}
                  {analysisRadiusKm > exclusionRadiusKm && (
                    <>
                      <div className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-sm border border-[#9A3412] bg-[#EA580C]/45" />
                        <span>Zona Transisi</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-sm border border-[#92400E] bg-[#D97706]/35" />
                        <span>
                          Area Penyangga Luar (~{analysisRadiusKm} km)
                        </span>
                      </div>
                    </>
                  )}
                  {directionSector !== "ALL" && analysisRadiusKm > 0 && (
                    <div className="flex items-center gap-2 border-t border-slate-700/70 pt-1">
                      <span className="h-2.5 w-2.5 rounded-sm border border-[#14B8A6] bg-[#0D9488]/50" />
                      <span>Sektor Arah: {directionSector}</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {basemap === "topo" && (
              <div>
                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                  Elevasi Topografi (DEM)
                </p>
                <div className="space-y-1">
                  {ELEVATION_LEGEND_CATEGORIES.map((cat) => (
                    <div key={cat.id} className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-3.5 shrink-0 rounded-sm border border-white/20"
                        style={{ backgroundColor: cat.color }}
                      />
                      <span className="font-semibold text-slate-100">
                        {cat.range}
                      </span>
                      <span className="truncate text-slate-400">
                        {cat.label}
                      </span>
                    </div>
                  ))}
                </div>
                <p className="mt-2 border-t border-slate-800 pt-1.5 text-[10px] leading-snug text-slate-400">
                  Sumber: AWS / Mapzen Terrarium DEM + hillshade 3D.
                </p>
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => setLegendOpen((v) => !v)}
          aria-expanded={legendOpen}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#0B1120]/90 px-3 py-1.5 text-[11px] font-semibold text-slate-100 shadow-lg backdrop-blur-sm transition-colors hover:bg-slate-800"
        >
          <span>{legendOpen ? "Tutup Legenda" : "Legenda Topografi"}</span>
        </button>
      </div>
    </div>
  );
}
