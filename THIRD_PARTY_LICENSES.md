# Daftar Lisensi Komponen Open-Source Pihak Ketiga (Third-Party Licenses)

Proyek **GEOCARE (Geological Disaster Intelligence & Community Response)** dibangun sepenuhnya menggunakan perangkat lunak dan penyedia peta berlisensi open-source sesuai ketentuan **MAGMA API Hackathon 2026 (PVMBG, Kementerian ESDM)**. Tidak ada SDK peta komersial tertutup, API key peta berbayar, atau komponen berwatermark di dalam repositori ini.

## 1. Pustaka Perangkat Lunak (NPM Packages)

| Komponen | Versi Terpasang | Lisensi | Kegunaan dalam GEOCARE | Tautan Repositori |
| :--- | :--- | :--- | :--- | :--- |
| `next` | `15.5.29` | MIT | Kerangka kerja full-stack App Router & API Proxy server-side | https://github.com/vercel/next.js |
| `react` | `19.3.1` | MIT | Pustaka komponen antarmuka pengguna | https://github.com/facebook/react |
| `react-dom` | `19.3.1` | MIT | Renderer DOM untuk React | https://github.com/facebook/react |
| `maplibre-gl` | `5.24.1` | BSD-3-Clause | Mesin render peta interaktif WebGL 2D/3D open-source | https://github.com/maplibre/maplibre-gl-js |
| `zod` | `3.25.76` | MIT | Validasi skema input ketat pada seluruh endpoint API | https://github.com/colinhacks/zod |
| `lucide-react` | `0.475.0` | ISC | Ikonografi vektor antarmuka pemantauan geologi | https://github.com/lucide-icons/lucide |
| `clsx` | `2.1.1` | MIT | Penggabungan nama kelas CSS kondisional | https://github.com/lukeed/clsx |
| `tailwind-merge` | `3.7.3` | MIT | Resolusi konflik utilitas Tailwind CSS | https://github.com/dcastil/tailwind-merge |
| `tailwindcss` | `3.4.19` | MIT | Sistem utilitas CSS untuk tata letak responsif | https://github.com/tailwindlabs/tailwindcss |
| `typescript` | `5.9.3` | Apache-2.0 | Pemeriksaan tipe statis untuk domain geologi dan API | https://github.com/microsoft/TypeScript |
| `postcss` | `8.5.34` | MIT | Pemrosesan stylesheet build-time | https://github.com/postcss/postcss |
| `autoprefixer` | `10.7.1` | MIT | Kompatibilitas vendor prefix CSS lintas peramban | https://github.com/postcss/autoprefixer |

## 2. Peta Dasar & Sumber Data Geologi (100% Gratis Tanpa API Key)

| Sumber / Layanan | Lisensi / Ketentuan | Atribusi Wajib pada UI |
| :--- | :--- | :--- |
| **MAGMA Indonesia (PVMBG)** | Ketentuan Kompetisi MAGMA API Hackathon 2026 | `Sumber Data: MAGMA Indonesia, PVMBG` beserta timestamp pembaruan dan disclaimer `Aplikasi ini bukan kanal peringatan resmi PVMBG` |
| **OpenFreeMap Dark Vector Tiles** | MIT / CC-BY / ODbL (OpenMapTiles & OSM) | `OpenFreeMap © OpenMapTiles Data from OpenStreetMap` |
| **ESRI World Topo Map Tiles** | Esri Basemap Attribution Terms / USGS / OSM | `Tiles © Esri, HERE, Garmin, USGS, OpenStreetMap contributors` |
| **OpenStreetMap Standard Tiles** | ODbL 1.0 (Open Data Commons Open Database License) | `© OpenStreetMap contributors` |

## 3. Aset Visual Orisinal

- **Logo Vektor GEOCARE** (`src/components/brand/GeocareLogo.tsx` & `src/app/icon.svg`): Dibuat secara orisinal menggunakan geometri SVG mandiri di bawah lisensi MIT proyek ini, serta tidak memakai lambang resmi PVMBG, Badan Geologi, maupun Kementerian ESDM.
