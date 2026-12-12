"use client";

import React, { useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ChevronDown,
  ClipboardList,
  Info,
  Mountain,
  Waves,
  X,
} from "lucide-react";
import {
  PVMBG_WMS_LAYERS,
  type WmsLayerId,
} from "@/components/map/GeologicalMapCanvas";
import { ELEVATION_LEGEND_CATEGORIES } from "@/components/map/hypsometricProtocol";

const LEGEND_ITEMS = [
  {
    symbol: "volcano",
    label: "Gunung Api Level IV (Awas)",
    style: "border-alert-awasEdge bg-alert-awasBg text-alert-awasText rounded-md",
  },
  {
    symbol: "volcano",
    label: "Gunung Api Level III (Siaga)",
    style:
      "border-alert-siagaEdge bg-alert-siagaBg text-alert-siagaText rounded-md",
  },
  {
    symbol: "volcano",
    label: "Gunung Api Level II (Waspada)",
    style:
      "border-alert-waspadaEdge bg-alert-waspadaBg text-alert-waspadaText rounded-md",
  },
  {
    symbol: "volcano",
    label: "Gunung Api Level I (Normal)",
    style:
      "border-alert-normalEdge bg-alert-normalBg text-alert-normalText rounded-md",
  },
  {
    symbol: "earthquake",
    label: "Gempa Bumi (Magnitudo)",
    style:
      "border-alert-siagaEdge bg-alert-siagaBg text-alert-siagaText rounded-md",
  },
  {
    symbol: "tsunami",
    label: "Potensi / Pemantauan Tsunami",
    style: "border-sky-400 bg-tactical-panel text-sky-100 rounded-md",
  },
  {
    symbol: "landslide",
    label: "Zona Kerentanan Gerakan Tanah",
    style:
      "border-alert-waspadaEdge bg-alert-waspadaBg text-alert-waspadaText rounded-md",
  },
  {
    symbol: "report",
    label: "Laporan Kondisi Warga Terverifikasi",
    style: "border-sky-400 bg-tactical-panel text-sky-100 rounded-full",
  },
] as const;

type LegendSymbolKind =
  | "volcano"
  | "earthquake"
  | "tsunami"
  | "landslide"
  | "report";

function LegendSymbol({ symbol }: { symbol: LegendSymbolKind }) {
  const className = "h-5 w-5";

  switch (symbol) {
    case "volcano":
      return <Mountain className={className} aria-hidden="true" />;
    case "earthquake":
      return <Activity className={className} aria-hidden="true" />;
    case "tsunami":
      return <Waves className={className} aria-hidden="true" />;
    case "landslide":
      return <AlertTriangle className={className} aria-hidden="true" />;
    case "report":
      return <ClipboardList className={className} aria-hidden="true" />;
  }
}

interface MapLegendProps {
  activeWmsLayer?: WmsLayerId | null;
}

