"use client";

import React, { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import {
  createGeoJsonCircle,
  getHazardRadiusKm,
  getHazardStatusBadgeText,
  getHazardTitle,
  type NearestHazardAssessment,
} from "@/lib/geo";
import type {
  CommunityReport,
  Coordinates,
  GeologicalHazard,
} from "@/types/geology";

export type BasemapStyleId = "carto-dark" | "opentopomap";

interface GeologicalMapCanvasProps {
  hazards: GeologicalHazard[];
  reports: CommunityReport[];
  selectedHazard: GeologicalHazard | null;
  selectedReport: CommunityReport | null;
  userLocation: Coordinates | null;
  nearestAssessment: NearestHazardAssessment | null;
  is3DView: boolean;
  basemap: BasemapStyleId;
  pickLocationMode: boolean;
  motionPaused: boolean;
  onSelectHazard: (hazard: GeologicalHazard) => void;
  onSelectReport: (report: CommunityReport) => void;
  onMapPickLocation: (coords: Coordinates) => void;
}

function buildMapStyle(basemap: BasemapStyleId): maplibregl.StyleSpecification {
  const isTopo = basemap === "opentopomap";
  return {
    version: 8,
    sources: {
      "raster-tiles": {
        type: "raster",
        tiles: isTopo
          ? [
              "https://a.tile.opentopomap.org/{z}/{x}/{y}.png",
              "https://b.tile.opentopomap.org/{z}/{x}/{y}.png",
            ]
          : [
              "https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
              "https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
              "https://c.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
            ],
        tileSize: 256,
        attribution: isTopo
          ? "© OpenStreetMap contributors, SRTM | © OpenTopoMap (CC-BY-SA)"
          : "© OpenStreetMap contributors © CARTO",
      },
    },
    layers: [
      {
        id: "background-base",
        type: "background",
        paint: {
          "background-color": "#090D16",
        },
      },
      {
        id: "base-raster-layer",
        type: "raster",
        source: "raster-tiles",
        minzoom: 0,
        maxzoom: 19,
        paint: {
          "raster-opacity": isTopo ? 0.78 : 0.95,
          "raster-contrast": isTopo ? 0.1 : 0.08,
        },
      },
    ],
  };
}

function getMarkerPalette(hazard: GeologicalHazard): {
  bg: string;
  border: string;
  text: string;
  code: string;
  shouldPing: boolean;
} {
  if (hazard.kind === "volcano") {
    if (hazard.level === 4) {
      return {
        bg: "#4C0519",
        border: "#F43F5E",
        text: "#FECDD3",
        code: "IV",
        shouldPing: true,
      };
    }
    if (hazard.level === 3) {
      return {
        bg: "#431407",
        border: "#FB923C",
        text: "#FED7AA",
        code: "III",
        shouldPing: true,
      };
    }
    if (hazard.level === 2) {
      return {
        bg: "#422006",
        border: "#FACC15",
        text: "#FEF08A",
        code: "II",
        shouldPing: false,
      };
    }
    return {
      bg: "#064E3B",
      border: "#34D399",
      text: "#A7F3D0",
      code: "I",
      shouldPing: false,
    };
  }

  if (hazard.kind === "earthquake") {
    return {
      bg: "#431407",
      border: "#FB923C",
      text: "#FED7AA",
      code: `M${hazard.magnitude.toFixed(1)}`,
      shouldPing: hazard.magnitude >= 5.0,
    };
  }

  if (hazard.kind === "landslide") {
    return {
      bg: "#422006",
      border: "#FACC15",
      text: "#FEF08A",
      code: "GT",
      shouldPing: hazard.susceptibilityLevel === "TINGGI",
    };
  }

  return {
    bg: "#0E1525",
    border: "#38BDF8",
    text: "#E0F2FE",
    code: "TS",
    shouldPing: hazard.advisoryLevel !== "TIDAK_ADA",
  };
}

const RADIUS_SOURCE_ID = "geocare-hazard-radius-source";
const RADIUS_FILL_LAYER_ID = "geocare-hazard-radius-fill";
const RADIUS_LINE_LAYER_ID = "geocare-hazard-radius-line";
const HAVERSINE_SOURCE_ID = "geocare-haversine-line-source";
const HAVERSINE_LAYER_ID = "geocare-haversine-line-layer";

export function GeologicalMapCanvas({
  hazards,
  reports,
  selectedHazard,
  selectedReport,
  userLocation,
  nearestAssessment,
  is3DView,
  basemap,
  pickLocationMode,
  motionPaused,
  onSelectHazard,
  onSelectReport,
  onMapPickLocation,
}: GeologicalMapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const pickModeRef = useRef<boolean>(pickLocationMode);
  const onMapPickRef = useRef(onMapPickLocation);
  const appliedBasemapRef = useRef<BasemapStyleId>(basemap);
  const [mapReady, setMapReady] = useState(false);

  pickModeRef.current = pickLocationMode;
  onMapPickRef.current = onMapPickLocation;

  const prefersReducedMotion = () =>
    motionPaused ||
    (typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) {
      return;
    }

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: buildMapStyle(basemap),
      center: [112.2, -7.55],
      zoom: 5.5,
      pitch: is3DView ? 45 : 0,
      bearing: is3DView ? -10 : 0,
      maxPitch: 65,
      attributionControl: false,
    });

    map.addControl(
      new maplibregl.NavigationControl({
        visualizePitch: true,
        showCompass: true,
        showZoom: true,
      }),
      "bottom-right"
    );

    map.addControl(
      new maplibregl.AttributionControl({ compact: true }),
      "bottom-left"
    );

    map.on("load", () => {
      setMapReady(true);
    });

    map.on("click", (event) => {
      if (!pickModeRef.current) {
        return;
      }
      onMapPickRef.current({
        latitude: Number(event.lngLat.lat.toFixed(4)),
        longitude: Number(event.lngLat.lng.toFixed(4)),
      });
    });

    mapRef.current = map;

    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
    // Map initializes once on mount; dynamic props synchronize in dedicated effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || appliedBasemapRef.current === basemap) {
      return;
    }
    appliedBasemapRef.current = basemap;
    setMapReady(false);
    map.setStyle(buildMapStyle(basemap));
    map.once("styledata", () => {
      setMapReady(true);
    });
  }, [basemap]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) {
      return;
    }
    const targetPitch = is3DView ? 45 : 0;
    const targetBearing = is3DView ? -10 : 0;
    if (prefersReducedMotion()) {
      map.jumpTo({ pitch: targetPitch, bearing: targetBearing });
    } else {
      map.easeTo({
        pitch: targetPitch,
        bearing: targetBearing,
        duration: 650,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [is3DView, motionPaused]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedHazard) {
      return;
    }
    const destination: [number, number] = [
      selectedHazard.coordinates.longitude,
      selectedHazard.coordinates.latitude,
    ];
    const zoom = selectedHazard.kind === "volcano" ? 10.6 : 9.2;

    if (prefersReducedMotion()) {
      map.jumpTo({
        center: destination,
        zoom,
        pitch: is3DView ? 48 : 0,
      });
    } else {
      map.flyTo({
        center: destination,
        zoom,
        pitch: is3DView ? 48 : 0,
        bearing: is3DView ? -14 : 0,
        speed: 1.25,
        curve: 1.35,
        essential: true,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedHazard]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedReport) {
      return;
    }
    const destination: [number, number] = [
      selectedReport.coordinates.longitude,
      selectedReport.coordinates.latitude,
    ];
    if (prefersReducedMotion()) {
      map.jumpTo({ center: destination, zoom: 11.4 });
    } else {
      map.flyTo({
        center: destination,
        zoom: 11.4,
        pitch: is3DView ? 45 : 0,
        speed: 1.25,
        essential: true,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedReport]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) {
      return;
    }

    markersRef.current.forEach((marker) => marker.remove());
    markersRef.current = [];

    hazards.forEach((hazard) => {
      const palette = getMarkerPalette(hazard);
      const isSelected = selectedHazard?.id === hazard.id;
      const title = getHazardTitle(hazard);
      const badge = getHazardStatusBadgeText(hazard);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "geocare-map-marker group";
      btn.setAttribute("aria-label", `${title}, ${badge}. Klik untuk detail.`);
      btn.style.cssText = [
        "position: relative",
        "display: inline-flex",
        "align-items: center",
        "justify-content: center",
        "min-width: 44px",
        "min-height: 44px",
        "background: transparent",
        "border: 0",
        "padding: 0",
        "cursor: pointer",
      ].join(";");

      if ((palette.shouldPing || isSelected) && !motionPaused) {
        const ring = document.createElement("span");
        ring.className = "geocare-marker-ping";
        ring.style.borderColor = palette.border;
        btn.appendChild(ring);
      }

      const core = document.createElement("span");
      core.textContent = palette.code;
      core.style.cssText = [
        `background: ${palette.bg}`,
        `color: ${palette.text}`,
        `border: 2px solid ${isSelected ? "#F1F5F9" : palette.border}`,
        "border-radius: 6px",
        "padding: 3px 7px",
        "font-family: var(--font-jetbrains-mono), ui-monospace, monospace",
        "font-size: 11px",
        "font-weight: 700",
        "line-height: 1.2",
        `transform: ${isSelected ? "scale(1.14)" : "scale(1)"}`,
        "transition: transform 150ms ease",
      ].join(";");
      btn.appendChild(core);

      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        onSelectHazard(hazard);
      });

      const marker = new maplibregl.Marker({ element: btn, anchor: "center" })
        .setLngLat([hazard.coordinates.longitude, hazard.coordinates.latitude])
        .addTo(map);

      markersRef.current.push(marker);
    });

    reports.forEach((report) => {
      const isSelected = selectedReport?.id === report.id;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "geocare-map-marker";
      btn.setAttribute(
        "aria-label",
        `Laporan warga: ${report.title} di ${report.locationName}`
      );
      btn.style.cssText = [
        "position: relative",
        "display: inline-flex",
        "align-items: center",
        "justify-content: center",
        "min-width: 44px",
        "min-height: 44px",
        "background: transparent",
        "border: 0",
        "padding: 0",
        "cursor: pointer",
      ].join(";");

      const core = document.createElement("span");
      core.textContent = "LP";
      core.style.cssText = [
        "background: #0E1525",
        "color: #E0F2FE",
        `border: 2px solid ${isSelected ? "#F1F5F9" : "#38BDF8"}`,
        "border-radius: 9999px",
        "width: 28px",
        "height: 28px",
        "display: inline-flex",
        "align-items: center",
        "justify-content: center",
        "font-family: var(--font-jetbrains-mono), ui-monospace, monospace",
        "font-size: 10px",
        "font-weight: 700",
      ].join(";");
      btn.appendChild(core);

      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        onSelectReport(report);
      });

      const marker = new maplibregl.Marker({ element: btn, anchor: "center" })
        .setLngLat([report.coordinates.longitude, report.coordinates.latitude])
        .addTo(map);

      markersRef.current.push(marker);
    });
  }, [
    hazards,
    reports,
    selectedHazard,
    selectedReport,
    motionPaused,
    onSelectHazard,
    onSelectReport,
  ]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) {
      return;
    }

    userMarkerRef.current?.remove();
    userMarkerRef.current = null;

    if (!userLocation) {
      return;
    }

    const pin = document.createElement("div");
    pin.setAttribute("role", "img");
    pin.setAttribute(
      "aria-label",
      `Titik lokasi Anda (${userLocation.latitude}, ${userLocation.longitude})`
    );
    pin.style.cssText = [
      "width: 22px",
      "height: 22px",
      "border-radius: 9999px",
      "background: #34D399",
      "border: 3px solid #090D16",
      "box-shadow: 0 0 0 2px #F1F5F9",
    ].join(";");

    userMarkerRef.current = new maplibregl.Marker({
      element: pin,
      anchor: "center",
    })
      .setLngLat([userLocation.longitude, userLocation.latitude])
      .addTo(map);
  }, [userLocation]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) {
      return;
    }

    const activeHazardForRadius =
      nearestAssessment?.hazard || selectedHazard || null;

    const circleFeatures: GeoJSON.Feature<GeoJSON.Polygon>[] = [];
    let strokeColor = "#FB923C";

    if (activeHazardForRadius) {
      const radiusKm = getHazardRadiusKm(activeHazardForRadius);
      circleFeatures.push(
        createGeoJsonCircle(activeHazardForRadius.coordinates, radiusKm)
      );
      strokeColor = getMarkerPalette(activeHazardForRadius).border;
    }

    const circleCollection: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: circleFeatures,
    };

    const existingRadiusSource = map.getSource(
      RADIUS_SOURCE_ID
    ) as maplibregl.GeoJSONSource | undefined;

    if (existingRadiusSource) {
      existingRadiusSource.setData(circleCollection);
      if (map.getLayer(RADIUS_FILL_LAYER_ID)) {
        map.setPaintProperty(RADIUS_FILL_LAYER_ID, "fill-color", strokeColor);
      }
      if (map.getLayer(RADIUS_LINE_LAYER_ID)) {
        map.setPaintProperty(RADIUS_LINE_LAYER_ID, "line-color", strokeColor);
      }
    } else {
      map.addSource(RADIUS_SOURCE_ID, {
        type: "geojson",
        data: circleCollection,
      });
      map.addLayer({
        id: RADIUS_FILL_LAYER_ID,
        type: "fill",
        source: RADIUS_SOURCE_ID,
        paint: {
          "fill-color": strokeColor,
          "fill-opacity": 0.16,
        },
      });
      map.addLayer({
        id: RADIUS_LINE_LAYER_ID,
        type: "line",
        source: RADIUS_SOURCE_ID,
        paint: {
          "line-color": strokeColor,
          "line-width": 2,
          "line-dasharray": [3, 2],
        },
      });
    }

    const lineFeatures: GeoJSON.Feature<GeoJSON.LineString>[] = [];
    if (userLocation && nearestAssessment) {
      lineFeatures.push({
        type: "Feature",
        properties: {},
        geometry: {
          type: "LineString",
          coordinates: [
            [userLocation.longitude, userLocation.latitude],
            [
              nearestAssessment.hazard.coordinates.longitude,
              nearestAssessment.hazard.coordinates.latitude,
            ],
          ],
        },
      });
    }

    const lineCollection: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: lineFeatures,
    };

    const existingLineSource = map.getSource(
      HAVERSINE_SOURCE_ID
    ) as maplibregl.GeoJSONSource | undefined;

    if (existingLineSource) {
      existingLineSource.setData(lineCollection);
    } else {
      map.addSource(HAVERSINE_SOURCE_ID, {
        type: "geojson",
        data: lineCollection,
      });
      map.addLayer({
        id: HAVERSINE_LAYER_ID,
        type: "line",
        source: HAVERSINE_SOURCE_ID,
        paint: {
          "line-color": "#34D399",
          "line-width": 2.25,
          "line-dasharray": [2, 2],
        },
      });
    }
  }, [mapReady, selectedHazard, userLocation, nearestAssessment]);

  return (
    <div className="relative h-full w-full bg-tactical-canvas">
      <div
        ref={containerRef}
        className={`h-full w-full ${pickLocationMode ? "cursor-crosshair" : ""}`}
        aria-label="Peta interaktif 3D pemantauan bahaya geologi Indonesia"
      />
      {pickLocationMode && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none absolute left-1/2 top-3 z-20 -translate-x-1/2 rounded-md border border-tactical-accent bg-tactical-panel px-3.5 py-2 text-xs font-medium text-tactical-ink shadow-md"
        >
          Mode pilih titik aktif: klik area mana pun pada peta untuk menghitung jarak Haversine ke pusat bahaya terdekat.
        </div>
      )}
    </div>
  );
}
