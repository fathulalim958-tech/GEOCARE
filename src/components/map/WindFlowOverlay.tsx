"use client";

import React, { useEffect, useRef, useState } from "react";
import type maplibregl from "maplibre-gl";
import { Wind } from "lucide-react";

export interface WindVectorPoint {
  latitude: number;
  longitude: number;
  speedKmh: number;
  fromDeg: number;
  toDeg: number;
  fromLabel: string;
  toLabel: string;
  gustsKmh: number | null;
  time: string;
}

interface WindFlowOverlayProps {
  map: maplibregl.Map | null;
  enabled: boolean;
  mode: "indonesia" | "point";
  focusCoords?: { latitude: number; longitude: number };
  className?: string;
}

interface GeoParticle {
  lng: number;
  lat: number;
  prevScreenX: number | null;
  prevScreenY: number | null;
  age: number;
  maxAge: number;
}

/**
 * Inverse-distance weighted interpolation of wind components (u=East, v=North)
 * in geographic space so the wind field is strictly invariant to zoom, pan,
 * bearing, and pitch.
 */
function sampleWindFieldGeo(
  lng: number,
  lat: number,
  points: WindVectorPoint[]
): { u: number; v: number; speedKmh: number } | null {
  if (points.length === 0) return null;
  if (points.length === 1) {
    const pt = points[0];
    const rad = (pt.toDeg * Math.PI) / 180;
    return {
      u: Math.sin(rad) * pt.speedKmh,
      v: Math.cos(rad) * pt.speedKmh,
      speedKmh: pt.speedKmh,
    };
  }

  const cosLat = Math.max(Math.cos((lat * Math.PI) / 180), 0.15);
  let weightSum = 0;
  let uSum = 0;
  let vSum = 0;
  let sSum = 0;

  for (const pt of points) {
    const dLng = (lng - pt.longitude) * cosLat;
    const dLat = lat - pt.latitude;
    const distSq = dLng * dLng + dLat * dLat + 0.04; // soft floor avoids singularities
    const w = 1 / distSq;
    const rad = (pt.toDeg * Math.PI) / 180;

    weightSum += w;
    uSum += Math.sin(rad) * pt.speedKmh * w;
    vSum += Math.cos(rad) * pt.speedKmh * w;
    sSum += pt.speedKmh * w;
  }

  return {
    u: uSum / weightSum,
    v: vSum / weightSum,
    speedKmh: sSum / weightSum,
  };
}

function getWindColor(speedKmh: number): string {
  if (speedKmh >= 28) return "rgba(251, 191, 36, 0.80)"; // Amber
  if (speedKmh >= 15) return "rgba(110, 231, 183, 0.80)"; // Emerald
  return "rgba(224, 242, 254, 0.74)"; // Light cyan
}

function computeTargetParticleCount(width: number, height: number): number {
  // Proportional to viewport area, softly clamped for balanced density across screens
  const count = Math.round((width * height) / 9500);
  return Math.max(65, Math.min(count, 210));
}

function randomAge(): { age: number; maxAge: number } {
  return {
    age: 0,
    maxAge: 65 + Math.random() * 65,
  };
}