export function MapLegend({ activeWmsLayer = null }: MapLegendProps) {
  const [open, setOpen] = useState(false);
  const [showTopoLegend, setShowTopoLegend] = useState(true);
  const activeWmsMeta = PVMBG_WMS_LAYERS.find((l) => l.id === activeWmsLayer);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <div className="flex flex-col items-start">
      {open && (
        <div
          id="geocare-map-legend-panel"
          role="region"
          aria-label="Keterangan simbol penanda peta"
          className="mb-2 max-h-[75dvh] w-[min(24rem,calc(100vw-24px))] overflow-y-auto rounded-2xl border border-slate-700/90 bg-tactical-panel p-4 text-tactical-ink shadow-2xl sm:w-[400px] sm:p-5"
        >
          <div className="mb-3 flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
            <span className="text-[15.5px] font-bold text-tactical-ink">
              Keterangan Simbol &amp; Zona Peta
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Tutup legenda peta"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-tactical-border bg-tactical-canvas text-tactical-secondary hover:bg-tactical-elevated hover:text-tactical-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <ul className="space-y-2.5 text-[14px]">
            {LEGEND_ITEMS.map((item) => (
              <li key={item.label} className="flex items-center gap-3">
                <span
                  className={`inline-flex h-10 w-10 shrink-0 items-center justify-center border-2 ${item.style}`}
                >
                  <LegendSymbol symbol={item.symbol} />
                </span>
                <span className="leading-snug text-tactical-secondary">
                  {item.label}
                </span>
              </li>
            ))}
          </ul>

          {/* Separate Thematic Hazard Colors */}
          <div className="mt-4 border-t border-slate-800 pt-3.5">
            <p className="mb-2.5 text-[12px] font-bold uppercase tracking-wider text-tactical-accent">
              Area Bahaya (Warna Tematik Terpisah)
            </p>
            <ul className="grid grid-cols-2 gap-2 text-[13px]">
              <li className="flex items-center gap-2">
                <span
                  className="h-3.5 w-3.5 shrink-0 rounded-sm border"
                  style={{
                    backgroundColor: "rgba(168, 85, 247, 0.22)",
                    borderColor: "#A855F7",
                  }}
                />
                <span className="text-tactical-secondary">Gempa (Ungu)</span>
              </li>
              <li className="flex items-center gap-2">
                <span
                  className="h-3.5 w-3.5 shrink-0 rounded-sm border"
                  style={{
                    backgroundColor: "rgba(14, 165, 233, 0.22)",
                    borderColor: "#0EA5E9",
                  }}
                />
                <span className="text-tactical-secondary">Tsunami (Biru)</span>
              </li>
              <li className="flex items-center gap-2 col-span-2">
                <span
                  className="h-3.5 w-3.5 shrink-0 rounded-sm border"
                  style={{
                    backgroundColor: "rgba(217, 70, 239, 0.22)",
                    borderColor: "#D946EF",
                  }}
                />
                <span className="text-tactical-secondary">
                  Gerakan Tanah (Magenta)
                </span>
              </li>
            </ul>
          </div>

          {/* Interactive Topographic Hypsometric Legend */}
          <div className="mt-4 border-t border-slate-800 pt-3.5">
            <button
              type="button"
              onClick={() => setShowTopoLegend((prev) => !prev)}
              aria-expanded={showTopoLegend}
              className="flex w-full items-center justify-between gap-2 text-left"
            >
              <span className="text-[12px] font-bold uppercase tracking-wider text-emerald-300">
                Topografi (Elevasi DEM)
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-tactical-muted transition-transform ${
                  showTopoLegend ? "rotate-180 text-tactical-ink" : ""
                }`}
                aria-hidden="true"
              />
            </button>
            {showTopoLegend && (
              <div className="mt-2.5 space-y-2">
                <ul className="space-y-1.5 text-[12.5px]">
                  {ELEVATION_LEGEND_CATEGORIES.map((cat) => (
                    <li key={cat.id} className="flex items-start gap-2.5">
                      <span
                        className="mt-0.5 h-3.5 w-5 shrink-0 rounded-sm border border-white/20"
                        style={{ backgroundColor: cat.color }}
                      />
                      <div className="leading-tight">
                        <span className="font-semibold text-tactical-ink">
                          {cat.range}
                        </span>{" "}
                        <span className="text-tactical-muted">
                          · {cat.label}
                        </span>
                        <p className="text-[11px] text-tactical-muted/90">
                          {cat.meaning}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
                <p className="rounded-lg border border-slate-800 bg-tactical-canvas/80 px-2.5 py-1.5 text-[10.5px] leading-snug text-tactical-muted">
                  Sumber elevasi aktual: <strong>AWS / Mapzen Terrarium DEM</strong>{" "}
                  (SRTM, ETOPO1, GMTED) dengan hillshade 3D &amp; garis kontur.
                </p>
              </div>
            )}
          </div>

          {/* Separate PVMBG Volcano KRB Classification */}
          <div className="mt-4 border-t border-slate-800 pt-3.5">
            <p className="mb-2 text-[12px] font-bold uppercase tracking-wider text-sky-300">
              Zona KRB Gunung Api (PVMBG)
            </p>
            <ul className="space-y-1.5 text-[13px] text-tactical-secondary">
              <li className="flex items-center gap-2.5">
                <span
                  className="h-4 w-4 shrink-0 rounded border"
                  style={{
                    backgroundColor: "rgba(234, 179, 8, 0.22)",
                    borderColor: "#EAB308",
                  }}
                />
                <span>
                  <strong className="text-tactical-ink">KRB I:</strong> Potensi lahar/banjir
                </span>
              </li>
              <li className="flex items-center gap-2.5">
                <span
                  className="h-4 w-4 shrink-0 rounded border"
                  style={{
                    backgroundColor: "rgba(249, 115, 22, 0.24)",
                    borderColor: "#F97316",
                  }}
                />
                <span>
                  <strong className="text-tactical-ink">KRB II:</strong> Potensi awan panas &amp; lava
                </span>
              </li>
              <li className="flex items-center gap-2.5">
                <span
                  className="h-4 w-4 shrink-0 rounded border"
                  style={{
                    backgroundColor: "rgba(239, 68, 68, 0.26)",
                    borderColor: "#EF4444",
                  }}
                />
                <span>
                  <strong className="text-tactical-ink">KRB III:</strong> Kawasan terlanda langsung
                </span>
              </li>
            </ul>
          </div>

          {activeWmsLayer && (
            <div className="mt-4 border-t border-slate-800 pt-3.5">
              <p className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-tactical-accent">
                Legenda Resmi PVMBG: {activeWmsMeta?.label ?? activeWmsLayer}
              </p>
              <div className="rounded-lg border border-slate-700/80 bg-white/95 p-2.5">
                <img
                  src={`/api/magma/wms?service=WMS&version=1.1.1&request=GetLegendGraphic&layer=${encodeURIComponent(
                    activeWmsLayer
                  )}&format=image/png`}
                  alt={`Legenda resmi ${activeWmsMeta?.label ?? activeWmsLayer}`}
                  className="max-h-64 w-auto object-contain"
                />
              </div>
            </div>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-controls="geocare-map-legend-panel"
        className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-tactical-border bg-tactical-panel px-4 py-2.5 text-[14px] font-semibold text-tactical-ink shadow-xl transition-colors hover:bg-tactical-elevated"
      >
        <Info className="h-4 w-4 text-tactical-accent" aria-hidden="true" />
        <span>Legenda</span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-tactical-muted transition-transform ${
            open ? "rotate-180 text-tactical-ink" : ""
          }`}
          aria-hidden="true"
        />
      </button>
    </div>
  );
}
