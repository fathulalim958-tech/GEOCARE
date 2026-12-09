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
    <footer className="z-30 border-t border-tactical-border bg-tactical-panel px-3 py-2 text-xs text-tactical-secondary sm:px-4">
      <div className="flex flex-col gap-1.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-semibold text-tactical-ink">
            Sumber Data: {meta.attributionSource}
          </span>
          <span aria-hidden="true" className="text-tactical-muted">
            |
          </span>
          <span className="font-mono text-[11px] text-tactical-secondary">
            Terakhir diperbarui: {formatIndonesianTimestamp(meta.fetchedAt)}{" "}
            (cache {meta.cacheAgeSeconds} dtk / TTL {meta.ttlSeconds} dtk)
          </span>
          <span aria-hidden="true" className="text-tactical-muted">
            |
          </span>
          <span className="inline-flex items-center gap-1 font-semibold text-alert-waspadaText">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{meta.disclaimer}</span>
          </span>
        </div>

        <div className="flex items-center gap-1.5 font-mono text-[11px] text-tactical-muted">
          <Lock className="h-3.5 w-3.5 shrink-0 text-tactical-accent" aria-hidden="true" />
          <span>
            Proxy Server Aktif | Login MAGMA: {meta.tokenStatus.authCountLastHour}/1 per jam
          </span>
        </div>
      </div>
    </footer>
  );
}
