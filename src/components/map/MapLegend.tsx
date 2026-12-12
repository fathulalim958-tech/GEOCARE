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
          className="mb-2 w-72 rounded-xl border border-slate-700/90 bg-tactical-panel p-3.5 text-tactical-ink shadow-2xl"
        >
          <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
            <span className="text-[13.5px] font-bold text-tactical-ink">
              Keterangan Simbol Peta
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

          <ul className="space-y-2 text-[13px]">
            {LEGEND_ITEMS.map((item) => (
              <li key={item.label} className="flex items-center gap-2.5">
                <span
                  className={`inline-flex h-9 w-9 shrink-0 items-center justify-center border-2 ${item.style}`}
                >
                  <LegendSymbol symbol={item.symbol} />
                </span>
                <span className="leading-snug text-tactical-secondary">
                  {item.label}
                </span>
              </li>
            ))}
          </ul>

          {activeWmsLayer && (
            <div className="mt-3 border-t border-slate-800 pt-2.5">
              <p className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-wide text-tactical-accent">
                Legenda Resmi PVMBG: {activeWmsMeta?.label ?? activeWmsLayer}
              </p>
              <div className="rounded-lg border border-slate-700/80 bg-white/95 p-2">
                <img
                  src={`/api/magma/wms?service=WMS&version=1.1.1&request=GetLegendGraphic&layer=${encodeURIComponent(
                    activeWmsLayer
                  )}&format=image/png`}
                  alt={`Legenda resmi ${activeWmsMeta?.label ?? activeWmsLayer}`}
                  className="max-h-44 w-auto object-contain"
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
        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-tactical-border bg-tactical-panel px-3.5 py-2 text-[13px] font-semibold text-tactical-ink shadow-xl transition-colors hover:bg-tactical-elevated"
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
