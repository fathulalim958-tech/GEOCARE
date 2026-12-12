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
    <footer className="z-30 hidden border-t border-slate-800/80 bg-tactical-panel px-4 py-1.5 text-xs text-tactical-secondary md:block">
      <div className="flex flex-col gap-1 lg:flex-row lg:items-center lg:justify-between lg:gap-4">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="font-semibold text-tactical-ink">
            Sumber Data: {meta.attributionSource}
          </span>
          <span aria-hidden="true" className="text-slate-600">
            |
          </span>
          <span className="text-tactical-secondary">
            Diperbarui:{" "}
            <span className="font-mono text-[11.5px]">
              {formatIndonesianTimestamp(meta.fetchedAt)}
            </span>{" "}
            (<span className="font-mono text-[11.5px]">{meta.cacheAgeSeconds}s</span> /{" "}
            <span className="font-mono text-[11.5px]">{meta.ttlSeconds}s</span>)
          </span>
          <span aria-hidden="true" className="text-slate-600">
            |
          </span>
          <span className="inline-flex items-center gap-1 font-semibold text-alert-waspadaText">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{meta.disclaimer}</span>
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[11.5px] text-tactical-muted">
          <Lock className="h-3.5 w-3.5 shrink-0 text-tactical-accent" aria-hidden="true" />
          <span>
            Proxy Aman · Kuota Auth:{" "}
            <span className="font-mono">
              {meta.tokenStatus.authCountLastHour}/1
            </span>{" "}
            /jam
          </span>
        </div>
      </div>
    </footer>
  );
}
