# GEOCARE Design System & Intentionality Record

## Design Read
Reading this as: single-page geospatial disaster intelligence and community response command center (`GEOCARE`) for Indonesian residents near geological hazards, field volunteers, and emergency monitors, in a high-contrast cartographic-tactical dark slate (`#090D16`) visual language, dial `ENERGY 2 / RHYTHM 2 / MOTION 2`.

## Dials
- `Dial: ENERGY 2 / RHYTHM 2 / MOTION 2`
- **ENERGY 2**: Authoritative cartographic instrument aesthetic with high-contrast telemetry, tabular coordinates, and clear PVMBG 4-tier hazard hierarchy.
- **RHYTHM 2**: Full-viewport 3D terrain canvas framed by a Top HUD and Bottom Attribution Bar, paired with an asymmetric hazard telemetry feed on the left (elevated Level IV alert treatment vs compact secondary rows) and an actionable Mitigation & Volunteer workspace on the right, reflowing into a 2-column split on tablet and a dedicated 4-mode switcher bar on mobile.
- **MOTION 2**: Spatial `flyTo` camera flights (switching to instant `jumpTo` under `prefers-reduced-motion`), a 3-cycle finite locator pulse (4.2s, under 5s) with an explicit motion pause toggle, and crisp panel state switches.

## Palette & Contrast Proofs (WCAG AA Verified)
- **Core Surface 1**: `#090D16` (map canvas base) and `#0E1525` (solid panel surface), `#162033` (elevated surface).
- **Core Ink 2**: `#F1F5F9` primary text (17.74:1 on `#090D16`), `#CBD5E1` body text (11.8:1 on `#0E1525`), `#94A3B8` metadata text (7.11:1 on `#0E1525`).
- **Interactive Border**: `#556E9B` on `#0E1525` (3.55:1, passes WCAG 1.4.11 non-text contrast >= 3.0:1).
- **Deliberate Accent**: `#34D399` Emerald Signal with `#052E1E` dark emerald ink on primary actions (7.71:1) and `#34D399` focus ring (10.11:1 on `#090D16`).
- **PVMBG Semantic Alert Tiers** (always paired with Roman numeral + Indonesian status word, never color-only):
  - Level IV (AWAS): `#FECDD3` on `#4C0519` (11.08:1), edge `#F43F5E`
  - Level III (SIAGA): `#FED7AA` on `#431407` (11.56:1), edge `#FB923C`
  - Level II (WASPADA): `#FEF08A` on `#422006` (12.52:1), edge `#FACC15`
  - Level I (NORMAL): `#A7F3D0` on `#064E3B` (7.58:1), edge `#34D399`

## One-Line Decision Log (R-31)
- **Color (`#090D16` dark slate default)**: Emergency geospatial monitoring rooms use low-glare dark slate so CARTO dark contours and 4-tier PVMBG hazard markers separate cleanly at a glance.
- **Layout (Full-bleed 3D map + flanking panels + permanent bottom attribution)**: Keeps spatial proximity between user location and hazard radius as the single primary focal point while keeping mandatory PVMBG attribution permanently visible.
- **Typography (`Plus Jakarta Sans` + `JetBrains Mono`)**: `Plus Jakarta Sans` handles Indonesian multi-syllable disaster instructions cleanly, while `JetBrains Mono` aligns tabular coordinates, magnitudes, depths, and cache timestamps without jitter.
- **Glassmorphism Dose Cap (1 element only)**: Subtle `backdrop-blur-md` is applied solely to the floating Top HUD bar so terrain relief remains legible behind the header, while side panels and cards stay solid `#0E1525` for maximum reading contrast.
- **Radius Scale**: `rounded-lg` (8px) for structural panels, `rounded-md` (6px) for actionable controls and hazard rows, and `rounded` (4px) for technical telemetry tags to differentiate containers, buttons, and status indicators.
- **Icons & Custom SVG**: Original geometric mountain-radar SVG emblem for GEOCARE (avoiding official PVMBG/ESDM crests) paired with strictly domain-mapped geological and navigation icons (`Mountain`, `Activity`, `Layers`, `LocateFixed`, `ShieldAlert`, `Radio`, `Upload`) and zero decorative AI sparkle glyphs.
- **Identity Motif**: Tabular coordinate & Haversine bearing strip (`LAT / LON / JARAK / RADIUS`) repeated consistently across map popups, hazard cards, and proximity alerts so every screen reads like a calibrated field instrument.
