# GEOCARE Design System & Intentionality Record

## Design Read
Reading this as: single-page geospatial disaster intelligence and community response command center (`GEOCARE`) for Indonesian residents near geological hazards, field volunteers, and emergency monitors, in a modern clean spatial dark slate (`#0B1120` / `#111827`) visual language, dial `ENERGY 2 / RHYTHM 2 / MOTION 2`.

## Dials
- `Dial: ENERGY 2 / RHYTHM 2 / MOTION 2`
- **ENERGY 2**: Clean cartographic spatial instrument with 70%+ open 3D terrain canvas, calm dark slate surfaces, and clear 4-tier PVMBG hazard status badges.
- **RHYTHM 2**: Open full-bleed 3D terrain canvas framed by a single compact Top HUD, permanent Bottom Attribution Bar, and a 56px bottom-center Proximity Pill Bar, flanked by progressive-disclosure Left Hazard Cards (`340px`) and an interactive Right Copilot Chat & Volunteer Workspace (`380px`).
- **MOTION 2**: Smooth `flyTo` camera flights (switching to `jumpTo` under `prefers-reduced-motion`), a finite 3-cycle locator ping (4.2s, under 5s) with an explicit pause toggle, and clean accordion/popover disclosures.

## Palette & Contrast Proofs (WCAG AA Verified)
- **Core Surface 1**: `#0B1120` (map canvas base), `#111827` (card/panel surface), `#1E293B` (elevated surface & subtle card divider `border-slate-800/80`).
- **Core Ink 2**: `#F8FAFC` primary ink (18.00:1 on `#0B1120`), `#E2E8F0` body ink (14.39:1 on `#111827`), `#94A3B8` metadata ink (6.92:1 on `#111827`).
- **Interactive Control Border**: `#566D92` on `#111827` (>3.3:1, passes WCAG 1.4.11 non-text contrast >= 3.0:1).
- **Deliberate Accent**: `#34D399` Emerald Signal with `#052E1E` dark emerald ink on primary actions (7.71:1) and `#34D399` focus outline.
- **PVMBG Semantic Alert Tiers** (always paired with Roman numeral + Indonesian status word, never color-only):
  - Level IV (AWAS): `#FECDD3` on `#4C0519` (11.08:1), edge `#F43F5E`
  - Level III (SIAGA): `#FED7AA` on `#431407` (11.56:1), edge `#FB923C`
  - Level II (WASPADA): `#FEF08A` on `#422006` (12.52:1), edge `#FACC15`
  - Level I (NORMAL): `#A7F3D0` on `#064E3B` (7.58:1), edge `#34D399`

## One-Line Decision Log (R-31)
- **Color (`#0B1120` & `#111827` calm slate)**: Softens eye fatigue for extended hazard monitoring while maintaining high contrast against OpenFreeMap Dark vector contours and PVMBG alert tiers.
- **Layout (70%+ unobstructed 3D map + 56px bottom pill bar + 340px/380px side panels)**: Keeps the 3D volcano radius polygon and Haversine distance vector fully visible in the center of the screen without floating banners blocking the terrain.
- **Typography (`Plus Jakarta Sans` 13.5px-14px `leading-relaxed` + `JetBrains Mono` numbers only)**: `Plus Jakarta Sans` makes narrative evacuation guidance comfortable to read, while `JetBrains Mono` is reserved strictly for numeric coordinates, magnitudes, distances, and timestamps.
- **Progressive Disclosure (Expandable hazard details & collapsible glossary/checklist accordions)**: Prevents wall-of-text fatigue by showing concise 1-line summaries up front and revealing full PVMBG recommendations, glossary definitions, and 72-hour Go-Bag items on demand.
- **Glassmorphism Dose Cap (1 element only)**: Subtle `backdrop-blur-md` is applied solely to the Top HUD bar, while all side panels, chat bubbles, and cards stay solid `#111827` / `#0B1120` for clean legibility.
- **Basemap (`OpenFreeMap Dark` vector + `OpenTopoMap` + `OpenStreetMap`)**: Eliminates CARTO's `API KEY REQUIRED` watermark using 100% open-source, free, API-key-free vector and topographic tiles.
- **Identity Motif**: Compact Haversine telemetry (`km` distance vs official `Radius km` exclusion boundary) repeated across hazard cards, map layers, and the bottom proximity pill.