export function WindFlowOverlay({
  map,
  enabled,
  mode,
  focusCoords,
  className = "",
}: WindFlowOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [points, setPoints] = useState<WindVectorPoint[]>([]);
  const [status, setStatus] = useState<
    "IDLE" | "LOADING" | "AVAILABLE" | "UNAVAILABLE"
  >("IDLE");

  // Fetch real wind vectors from backend Open-Meteo proxy
  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;
    setStatus("LOADING");

    const url =
      mode === "indonesia"
        ? "/api/weather/wind?mode=indonesia"
        : `/api/weather/wind?mode=point&lat=${focusCoords?.latitude ?? -7.54}&lng=${focusCoords?.longitude ?? 110.44}`;

    fetch(url)
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { status?: string; points?: WindVectorPoint[] } | null) => {
        if (cancelled) return;
        if (
          json?.status === "AVAILABLE" &&
          Array.isArray(json.points) &&
          json.points.length > 0
        ) {
          setPoints(json.points);
          setStatus("AVAILABLE");
        } else {
          setPoints([]);
          setStatus("UNAVAILABLE");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPoints([]);
          setStatus("UNAVAILABLE");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, mode, focusCoords?.latitude, focusCoords?.longitude]);

  // Geographically anchored streamline animation synced to MapLibre projection
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !map || !enabled || points.length === 0) {
      if (canvas) {
        const ctx = canvas.getContext("2d");
        ctx?.clearRect(0, 0, canvas.width, canvas.height);
      }
      return;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let width = 1;
    let height = 1;
    let dpr = 1;
    let resizeDirty = true;
    let cameraDirty = false;
    let lastTimestamp = performance.now();

    const particles: GeoParticle[] = [];

    const spawnInView = (p: GeoParticle, randomInitialAge = false) => {
      const sx = Math.random() * width;
      const sy = Math.random() * height;
      const geo = map.unproject([sx, sy]);
      p.lng = geo.lng;
      p.lat = geo.lat;
      p.prevScreenX = sx;
      p.prevScreenY = sy;
      const timing = randomAge();
      p.age = randomInitialAge ? Math.random() * timing.maxAge : timing.age;
      p.maxAge = timing.maxAge;
    };

    const syncParticleCount = () => {
      const target = computeTargetParticleCount(width, height);
      while (particles.length < target) {
        const p: GeoParticle = {
          lng: 0,
          lat: 0,
          prevScreenX: null,
          prevScreenY: null,
          age: 0,
          maxAge: 90,
        };
        spawnInView(p, true);
        particles.push(p);
      }
      if (particles.length > target) {
        particles.length = target;
      }
    };

    const applyResize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      syncParticleCount();
      resizeDirty = false;
    };

    const onCameraChange = () => {
      cameraDirty = true;
    };

    const onResize = () => {
      resizeDirty = true;
    };

    map.on("move", onCameraChange);
    map.on("zoom", onCameraChange);
    map.on("rotate", onCameraChange);
    map.on("pitch", onCameraChange);
    map.on("resize", onResize);

    // Pre-allocate Reusable point objects to minimize GC pressure
    const frame = (now: number) => {
      const dt = Math.min(Math.max((now - lastTimestamp) / 16.667, 0.25), 2.5);
      lastTimestamp = now;

      if (resizeDirty) {
        applyResize();
      }

      if (cameraDirty) {
        // Gently fade previous trails and reset segment anchors so lines never stretch across frames
        ctx.globalCompositeOperation = "destination-in";
        ctx.fillStyle = "rgba(0, 0, 0, 0.58)";
        ctx.fillRect(0, 0, width, height);
        ctx.globalCompositeOperation = "source-over";
        for (const p of particles) {
          p.prevScreenX = null;
          p.prevScreenY = null;
        }
        cameraDirty = false;
      } else {
        // Smooth trail persistence independent of zoom
        ctx.globalCompositeOperation = "destination-in";
        ctx.fillStyle = "rgba(0, 0, 0, 0.90)";
        ctx.fillRect(0, 0, width, height);
        ctx.globalCompositeOperation = "source-over";
      }

      // Constant screen-space stroke width (never scales wildly with zoom)
      ctx.lineWidth = 1.6;
      ctx.lineCap = "round";

      // Small geographic delta for accurate bearing & pitch projection
      const geoProbeDeg = 0.01;

      for (const p of particles) {
        const wind = sampleWindFieldGeo(p.lng, p.lat, points);
        if (!wind) continue;

        const screenNow = map.project([p.lng, p.lat]);
        const sx = screenNow.x;
        const sy = screenNow.y;

        // Respawn smoothly if particle drifted outside viewport or reached maxAge
        if (
          p.age > p.maxAge ||
          sx < -12 ||
          sx > width + 12 ||
          sy < -12 ||
          sy > height + 12
        ) {
          spawnInView(p, false);
          continue;
        }

        // Convert geographic wind direction (u=East, v=North) into screen direction
        // accounting for map bearing and 3D pitch!
        const windMag = Math.hypot(wind.u, wind.v);
        if (windMag < 0.001) {
          p.age += dt;
          continue;
        }

        const dirEast = wind.u / windMag;
        const dirNorth = wind.v / windMag;
        const cosLat = Math.max(Math.cos((p.lat * Math.PI) / 180), 0.15);

        const screenProbe = map.project([
          p.lng + (dirEast * geoProbeDeg) / cosLat,
          p.lat + dirNorth * geoProbeDeg,
        ]);

        const dx = screenProbe.x - sx;
        const dy = screenProbe.y - sy;
        const screenLen = Math.hypot(dx, dy);
        if (screenLen < 0.0001) {
          p.age += dt;
          continue;
        }

        // Consistent visual speed in screen pixels per frame (normalized by wind speed)
        const pxSpeed = Math.max(0.85, Math.min(wind.speedKmh / 9.0, 3.0)) * dt;
        const nextSx = sx + (dx / screenLen) * pxSpeed;
        const nextSy = sy + (dy / screenLen) * pxSpeed;

        // Unproject the next screen position so particle stays anchored in geographic coords
        const nextGeo = map.unproject([nextSx, nextSy]);

        ctx.strokeStyle = getWindColor(wind.speedKmh);
        ctx.beginPath();
        ctx.moveTo(
          p.prevScreenX !== null ? p.prevScreenX : sx,
          p.prevScreenY !== null ? p.prevScreenY : sy
        );
        ctx.lineTo(nextSx, nextSy);
        ctx.stroke();

        p.lng = nextGeo.lng;
        p.lat = nextGeo.lat;
        p.prevScreenX = nextSx;
        p.prevScreenY = nextSy;
        p.age += dt;
      }

      rafId = window.requestAnimationFrame(frame);
    };

    applyResize();
    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      map.off("move", onCameraChange);
      map.off("zoom", onCameraChange);
      map.off("rotate", onCameraChange);
      map.off("pitch", onCameraChange);
      map.off("resize", onResize);
      ctx.clearRect(0, 0, width, height);
    };
  }, [map, enabled, points]);

  if (!enabled) return null;

  const summaryPoint = points[0];

  return (
    <>
      <canvas
        ref={canvasRef}
        className={`pointer-events-none absolute inset-0 z-[5] h-full w-full ${className}`}
        aria-hidden="true"
      />
      <div className="pointer-events-none absolute left-1/2 top-3 z-10 -translate-x-1/2 rounded-full border border-sky-400/40 bg-[#0B1120]/88 px-3 py-1 text-[11px] font-medium text-sky-100 shadow-lg backdrop-blur-sm">
        <span className="inline-flex items-center gap-1.5">
          <Wind className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
          {status === "LOADING" && <span>Memuat arah angin...</span>}
          {status === "UNAVAILABLE" && (
            <span className="text-amber-200">
              Data angin sementara tidak tersedia
            </span>
          )}
          {status === "AVAILABLE" && summaryPoint && mode === "point" && (
            <span>
              Angin{" "}
              <strong className="text-white">
                {summaryPoint.speedKmh} km/jam
              </strong>{" "}
              ke {summaryPoint.toLabel} ({summaryPoint.toDeg}°)
              {summaryPoint.gustsKmh
                ? ` · Hembusan ${summaryPoint.gustsKmh} km/jam`
                : ""}
              {" · Open-Meteo"}
            </span>
          )}
          {status === "AVAILABLE" && mode === "indonesia" && (
            <span>
              Arah Angin Aktual ({points.length} titik) · Open-Meteo per jam
            </span>
          )}
        </span>
      </div>
    </>
  );
}
