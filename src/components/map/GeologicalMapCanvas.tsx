"use client";

import React, { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import {
  createGeoJsonCircle,
  getHazardRadiusKm,
  INDONESIA_MAP_BOUNDS,
  type NearestHazardAssessment,
} from "@/lib/geo";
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
  pickLocationMode: boolean;
  motionPaused: boolean;
  onSelectHazard: (hazard: GeologicalHazard) => void;
  onSelectReport: (report: CommunityReport) => void;
  onMapPickLocation: (coords: Coordinates) => void;
}

function resolveMapStyle(
  basemap: BasemapStyleId
): string | maplibregl.StyleSpecification {
  const isTopo = basemap === "esri-world-topo";
  return {
    version: 8,
    glyphs: "https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf",
    sources: {
      "raster-tiles": {
        type: "raster",
        tiles: isTopo
          ? [
              "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
            ]
          : ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
        tileSize: 256,
        maxzoom: 19,
        attribution: isTopo
          ? "Tiles © Esri, HERE, Garmin, USGS, OpenStreetMap contributors"
          : "© OpenStreetMap contributors",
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
  pickLocationMode,
  motionPaused,
  onSelectHazard,
  onSelectReport,
  onMapPickLocation,
}: GeologicalMapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const pickModeRef = useRef<boolean>(pickLocationMode);
  const onMapPickRef = useRef(onMapPickLocation);
  const hazardsRef = useRef<GeologicalHazard[]>(hazards);
  const reportsRef = useRef<CommunityReport[]>(reports);
  const onSelectHazardRef = useRef(onSelectHazard);
  const onSelectReportRef = useRef(onSelectReport);
  const appliedBasemapRef = useRef<BasemapStyleId>(basemap);
  const previousSelectedHazardIdRef = useRef(selectedHazard?.id ?? null);
  const [styleRevision, setStyleRevision] = useState(0);

  pickModeRef.current = pickLocationMode;
  onMapPickRef.current = onMapPickLocation;
  hazardsRef.current = hazards;
  reportsRef.current = reports;
  onSelectHazardRef.current = onSelectHazard;
  onSelectReportRef.current = onSelectReport;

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
        onSelectHazardRef.current(hazard);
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

    map.on("mousemove", (event) => {
      if (pickModeRef.current) {
        map.getCanvas().style.cursor = "crosshair";
        return;
      }
      const existingLayers = interactiveLayerIds.filter((id) =>
        Boolean(map.getLayer(id))
      );
      if (existingLayers.length === 0) {
        map.getCanvas().style.cursor = "";
        return;
      }
      const hits = map.queryRenderedFeatures(event.point, {
        layers: existingLayers,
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
      if (existingLayers.length === 0) {
        return;
      }

      const hits = map.queryRenderedFeatures(event.point, {
        layers: existingLayers,
      });
      if (hits.length === 0) {
        return;
      }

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
              0.78,
              7,
              0.92,
              10,
              1.04,
              13,
              1.12,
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
    if (!map || styleRevision === 0 || !map.isStyleLoaded()) {
      return;
    }

    const activeHazardForRadius =
      nearestAssessment?.hazard || selectedHazard || null;

    const circleFeatures: GeoJSON.Feature<GeoJSON.Polygon>[] = [];
    let strokeColor = "#FB923C";

    if (activeHazardForRadius) {
      const radiusKm = getHazardRadiusKm(activeHazardForRadius);
      if (radiusKm > 0) {
        circleFeatures.push(
          createGeoJsonCircle(activeHazardForRadius.coordinates, radiusKm)
        );
        strokeColor = getHazardVisualMeta(activeHazardForRadius).border;
      }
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
          "fill-opacity": 0.18,
        },
      });
      map.addLayer({
        id: RADIUS_LINE_LAYER_ID,
        type: "line",
        source: RADIUS_SOURCE_ID,
        paint: {
          "line-color": strokeColor,
          "line-width": 2.25,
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
          "line-width": 2.5,
          "line-dasharray": [2, 2],
        },
      });
    }
  }, [styleRevision, selectedHazard, userLocation, nearestAssessment]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;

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
      minzoom: 7,
    });

    map.addLayer({
      id: WMS_LAYER_ID,
      type: "raster",
      source: WMS_SOURCE_ID,
      minzoom: 7,
      paint: {
        "raster-opacity": 0.72,
      },
    });
  }, [activeWmsLayer, styleRevision]);

  return (
    <div className="geocare-map-shell relative h-full w-full bg-tactical-canvas">
      <div
        ref={containerRef}
        className={`h-full w-full ${pickLocationMode ? "cursor-crosshair" : ""}`}
        aria-label="Peta interaktif 3D pemantauan bahaya geologi Indonesia"
      />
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
