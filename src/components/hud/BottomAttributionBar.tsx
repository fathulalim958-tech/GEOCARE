"use client";

import React from "react";
import { AlertCircle, Lock } from "lucide-react";
import { formatIndonesianTimestamp } from "./TopHudBar";
import type { CacheMetadata } from "@/types/geology";

interface BottomAttributionBarProps {
  meta: CacheMetadata;
}

export function BottomAttributionBar({ meta }: BottomAttributionBarProps) {
  return (
    <footer className="z-30 border-t border-slate-800/80 bg-tactical-panel px-4 py-2 text-[13px] text-tactical-secondary">
      <div className="flex flex-col gap-1 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="font-semibold text-tactical-ink">
            Sumber Data: {meta.attributionSource}
          </span>
          <span aria-hidden="true" className="text-slate-600">
            |
          </span>
          <span className="text-tactical-secondary">
            Terakhir diperbarui:{" "}
            <span className="font-mono text-xs">
              {formatIndonesianTimestamp(meta.fetchedAt)}
            </span>{" "}
            (cache <span className="font-mono text-xs">{meta.cacheAgeSeconds}</span> dtk / TTL{" "}
            <span className="font-mono text-xs">{meta.ttlSeconds}</span> dtk)
          </span>
          <span aria-hidden="true" className="text-slate-600">
            |
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-alert-waspadaText">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{meta.disclaimer}</span>
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-xs text-tactical-muted">
          <Lock className="h-3.5 w-3.5 shrink-0 text-tactical-accent" aria-hidden="true" />
          <span>
            Proxy Aman · Kuota Auth MAGMA:{" "}
            <span className="font-mono">
              {meta.tokenStatus.authCountLastHour}/1
            </span>{" "}
            per jam
          </span>
        </div>
      </div>
    </footer>
  );
}
