"use client";

import React, { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import {
  calculateHaversineKm,
  INDONESIA_MAP_BOUNDS,
  type NearestHazardAssessment,
} from "@/lib/geo";
import {
  buildHazardZonesFeatureCollection,
  createZonePopupElement,
  type HazardZoneProperties,
} from "@/components/map/hazardZones";
import {
  ensureHypsometricProtocolRegistered,
  HYPSOMETRIC_ATTRIBUTION,
  HYPSOMETRIC_TILE_URL,
  TERRARIUM_DEM_TILE_URL,
  TOPO_REFERENCE_OVERLAY_URL,
} from "@/components/map/hypsometricProtocol";
import { WindFlowOverlay } from "@/components/map/WindFlowOverlay";
import {
  createHazardPopupElement,
  createReportPopupElement,
  ensureMarkerIconsLoaded,
  getHazardVisualMeta,
  getMarkerIconId,
  getReportVisualMeta,
} from "@/components/map/markerIcons";
import type {
  CommunityReport,
  Coordinates,
  GeologicalHazard,
} from "@/types/geology";
import type { FlightPosition } from "@/types/flights";

export type BasemapStyleId =
  | "esri-world-topo"
  | "osm-standard";

export type WmsLayerId =
  | "pmbgi:krb_tsunami_indonesia"
  | "stakeholder_pvmbg:Jabar_Zonasi";

export const PVMBG_WMS_LAYERS: { id: WmsLayerId; label: string }[] = [
  {
    id: "pmbgi:krb_tsunami_indonesia",
    label: "KRB Tsunami Indonesia",
  },
  {
    id: "stakeholder_pvmbg:Jabar_Zonasi",
    label: "Zonasi Geologi Jawa Barat",
  },
];

const WMS_SOURCE_ID = "pvmbg-wms-source";
const WMS_LAYER_ID = "pvmbg-wms-layer";
const FLIGHT_ROUTES_SOURCE_ID = "geocare-flight-routes-source";
const FLIGHT_ROUTES_LAYER_ID = "geocare-flight-routes-layer";

const EMPTY_FLIGHT_ROUTES: GeoJSON.FeatureCollection<GeoJSON.LineString> = {
  type: "FeatureCollection",
  features: [],
};

interface GeologicalMapCanvasProps {
  hazards: GeologicalHazard[];
  reports: CommunityReport[];
  selectedHazard: GeologicalHazard | null;
  selectedReport: CommunityReport | null;
  userLocation: Coordinates | null;
  nearestAssessment: NearestHazardAssessment | null;
  is3DView: boolean;
  basemap: BasemapStyleId;
  activeWmsLayer: WmsLayerId | null;
  showHazardZones?: boolean;
  showWindLayer?: boolean;
  pickLocationMode: boolean;
  motionPaused: boolean;
  onSelectHazard: (hazard: GeologicalHazard) => void;
  onOpenHazardDetail?: (hazard: GeologicalHazard) => void;
  onSelectReport: (report: CommunityReport) => void;
  onMapPickLocation: (coords: Coordinates) => void;
  flights?: FlightPosition[];
  flightRoutes?: GeoJSON.FeatureCollection<GeoJSON.LineString>;
  selectedFlightId?: string | null;
  showFlightMarkers?: boolean;
  showFlightRoutes?: boolean;
  onSelectFlight?: (icao24: string) => void;
}

function resolveMapStyle(
  basemap: BasemapStyleId
): string | maplibregl.StyleSpecification {
  const isTopo = basemap === "esri-world-topo";
  if (isTopo) {
    ensureHypsometricProtocolRegistered();
    return {
      version: 8,
      glyphs: "https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf",
      sources: {
        "hypsometric-dem": {
          type: "raster",
          tiles: [HYPSOMETRIC_TILE_URL],
          tileSize: 256,
          maxzoom: 14,
          attribution: HYPSOMETRIC_ATTRIBUTION,
        },
        "terrain-dem": {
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
      },
      layers: [
        {
          id: "background-base",
          type: "background",
          paint: {
            "background-color": "#2F5E82",
          },
        },
        {
          id: "base-raster-layer",
          type: "raster",
          source: "hypsometric-dem",
          minzoom: 0,
          maxzoom: 19,
          paint: {
            "raster-opacity": 1,
          },
        },
        {
          id: "dem-hillshade-layer",
          type: "hillshade",
          source: "terrain-dem",
          paint: {
            "hillshade-exaggeration": 0.42,
            "hillshade-illumination-direction": 315,
            "hillshade-shadow-color": "#1E293B",
            "hillshade-highlight-color": "#F8FAFC",
            "hillshade-accent-color": "#334155",
          },
        },
        {
          id: "topo-reference-overlay",
          type: "raster",
          source: "topo-labels",
          minzoom: 0,
          maxzoom: 19,
          paint: {
            "raster-opacity": 0.85,
          },
        },
      ],
    };
  }

  return {
    version: 8,
    glyphs: "https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf",
    sources: {
      "raster-tiles": {
        type: "raster",
        tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
        tileSize: 256,
        maxzoom: 19,
        attribution: "© OpenStreetMap contributors",
      },
    },
    layers: [
      {
        id: "background-base",
        type: "background",
        paint: {
          "background-color": "#F8FAFC",
        },
      },
      {
        id: "base-raster-layer",
        type: "raster",
        source: "raster-tiles",
        minzoom: 0,
        maxzoom: 19,
        paint: {
          "raster-opacity": 0.96,
        },
      },
    ],
  };
}

const RADIUS_SOURCE_ID = "geocare-hazard-radius-source";
const RADIUS_FILL_LAYER_ID = "geocare-hazard-radius-fill";
const RADIUS_LINE_LAYER_ID = "geocare-hazard-radius-line";
const HAVERSINE_SOURCE_ID = "geocare-haversine-line-source";
const HAVERSINE_LAYER_ID = "geocare-haversine-line-layer";

const HAZARDS_SOURCE_ID = "geocare-hazards-source";
const HAZARD_CLUSTERS_LAYER_ID = "geocare-hazard-clusters";
const HAZARD_CLUSTER_COUNT_LAYER_ID = "geocare-hazard-cluster-count";
const HAZARD_PULSE_HALO_LAYER_ID = "geocare-hazard-pulse-halo";
const HAZARD_SELECTED_HALO_LAYER_ID = "geocare-hazard-selected-halo";
const HAZARD_POINTS_LAYER_ID = "geocare-hazard-points";
const HAZARD_LABELS_LAYER_ID = "geocare-hazard-labels";

const REPORTS_SOURCE_ID = "geocare-reports-source";
const REPORT_CLUSTERS_LAYER_ID = "geocare-report-clusters";
const REPORT_CLUSTER_COUNT_LAYER_ID = "geocare-report-cluster-count";
const REPORT_SELECTED_HALO_LAYER_ID = "geocare-report-selected-halo";
const REPORT_POINTS_LAYER_ID = "geocare-report-points";

function buildHazardsFeatureCollection(
  hazards: GeologicalHazard[]
): GeoJSON.FeatureCollection<GeoJSON.Point> {
  return {
    type: "FeatureCollection",
    features: hazards.map((hazard) => {
      const meta = getHazardVisualMeta(hazard);
      return {
        type: "Feature",
        geometry: {
          type: "Point",
          coordinates: [
            hazard.coordinates.longitude,
            hazard.coordinates.latitude,
          ],
        },
        properties: {
          id: hazard.id,
          kind: hazard.kind,
          variant: meta.variant,
          iconId: getMarkerIconId(hazard.kind, meta.variant),
          severity: meta.severity,
          borderColor: meta.border,
          shouldPing: meta.shouldPing,
          shortLabel: meta.shortLabel,
        },
      };
    }),
  };
}

function buildReportsFeatureCollection(
  reports: CommunityReport[]
): GeoJSON.FeatureCollection<GeoJSON.Point> {
  const meta = getReportVisualMeta();
  return {
    type: "FeatureCollection",
    features: reports.map((report) => ({
      type: "Feature",
      geometry: {
        type: "Point",
        coordinates: [
          report.coordinates.longitude,
          report.coordinates.latitude,
        ],
      },
      properties: {
        id: report.id,
        kind: "report",
        iconId: getMarkerIconId("report", meta.variant),
        borderColor: meta.border,
        shortLabel: report.title,
      },
    })),
  };
}

export function GeologicalMapCanvas({
  hazards,
  reports,
  selectedHazard,
  selectedReport,
  userLocation,
  nearestAssessment,
  is3DView,
  basemap,
  activeWmsLayer,
  showHazardZones = true,
  showWindLayer = false,
  pickLocationMode,
  motionPaused,
  onSelectHazard,
  onOpenHazardDetail,
  onSelectReport,
  onMapPickLocation,
  flights = [],
  flightRoutes,
  selectedFlightId = null,
  showFlightMarkers = false,
  showFlightRoutes = false,
  onSelectFlight,
}: GeologicalMapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const flightMarkersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const pickModeRef = useRef<boolean>(pickLocationMode);
  const onMapPickRef = useRef(onMapPickLocation);
  const hazardsRef = useRef<GeologicalHazard[]>(hazards);
  const reportsRef = useRef<CommunityReport[]>(reports);
  const onSelectHazardRef = useRef(onSelectHazard);
  const onOpenHazardDetailRef = useRef(onOpenHazardDetail);
  const onSelectReportRef = useRef(onSelectReport);
  const onSelectFlightRef = useRef(onSelectFlight);
  const appliedBasemapRef = useRef<BasemapStyleId>(basemap);
  const previousSelectedHazardIdRef = useRef(selectedHazard?.id ?? null);
  const [styleRevision, setStyleRevision] = useState(0);

  pickModeRef.current = pickLocationMode;
  onMapPickRef.current = onMapPickLocation;
  hazardsRef.current = hazards;
  reportsRef.current = reports;
  onSelectHazardRef.current = onSelectHazard;
  onOpenHazardDetailRef.current = onOpenHazardDetail;
  onSelectReportRef.current = onSelectReport;
  onSelectFlightRef.current = onSelectFlight;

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
      style: resolveMapStyle(basemap),
      center: [118, -2.5],
      zoom: 4,
      pitch: 0,
      bearing: 0,
      maxPitch: 65,
      maxBounds: [
        [INDONESIA_MAP_BOUNDS.west, INDONESIA_MAP_BOUNDS.south],
        [INDONESIA_MAP_BOUNDS.east, INDONESIA_MAP_BOUNDS.north],
      ],
      attributionControl: false,
    });

    map.once("load", () => {
      map.fitBounds(
        [
          [INDONESIA_MAP_BOUNDS.west, INDONESIA_MAP_BOUNDS.south],
          [INDONESIA_MAP_BOUNDS.east, INDONESIA_MAP_BOUNDS.north],
        ],
        { padding: 24, duration: 0 }
      );
      map.setMinZoom(map.getZoom());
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
      "top-left"
    );

    const bumpStyleRevision = () => {
      setStyleRevision((rev) => rev + 1);
    };

    map.on("style.load", bumpStyleRevision);
    map.once("load", bumpStyleRevision);

    const openHazardPopup = (hazard: GeologicalHazard) => {
      popupRef.current?.remove();
      const content = createHazardPopupElement(hazard, () => {
        (onOpenHazardDetailRef.current ?? onSelectHazardRef.current)(hazard);
      });
      popupRef.current = new maplibregl.Popup({
        closeButton: true,
        closeOnClick: true,
        maxWidth: "310px",
        offset: 18,
        className: "geocare-map-popup",
      })
        .setLngLat([hazard.coordinates.longitude, hazard.coordinates.latitude])
        .setDOMContent(content)
        .addTo(map);
    };

    const openReportPopup = (report: CommunityReport) => {
      popupRef.current?.remove();
      const content = createReportPopupElement(report);
      popupRef.current = new maplibregl.Popup({
        closeButton: true,
        closeOnClick: true,
        maxWidth: "300px",
        offset: 16,
        className: "geocare-map-popup",
      })
        .setLngLat([report.coordinates.longitude, report.coordinates.latitude])
        .setDOMContent(content)
        .addTo(map);
    };

    const interactiveLayerIds = [
      HAZARD_CLUSTERS_LAYER_ID,
      HAZARD_POINTS_LAYER_ID,
      REPORT_CLUSTERS_LAYER_ID,
      REPORT_POINTS_LAYER_ID,
    ];

    const openZonePopup = (
      lngLat: maplibregl.LngLatLike,
      props: HazardZoneProperties
    ) => {
      popupRef.current?.remove();
      const content = createZonePopupElement(props);
      popupRef.current = new maplibregl.Popup({
        closeButton: true,
        closeOnClick: true,
        maxWidth: "310px",
        offset: 12,
        className: "geocare-map-popup",
      })
        .setLngLat(lngLat)
        .setDOMContent(content)
        .addTo(map);
    };

    map.on("mousemove", (event) => {
      if (pickModeRef.current) {
        map.getCanvas().style.cursor = "crosshair";
        return;
      }
      const queryLayers = [
        ...interactiveLayerIds,
        RADIUS_FILL_LAYER_ID,
      ].filter((id) => Boolean(map.getLayer(id)));
      if (queryLayers.length === 0) {
        map.getCanvas().style.cursor = "";
        return;
      }
      const hits = map.queryRenderedFeatures(event.point, {
        layers: queryLayers,
      });
      map.getCanvas().style.cursor = hits.length > 0 ? "pointer" : "";
    });

    map.on("click", (event) => {
      if (pickModeRef.current) {
        onMapPickRef.current({
          latitude: Number(event.lngLat.lat.toFixed(4)),
          longitude: Number(event.lngLat.lng.toFixed(4)),
        });
        return;
      }

      const existingLayers = interactiveLayerIds.filter((id) =>
        Boolean(map.getLayer(id))
      );
      const markerHits =
        existingLayers.length > 0
          ? map.queryRenderedFeatures(event.point, { layers: existingLayers })
          : [];

      if (markerHits.length === 0) {
        if (map.getLayer(RADIUS_FILL_LAYER_ID)) {
          const zoneHits = map.queryRenderedFeatures(event.point, {
            layers: [RADIUS_FILL_LAYER_ID],
          });
          if (zoneHits.length > 0 && zoneHits[0].properties) {
            openZonePopup(
              event.lngLat,
              zoneHits[0].properties as unknown as HazardZoneProperties
            );
          }
        }
        return;
      }

      const hits = markerHits;

      const topHit = hits[0];
      const layerId = topHit.layer.id;
      const props = topHit.properties ?? {};

      if (
        (layerId === HAZARD_CLUSTERS_LAYER_ID ||
          layerId === REPORT_CLUSTERS_LAYER_ID) &&
        typeof props.cluster_id === "number"
      ) {
        const sourceId =
          layerId === HAZARD_CLUSTERS_LAYER_ID
            ? HAZARDS_SOURCE_ID
            : REPORTS_SOURCE_ID;
        const source = map.getSource(sourceId) as
          | maplibregl.GeoJSONSource
          | undefined;
        const coords = (topHit.geometry as GeoJSON.Point).coordinates as [
          number,
          number,
        ];
        if (!source) return;
        source
          .getClusterExpansionZoom(props.cluster_id)
          .then((zoom) => {
            map.easeTo({
              center: coords,
              zoom: Math.min(zoom + 0.35, 15),
              duration: prefersReducedMotion() ? 0 : 450,
            });
          })
          .catch(() => {});
        return;
      }

      if (layerId === HAZARD_POINTS_LAYER_ID && typeof props.id === "string") {
        const hazard = hazardsRef.current.find((h) => h.id === props.id);
        if (hazard) {
          onSelectHazardRef.current(hazard);
          openHazardPopup(hazard);
        }
        return;
      }

      if (layerId === REPORT_POINTS_LAYER_ID && typeof props.id === "string") {
        const report = reportsRef.current.find((r) => r.id === props.id);
        if (report) {
          onSelectReportRef.current(report);
          openReportPopup(report);
        }
      }
    });

    mapRef.current = map;

    return () => {
      popupRef.current?.remove();
      popupRef.current = null;
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      flightMarkersRef.current.forEach((marker) => marker.remove());
      flightMarkersRef.current.clear();
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || appliedBasemapRef.current === basemap) {
      return;
    }
    appliedBasemapRef.current = basemap;
    map.setStyle(resolveMapStyle(basemap));
  }, [basemap]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) {
      return;
    }
    const targetPitch = is3DView ? 45 : 0;
    const targetBearing = is3DView ? -8 : 0;
    if (prefersReducedMotion()) {
      map.jumpTo({ pitch: targetPitch, bearing: targetBearing });
    } else {
      map.easeTo({
        pitch: targetPitch,
        bearing: targetBearing,
        duration: 600,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [is3DView, motionPaused]);

  useEffect(() => {
    const previousSelectedHazardId = previousSelectedHazardIdRef.current;
    previousSelectedHazardIdRef.current = selectedHazard?.id ?? null;
    const map = mapRef.current;
    if (
      !map ||
      !selectedHazard ||
      selectedHazard.id === previousSelectedHazardId
    ) {
      return;
    }
    const destination: [number, number] = [
      selectedHazard.coordinates.longitude,
      selectedHazard.coordinates.latitude,
    ];
    const zoom = selectedHazard.kind === "volcano" ? 10.5 : 9.2;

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
        bearing: is3DView ? -12 : 0,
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
    if (!map || styleRevision === 0) {
      return;
    }

    let cancelled = false;

    const syncClusteredLayers = async () => {
      await ensureMarkerIconsLoaded(map);
      if (cancelled || mapRef.current !== map) {
        return;
      }

      const hazardCollection = buildHazardsFeatureCollection(hazards);
      const existingHazardSource = map.getSource(HAZARDS_SOURCE_ID) as
        | maplibregl.GeoJSONSource
        | undefined;

      if (existingHazardSource) {
        existingHazardSource.setData(hazardCollection);
      } else {
        map.addSource(HAZARDS_SOURCE_ID, {
          type: "geojson",
          data: hazardCollection,
          cluster: true,
          clusterRadius: 46,
          clusterMaxZoom: 9,
          clusterProperties: {
            maxSeverity: ["max", ["get", "severity"]],
          },
        });

        map.addLayer({
          id: HAZARD_CLUSTERS_LAYER_ID,
          type: "circle",
          source: HAZARDS_SOURCE_ID,
          filter: ["has", "point_count"],
          paint: {
            "circle-color": [
              "match",
              ["get", "maxSeverity"],
              4,
              "#4C0519",
              3,
              "#431407",
              2,
              "#422006",
              "#064E3B",
            ],
            "circle-stroke-color": [
              "match",
              ["get", "maxSeverity"],
              4,
              "#F43F5E",
              3,
              "#FB923C",
              2,
              "#FACC15",
              "#34D399",
            ],
            "circle-stroke-width": 2.25,
            "circle-radius": [
              "step",
              ["get", "point_count"],
              16,
              10,
              20,
              30,
              24,
            ],
            "circle-opacity": 0.94,
          },
        });

        map.addLayer({
          id: HAZARD_CLUSTER_COUNT_LAYER_ID,
          type: "symbol",
          source: HAZARDS_SOURCE_ID,
          filter: ["has", "point_count"],
          layout: {
            "text-field": ["get", "point_count_abbreviated"],
            "text-size": 12,
            "text-font": ["Open Sans Bold"],
            "text-allow-overlap": true,
          },
          paint: {
            "text-color": "#F8FAFC",
          },
        });

        map.addLayer({
          id: HAZARD_PULSE_HALO_LAYER_ID,
          type: "circle",
          source: HAZARDS_SOURCE_ID,
          filter: [
            "all",
            ["!", ["has", "point_count"]],
            ["==", ["get", "shouldPing"], true],
          ],
          paint: {
            "circle-radius": 20,
            "circle-color": "transparent",
            "circle-stroke-color": ["get", "borderColor"],
            "circle-stroke-width": 2,
            "circle-stroke-opacity": 0.35,
          },
        });

        map.addLayer({
          id: HAZARD_SELECTED_HALO_LAYER_ID,
          type: "circle",
          source: HAZARDS_SOURCE_ID,
          filter: ["==", ["get", "id"], selectedHazard?.id ?? ""],
          paint: {
            "circle-radius": 22,
            "circle-color": "transparent",
            "circle-stroke-color": "#F8FAFC",
            "circle-stroke-width": 2.5,
            "circle-stroke-opacity": 0.95,
          },
        });

        map.addLayer({
          id: HAZARD_POINTS_LAYER_ID,
          type: "symbol",
          source: HAZARDS_SOURCE_ID,
          filter: ["!", ["has", "point_count"]],
          layout: {
            "icon-image": ["get", "iconId"],
            "icon-anchor": "center",
            "icon-pitch-alignment": "viewport",
            "icon-rotation-alignment": "viewport",
            "icon-allow-overlap": true,
            "icon-ignore-placement": true,
            "icon-size": [
              "interpolate",
              ["linear"],
              ["zoom"],
              4,
              0.84,
              7,
              1.0,
              10,
              1.16,
              13,
              1.28,
            ],
          },
        });

        map.addLayer({
          id: HAZARD_LABELS_LAYER_ID,
          type: "symbol",
          source: HAZARDS_SOURCE_ID,
          minzoom: 8.5,
          filter: ["!", ["has", "point_count"]],
          layout: {
            "text-field": ["get", "shortLabel"],
            "text-font": ["Open Sans Bold"],
            "text-size": 11,
            "text-offset": [0, 1.65],
            "text-anchor": "top",
            "text-optional": true,
            "text-allow-overlap": false,
          },
          paint: {
            "text-color": "#F8FAFC",
            "text-halo-color": "#0B1120",
            "text-halo-width": 1.6,
          },
        });
      }

      const reportCollection = buildReportsFeatureCollection(reports);
      const existingReportSource = map.getSource(REPORTS_SOURCE_ID) as
        | maplibregl.GeoJSONSource
        | undefined;

      if (existingReportSource) {
        existingReportSource.setData(reportCollection);
      } else {
        map.addSource(REPORTS_SOURCE_ID, {
          type: "geojson",
          data: reportCollection,
          cluster: true,
          clusterRadius: 38,
          clusterMaxZoom: 10,
        });

        map.addLayer({
          id: REPORT_CLUSTERS_LAYER_ID,
          type: "circle",
          source: REPORTS_SOURCE_ID,
          filter: ["has", "point_count"],
          paint: {
            "circle-color": "#0F172A",
            "circle-stroke-color": "#2DD4BF",
            "circle-stroke-width": 2,
            "circle-radius": 15,
            "circle-opacity": 0.94,
          },
        });

        map.addLayer({
          id: REPORT_CLUSTER_COUNT_LAYER_ID,
          type: "symbol",
          source: REPORTS_SOURCE_ID,
          filter: ["has", "point_count"],
          layout: {
            "text-field": ["get", "point_count_abbreviated"],
            "text-size": 11,
            "text-font": ["Open Sans Bold"],
            "text-allow-overlap": true,
          },
          paint: {
            "text-color": "#CCFBF1",
          },
        });

        map.addLayer({
          id: REPORT_SELECTED_HALO_LAYER_ID,
          type: "circle",
          source: REPORTS_SOURCE_ID,
          filter: ["==", ["get", "id"], selectedReport?.id ?? ""],
          paint: {
            "circle-radius": 20,
            "circle-color": "transparent",
            "circle-stroke-color": "#F8FAFC",
            "circle-stroke-width": 2.25,
            "circle-stroke-opacity": 0.95,
          },
        });

        map.addLayer({
          id: REPORT_POINTS_LAYER_ID,
          type: "symbol",
          source: REPORTS_SOURCE_ID,
          filter: ["!", ["has", "point_count"]],
          layout: {
            "icon-image": ["get", "iconId"],
            "icon-anchor": "center",
            "icon-pitch-alignment": "viewport",
            "icon-rotation-alignment": "viewport",
            "icon-allow-overlap": true,
            "icon-ignore-placement": true,
            "icon-size": [
              "interpolate",
              ["linear"],
              ["zoom"],
              4,
              0.74,
              8,
              0.88,
              11,
              1.0,
            ],
          },
        });
      }
    };

    void syncClusteredLayers();

    return () => {
      cancelled = true;
    };
  }, [styleRevision, hazards, reports, selectedHazard?.id, selectedReport?.id]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleRevision === 0) {
      return;
    }
    if (map.getLayer(HAZARD_SELECTED_HALO_LAYER_ID)) {
      map.setFilter(HAZARD_SELECTED_HALO_LAYER_ID, [
        "==",
        ["get", "id"],
        selectedHazard?.id ?? "",
      ]);
    }
    if (map.getLayer(REPORT_SELECTED_HALO_LAYER_ID)) {
      map.setFilter(REPORT_SELECTED_HALO_LAYER_ID, [
        "==",
        ["get", "id"],
        selectedReport?.id ?? "",
      ]);
    }
  }, [styleRevision, selectedHazard?.id, selectedReport?.id]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleRevision === 0) {
      return;
    }

    if (prefersReducedMotion()) {
      if (map.getLayer(HAZARD_PULSE_HALO_LAYER_ID)) {
        map.setPaintProperty(HAZARD_PULSE_HALO_LAYER_ID, "circle-radius", 20);
        map.setPaintProperty(
          HAZARD_PULSE_HALO_LAYER_ID,
          "circle-stroke-opacity",
          0.35
        );
      }
      return;
    }

    let frameId = 0;
    const start = performance.now();

    const animate = (now: number) => {
      if (!mapRef.current || !map.getLayer(HAZARD_PULSE_HALO_LAYER_ID)) {
        frameId = requestAnimationFrame(animate);
        return;
      }
      const phase = ((now - start) % 2200) / 2200;
      const radius = 17 + phase * 9;
      const opacity = 0.45 * (1 - phase);
      map.setPaintProperty(HAZARD_PULSE_HALO_LAYER_ID, "circle-radius", radius);
      map.setPaintProperty(
        HAZARD_PULSE_HALO_LAYER_ID,
        "circle-stroke-opacity",
        opacity
      );
      frameId = requestAnimationFrame(animate);
    };

    frameId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frameId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [styleRevision, motionPaused]);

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
      "border: 3px solid #0B1120",
      "box-shadow: 0 0 0 2px #F8FAFC",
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
    if (!map || styleRevision === 0) {
      return;
    }

    const activeHazardForRadius =
      nearestAssessment?.hazard || selectedHazard || null;

    const zoneCollection = buildHazardZonesFeatureCollection(
      hazards,
      activeHazardForRadius
    );

    const beforeMarkerLayerId = map.getLayer(HAZARD_CLUSTERS_LAYER_ID)
      ? HAZARD_CLUSTERS_LAYER_ID
      : undefined;

    const visibility = showHazardZones ? "visible" : "none";

    const existingRadiusSource = map.getSource(
      RADIUS_SOURCE_ID
    ) as maplibregl.GeoJSONSource | undefined;

    if (existingRadiusSource) {
      existingRadiusSource.setData(zoneCollection);
      if (map.getLayer(RADIUS_FILL_LAYER_ID)) {
        map.setLayoutProperty(RADIUS_FILL_LAYER_ID, "visibility", visibility);
      }
      if (map.getLayer(RADIUS_LINE_LAYER_ID)) {
        map.setLayoutProperty(RADIUS_LINE_LAYER_ID, "visibility", visibility);
      }
    } else {
      map.addSource(RADIUS_SOURCE_ID, {
        type: "geojson",
        data: zoneCollection,
      });
      map.addLayer(
        {
          id: RADIUS_FILL_LAYER_ID,
          type: "fill",
          source: RADIUS_SOURCE_ID,
          layout: {
            visibility,
          },
          paint: {
            "fill-color": ["get", "fillColor"],
            "fill-opacity": ["get", "fillOpacity"],
          },
        },
        beforeMarkerLayerId
      );
      map.addLayer(
        {
          id: RADIUS_LINE_LAYER_ID,
          type: "line",
          source: RADIUS_SOURCE_ID,
          layout: {
            visibility,
          },
          paint: {
            "line-color": ["get", "lineColor"],
            "line-opacity": ["get", "lineOpacity"],
            "line-width": 1.75,
            "line-dasharray": [4, 2],
          },
        },
        beforeMarkerLayerId
      );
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
      map.addLayer(
        {
          id: HAVERSINE_LAYER_ID,
          type: "line",
          source: HAVERSINE_SOURCE_ID,
          paint: {
            "line-color": "#34D399",
            "line-width": 2.5,
            "line-dasharray": [2, 2],
          },
        },
        beforeMarkerLayerId
      );
    }
  }, [
    styleRevision,
    hazards,
    selectedHazard,
    userLocation,
    nearestAssessment,
    showHazardZones,
  ]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleRevision === 0) return;

    if (map.getLayer(WMS_LAYER_ID)) {
      map.removeLayer(WMS_LAYER_ID);
    }
    if (map.getSource(WMS_SOURCE_ID)) {
      map.removeSource(WMS_SOURCE_ID);
    }

    if (!activeWmsLayer) return;

    const tileUrl = `/api/magma/wms?service=WMS&request=GetMap&version=1.1.1&tiled=true&layers=${encodeURIComponent(
      activeWmsLayer
    )}&styles=&format=image/png&transparent=true&srs=EPSG:3857&width=256&height=256&bbox={bbox-epsg-3857}`;

    map.addSource(WMS_SOURCE_ID, {
      type: "raster",
      tiles: [tileUrl],
      tileSize: 256,
      minzoom: 4,
    });

    const beforeLayerId = map.getLayer(RADIUS_FILL_LAYER_ID)
      ? RADIUS_FILL_LAYER_ID
      : map.getLayer(HAZARD_CLUSTERS_LAYER_ID)
        ? HAZARD_CLUSTERS_LAYER_ID
        : undefined;

    map.addLayer(
      {
        id: WMS_LAYER_ID,
        type: "raster",
        source: WMS_SOURCE_ID,
        minzoom: 4,
        paint: {
          "raster-opacity": 0.72,
        },
      },
      beforeLayerId
    );

    if (activeWmsLayer === "stakeholder_pvmbg:Jabar_Zonasi") {
      map.flyTo({
        center: [107.6, -6.9],
        zoom: Math.max(map.getZoom(), 7.8),
        speed: 1.4,
        essential: true,
      });
    }
  }, [activeWmsLayer, styleRevision]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleRevision === 0) return;

    const KM_PER_DEG_LAT = 111.32;
    const MAX_COAST_SECONDS = 180;
    const TRAIL_PROJECT_SECONDS = 240; // ~4 min trailing wake when history < 2 polls
    const FORWARD_PROJECT_SECONDS = 900; // ~15 min projected forward heading
    const FORWARD_SAMPLE_STEP_SEC = 60;

    // Filter active elevated-status volcanoes (Level II Waspada, III Siaga, IV Awas)
    const activeVolcanoes = hazards.filter(
      (h): h is Extract<GeologicalHazard, { kind: "volcano" }> =>
        h.kind === "volcano" && h.level >= 2
    );

    const getVolcanoScreenBufferKm = (
      volc: Extract<GeologicalHazard, { kind: "volcano" }>
    ): number => {
      const base = volc.exclusionRadiusKm || 0;
      if (volc.level === 4) return Math.max(base * 4, 30);
      if (volc.level === 3) return Math.max(base * 3.5, 25);
      return Math.max(base * 3, 20);
    };

    const projectHeadingOffset = (
      flight: FlightPosition,
      deltaSeconds: number
    ): [number, number] => {
      const speed = flight.groundSpeedMetersPerSecond;
      const track = flight.trackDegrees;
      if (
        flight.onGround === true ||
        typeof speed !== "number" ||
        !Number.isFinite(speed) ||
        speed <= 1 ||
        typeof track !== "number" ||
        !Number.isFinite(track)
      ) {
        return [flight.longitude, flight.latitude];
      }
      const distKm = (speed * deltaSeconds) / 1000;
      const rad = (track * Math.PI) / 180;
      const cosLat = Math.max(Math.cos((flight.latitude * Math.PI) / 180), 0.15);
      const dLat = (distKm * Math.cos(rad)) / KM_PER_DEG_LAT;
      const dLng = (distKm * Math.sin(rad)) / (KM_PER_DEG_LAT * cosLat);
      return [flight.longitude + dLng, flight.latitude + dLat];
    };

    const projectAtOffset = (
      flight: FlightPosition,
      deltaSeconds: number
    ): [number, number] => {
      if (flight.isStale) {
        return [flight.longitude, flight.latitude];
      }
      return projectHeadingOffset(flight, deltaSeconds);
    };

    interface FlightVolcanoConflict {
      volcanoName: string;
      statusLabel: string;
      level: 2 | 3 | 4;
      minDistanceKm: number;
    }

    const detectForwardConflict = (
      flight: FlightPosition,
      elapsedSec: number
    ): FlightVolcanoConflict | null => {
      if (
        flight.onGround === true ||
        activeVolcanoes.length === 0 ||
        typeof flight.groundSpeedMetersPerSecond !== "number" ||
        flight.groundSpeedMetersPerSecond <= 5 ||
        typeof flight.trackDegrees !== "number"
      ) {
        return null;
      }

      let highest: FlightVolcanoConflict | null = null;
      for (
        let dt = 0;
        dt <= FORWARD_PROJECT_SECONDS;
        dt += FORWARD_SAMPLE_STEP_SEC
      ) {
        const [pLng, pLat] = projectHeadingOffset(
          flight,
          (flight.isStale ? 0 : elapsedSec) + dt
        );
        for (const volc of activeVolcanoes) {
          const bufferKm = getVolcanoScreenBufferKm(volc);
          const distKm = calculateHaversineKm(
            { latitude: pLat, longitude: pLng },
            volc.coordinates
          );
          if (distKm <= bufferKm) {
            if (
              !highest ||
              volc.level > highest.level ||
              (volc.level === highest.level && distKm < highest.minDistanceKm)
            ) {
              highest = {
                volcanoName: volc.name,
                statusLabel: volc.statusLabel,
                level: volc.level as 2 | 3 | 4,
                minDistanceKm: Number(distKm.toFixed(1)),
              };
            }
          }
        }
      }
      return highest;
    };

    const recordedRoutes = flightRoutes ?? EMPTY_FLIGHT_ROUTES;
    const recordedIcaos = new Set(
      recordedRoutes.features
        .map((f) => (f.properties as { icao24?: string } | null)?.icao24)
        .filter((id): id is string => typeof id === "string")
    );

    const buildRoutesGeoJson = (nowSec: number): GeoJSON.FeatureCollection => {
      const features: GeoJSON.Feature[] = recordedRoutes.features.map((f) => ({
        ...f,
        properties: {
          ...(f.properties ?? {}),
          segmentKind: "recorded",
          riskLevel: 0,
        },
      }));

      for (const flight of flights) {
        if (
          flight.onGround === true ||
          typeof flight.groundSpeedMetersPerSecond !== "number" ||
          flight.groundSpeedMetersPerSecond <= 5 ||
          typeof flight.trackDegrees !== "number"
        ) {
          continue;
        }
        const elapsed = Math.max(
          0,
          Math.min(nowSec - flight.positionTime, MAX_COAST_SECONDS)
        );
        const lineAnchorOffset = flight.isStale ? 0 : elapsed;
        const currentCoord = projectAtOffset(flight, elapsed);

        // Trailing wake segment if no recorded >= 2-point history exists yet
        if (!recordedIcaos.has(flight.icao24)) {
          const startCoord = projectHeadingOffset(
            flight,
            lineAnchorOffset - TRAIL_PROJECT_SECONDS
          );
          features.push({
            type: "Feature",
            properties: {
              icao24: flight.icao24,
              callsign: flight.callsign,
              segmentKind: "trailing",
              riskLevel: 0,
            },
            geometry: {
              type: "LineString",
              coordinates: [startCoord, currentCoord],
            },
          });
        }

        // Projected forward flight path (~15 min ahead) with volcano proximity screening
        const forwardCoord = projectHeadingOffset(
          flight,
          lineAnchorOffset + FORWARD_PROJECT_SECONDS
        );
        const conflict = detectForwardConflict(flight, elapsed);
        features.push({
          type: "Feature",
          properties: {
            icao24: flight.icao24,
            callsign: flight.callsign,
            segmentKind: "forward",
            riskLevel: conflict ? conflict.level : 0,
            conflictVolcano: conflict?.volcanoName ?? null,
            conflictStatus: conflict?.statusLabel ?? null,
          },
          geometry: {
            type: "LineString",
            coordinates: [currentCoord, forwardCoord],
          },
        });
      }

      return { type: "FeatureCollection", features };
    };

    const initialNowSec = Date.now() / 1000;
    const routeCollection = buildRoutesGeoJson(initialNowSec);
    const routeSource = map.getSource(
      FLIGHT_ROUTES_SOURCE_ID
    ) as maplibregl.GeoJSONSource | undefined;
    if (routeSource) {
      routeSource.setData(routeCollection);
    } else {
      map.addSource(FLIGHT_ROUTES_SOURCE_ID, {
        type: "geojson",
        data: routeCollection,
      });
      const beforeLayer = map.getLayer(HAZARD_CLUSTERS_LAYER_ID)
        ? HAZARD_CLUSTERS_LAYER_ID
        : undefined;
      map.addLayer(
        {
          id: FLIGHT_ROUTES_LAYER_ID,
          type: "line",
          source: FLIGHT_ROUTES_SOURCE_ID,
          layout: {
            visibility: showFlightRoutes ? "visible" : "none",
            "line-cap": "round",
            "line-join": "round",
          },
          paint: {
            "line-color": [
              "match",
              ["get", "riskLevel"],
              4,
              "#EF4444", // Awas: merah
              3,
              "#F97316", // Siaga: oranye
              2,
              "#EAB308", // Waspada: kuning
              [
                "match",
                ["get", "segmentKind"],
                "forward",
                "#14B8A6", // Proyeksi aman: teal
                "trailing",
                "#38BDF8", // Estimasi jejak belakang: biru langit
                "#22D3EE", // Rekaman aktual: cyan
              ],
            ],
            "line-width": [
              "interpolate",
              ["linear"],
              ["zoom"],
              4,
              [
                "case",
                ["==", ["get", "icao24"], selectedFlightId ?? ""],
                4.2,
                [">=", ["get", "riskLevel"], 2],
                2.8,
                1.9,
              ],
              10,
              [
                "case",
                ["==", ["get", "icao24"], selectedFlightId ?? ""],
                5.4,
                [">=", ["get", "riskLevel"], 2],
                4.2,
                3.1,
              ],
            ],
            "line-opacity": [
              "case",
              ["==", ["get", "icao24"], selectedFlightId ?? ""],
              1,
              [">=", ["get", "riskLevel"], 2],
              0.92,
              ["==", ["get", "segmentKind"], "forward"],
              0.68,
              0.76,
            ],
            "line-dasharray": [3, 2],
          },
        },
        beforeLayer
      );
    }

    if (map.getLayer(FLIGHT_ROUTES_LAYER_ID)) {
      map.setLayoutProperty(
        FLIGHT_ROUTES_LAYER_ID,
        "visibility",
        showFlightRoutes ? "visible" : "none"
      );
      map.setPaintProperty(FLIGHT_ROUTES_LAYER_ID, "line-width", [
        "interpolate",
        ["linear"],
        ["zoom"],
        4,
        [
          "case",
          ["==", ["get", "icao24"], selectedFlightId ?? ""],
          4.2,
          [">=", ["get", "riskLevel"], 2],
          2.8,
          1.9,
        ],
        10,
        [
          "case",
          ["==", ["get", "icao24"], selectedFlightId ?? ""],
          5.4,
          [">=", ["get", "riskLevel"], 2],
          4.2,
          3.1,
        ],
      ]);
      map.setPaintProperty(FLIGHT_ROUTES_LAYER_ID, "line-opacity", [
        "case",
        ["==", ["get", "icao24"], selectedFlightId ?? ""],
        1,
        [">=", ["get", "riskLevel"], 2],
        0.92,
        ["==", ["get", "segmentKind"], "forward"],
        0.68,
        0.76,
      ]);
    }

    const visibleFlights = showFlightMarkers ? flights : [];
    const activeFlightIds = new Set(visibleFlights.map((flight) => flight.icao24));
    for (const [icao24, marker] of flightMarkersRef.current) {
      if (!activeFlightIds.has(icao24)) {
        marker.remove();
        flightMarkersRef.current.delete(icao24);
      }
    }

    for (const flight of visibleFlights) {
      const elapsed = Math.max(
        0,
        Math.min(initialNowSec - flight.positionTime, MAX_COAST_SECONDS)
      );
      const [lng, lat] = projectAtOffset(flight, elapsed);

      let marker = flightMarkersRef.current.get(flight.icao24);
      if (!marker) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "geocare-flight-marker";
        button.setAttribute("aria-label", `Detail pesawat ${flight.callsign ?? flight.icao24}`);
        button.innerHTML =
          '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5L21 16Z"/></svg>';
        button.addEventListener("click", (event) => {
          event.stopPropagation();
          onSelectFlightRef.current?.(flight.icao24);
        });
        marker = new maplibregl.Marker({
          element: button,
          anchor: "center",
        })
          .setLngLat([lng, lat])
          .addTo(map);
        flightMarkersRef.current.set(flight.icao24, marker);
      }

      const element = marker.getElement();
      const icon = element.querySelector("svg");
      const conflict = detectForwardConflict(flight, elapsed);
      const baseLabel = `${flight.callsign ?? flight.icao24} · ${flight.icao24}`;
      element.title = conflict
        ? `⚠️ ${baseLabel} — Proyeksi jalur ~${conflict.minDistanceKm} km dari ${conflict.volcanoName} (${conflict.statusLabel}). Screening ADS-B, bukan peringatan resmi VAAC.`
        : baseLabel;
      element.setAttribute(
        "aria-label",
        conflict
          ? `Detail pesawat ${flight.callsign ?? flight.icao24}, proyeksi mendekati ${conflict.volcanoName} ${conflict.statusLabel}`
          : `Detail pesawat ${flight.callsign ?? flight.icao24}`
      );
      if (conflict) {
        element.style.outline = `2px solid ${
          conflict.level === 4
            ? "#EF4444"
            : conflict.level === 3
              ? "#F97316"
              : "#EAB308"
        }`;
        element.style.outlineOffset = "2px";
        element.style.borderRadius = "9999px";
      } else {
        element.style.outline = "";
        element.style.outlineOffset = "";
      }
      element.classList.toggle("is-stale", flight.isStale);
      element.classList.toggle(
        "is-selected",
        flight.icao24 === selectedFlightId
      );
      if (icon) {
        icon.style.transform =
          flight.trackDegrees === null
            ? ""
            : `rotate(${flight.trackDegrees}deg)`;
      }
      marker.setLngLat([lng, lat]);
    }

    // Smooth dead-reckoning animation between OpenSky API polls (~10 fps)
    if (
      motionPaused ||
      (!showFlightMarkers && !showFlightRoutes) ||
      flights.length === 0
    ) {
      return;
    }

    let rafId = 0;
    let lastUpdateMs = 0;
    let lastRouteUpdateMs = 0;

    const tick = (nowMs: number) => {
      if (nowMs - lastUpdateMs >= 100) {
        lastUpdateMs = nowMs;
        const nowSec = Date.now() / 1000;

        if (showFlightMarkers) {
          for (const flight of visibleFlights) {
            const marker = flightMarkersRef.current.get(flight.icao24);
            if (!marker) continue;
            const elapsed = Math.max(
              0,
              Math.min(nowSec - flight.positionTime, MAX_COAST_SECONDS)
            );
            const [lng, lat] = projectAtOffset(flight, elapsed);
            marker.setLngLat([lng, lat]);
          }
        }

        if (showFlightRoutes && nowMs - lastRouteUpdateMs >= 1000) {
          lastRouteUpdateMs = nowMs;
          const src = map.getSource(
            FLIGHT_ROUTES_SOURCE_ID
          ) as maplibregl.GeoJSONSource | undefined;
          src?.setData(buildRoutesGeoJson(nowSec));
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [
    flights,
    flightRoutes,
    hazards,
    selectedFlightId,
    showFlightMarkers,
    showFlightRoutes,
    motionPaused,
    styleRevision,
  ]);

  const activeWmsMeta = activeWmsLayer
    ? PVMBG_WMS_LAYERS.find((l) => l.id === activeWmsLayer)
    : null;

  return (
    <div className="geocare-map-shell relative h-full w-full bg-tactical-canvas">
      <div
        ref={containerRef}
        className={`h-full w-full ${pickLocationMode ? "cursor-crosshair" : ""}`}
        aria-label="Peta interaktif 3D pemantauan bahaya geologi Indonesia"
      />
      <WindFlowOverlay
        map={mapRef.current}
        enabled={showWindLayer && styleRevision > 0}
        mode="indonesia"
      />
      {activeWmsMeta && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none absolute left-1/2 top-4 z-20 -translate-x-1/2 rounded-full border border-emerald-500/60 bg-[#0B1120]/95 px-4 py-1.5 text-xs font-semibold text-emerald-300 shadow-lg backdrop-blur-sm"
        >
          Layer KRB Aktif: {activeWmsMeta.label} · Cek tombol Legenda untuk grafik resmi PVMBG
        </div>
      )}
      {pickLocationMode && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none absolute left-1/2 top-4 z-20 -translate-x-1/2 rounded-full border border-tactical-accent bg-tactical-panel px-4 py-2 text-[13px] font-medium text-tactical-ink shadow-lg"
        >
          Klik titik mana pun di peta untuk mengukur jarak aman ke pusat bahaya terdekat
        </div>
      )}
    </div>
  );
}
