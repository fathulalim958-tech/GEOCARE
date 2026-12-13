# GEoCARE: Geological Hazard Monitoring & Community Mitigation

**GEoCARE** adalah platform pemantauan bahaya geologi interaktif, analisis potensi dampak bencana, kalkulasi jarak aman Haversine, visualisasi topografi DEM & aliran angin aktual, asisten mitigasi AI berbasis data live, serta sistem pelaporan kejadian khusus petugas yang dirancang untuk **MAGMA API Hackathon 2026 (PVMBG, Kementerian ESDM)**.

> **Pernyataan Kepatuhan Resmi:** Sumber data geologi mengacu pada **MAGMA Indonesia, PVMBG**. **Aplikasi ini bukan kanal peringatan resmi PVMBG.** Seluruh penetapan tingkat aktivitas gunung api (Level I Normal hingga Level IV Awas), parameter gempa bumi, dan rekomendasi zona bahaya mengikuti rilis resmi PVMBG tanpa prediksi atau pengubahan status oleh AI.

---

## 1. Fitur Utama

- **Peta Utama Geospasial (MapLibre GL JS 5)**
  - **Tampilan awal penuh & bersih**: kedua sidebar (kiri & kanan) tertutup saat pertama kali masuk, dengan basemap **Topografi** dan **Arah Angin** langsung aktif.
  - **Topografi Tematik (Hypsometric Tinting DEM)**: warna elevasi aktual dari **AWS / Mapzen Terrarium DEM** (SRTM, ETOPO1, GMTED) dengan formula dekode elevasi `(R×256 + G + B/256) − 32768`, **hillshade 3D**, garis kontur utama, dan overlay batas/label transparan.
  - **Visualisasi Aliran Angin Aktual (ON/OFF)**: mengambil vektor angin (`wind_speed_10m`, `wind_direction_10m`, `wind_gusts_10m`) dari **Open-Meteo API** melalui proxy server (cache 10 menit), dianimasikan dengan partikel berjangkar koordinat geografis (invarian terhadap zoom, pan, rotasi, dan pitch 3D).
  - **Marker & Clustering WebGL**: migrasi ke GeoJSON Source + Symbol/Circle layers dengan ikon SVG terasterisasi Retina, clustering adaptif, dan popup dark navy informatif.
  - **Pemisahan Warna Tematik Bahaya**: KRB I (kuning), KRB II (oranye), KRB III (merah), Gempa (ungu), Tsunami (biru terang), dan Gerakan Tanah (magenta) agar tidak bertabrakan dengan warna elevasi.
  - **Cek Jarak Aman**: tombol **Cek GPS** dan **Klik Peta** dengan kalkulasi Haversine serta lookup koordinat ke layanan kesadaran lokasi PVMBG.
  - **Peta Dasar Switchable**: pilihan **Topografi (DEM)** dan **Peta Jalan (OpenStreetMap)**.

- **Disaster Impact Simulator (`/simulator`)**
  - Tata letak 3 panel dengan **scroll independen** per panel (Pengaturan Simulasi, Peta, Hasil Analisis & AI Insight).
  - **Gunung Api (MVP Aktif)**: preset radius larangan resmi PVMBG, penyangga erupsi (`2.5×`), dan **Custom Scenario** (`1–20 km`).
  - **Arah Mata Angin Otomatis**: mengambil arah angin aktual lokasi gunung dari Open-Meteo tanpa input manual, otomatis menentukan sektor analisis 45° dan menampilkan juring sektor di peta.
  - **Lookup Fasilitas Nyata (OSM Overpass API)**: mendeteksi permukiman, sekolah, rumah sakit, puskesmas, jalan utama, dan tempat evakuasi beserta jarak, sudut bearing (`0–359°`), dan distribusi 8 arah mata angin.
  - **Disaster Simulation Engine (Hybrid)** — input skenario manual + data geografis otomatis, dihitung di backend (`src/services/simulator/`, endpoint `POST /api/simulator/run`):
    - **Gempa Bumi**: GMPE Boore-Joyner-Fumal (1997, kerak dangkal) / Youngs et al. (1997, subduksi), faktor situs SNI 1726, konversi PGA→MMI memakai GMICE Worden et al. (2012); menghasilkan estimasi PGA, MMI, dan cincin isoseismal.
    - **Tsunami (Tier 1)**: screening ancaman pesisir berbasis parameter sumber + elevasi DEM (Open-Meteo/Copernicus). **Tier 2 (propagasi & inundasi numerik) belum tersedia** karena data batimetri & solver belum ada, dan tidak dipalsukan.
    - **Gerakan Tanah**: Weighted Overlay `I = Σ(Wi × Si)` pada grid 5×5 dari DEM nyata (lereng dihitung dari gradien elevasi), bobot terpusat di `landslideEngine.ts`; hasil berupa indeks kerawanan skenario, bukan probabilitas.
    - Riwayat simulasi (parameter, versi model, hasil) tersimpan lewat `/api/simulator/history` (`.cache/simulation-history.json`; sementara di Vercel).
  - **Transparansi Model**: simulasi gunung api tetap berbasis radius resmi PVMBG; Tsunami Tier 2 dan model lain yang belum tervalidasi dinyatakan tidak tersedia, bukan dikarang.
  - **Peta Topografi / Peta Jalan** instan + toggle **Angin: ON/OFF** + **Legenda Topografi**.

- **Hybrid AI Disaster Assistant**
  - Terintegrasi dengan LLM backend (**Groq / OpenAI-compatible** dengan deteksi kunci otomatis) + *tool calling* ke data aktual MAGMA, basis pengetahuan **RAG** modular (PVMBG, BMKG, BNPB, BPBD), tabel/grafik terdeduplikasi, dan **Interactive Map Actions** tervalidasi.
  - Dilengkapi **Quick Prompts** terkategori, riwayat percakapan kontekstual, pertanyaan lanjutan dinamis, serta guardrail ketat anti-prediksi.

- **Laporan Kejadian (RBAC Khusus Petugas)**
  - Menu & panel terpisah dari **Pantauan Bahaya** dan **AI Assistant**.
  - Validasi hak akses **frontend & backend** (`HTTP 401/403` untuk non-petugas): hanya akun **`PETUGAS`** yang dapat membuat, mengedit, mengubah status (`Draft`, `Menunggu Verifikasi`, `Terverifikasi`, `Dipublikasikan`, `Ditolak`), dan menghapus laporan.
  - Pengunjung umum hanya melihat laporan berstatus **`Dipublikasikan`**.
  - Pemilihan koordinat via **GPS / Klik Peta** dengan *reverse geocoding* otomatis (`/api/geocode/reverse`).
  - Unggah foto tervalidasi (`JPEG/PNG/WebP`, maks `2 MB`, pemeriksaan *magic bytes*).

---

## 2. Kepatuhan Aturan Kompetisi

| Aturan Kompetisi | Implementasi Teknis | Lokasi Kode |
| :--- | :--- | :--- |
| **Isolasi Kredensial & Proxy Server** | `MAGMA_APP_ID`, `MAGMA_SECRET_KEY`, `AI_API_KEY`, dan `Bearer Token` hanya dibaca di server tanpa prefix `NEXT_PUBLIC_`. | `src/services/magma/tokenManager.ts`, `src/app/api/geology/route.ts` |
| **Batas Autentikasi Maks 1x / Jam** | `MagmaTokenManager` menyimpan token, `expiresAtMs`, dan riwayat waktu login pada memori singleton serta `.cache/magma-token.json`. | `src/services/magma/tokenManager.ts` |
| **Caching 3 Menit & Anti-Polling < 3 Detik** | Payload geologi di-cache `180.000 ms` (3 menit); permintaan ulang klien `< 3.000 ms` ditolak HTTP `429`. | `src/services/magma/cache.ts`, `src/app/api/geology/route.ts` |
| **Atribusi Permanen & Logo Orisinal** | Footer memuat sumber `MAGMA Indonesia, PVMBG`, timestamp/usia cache, dan disclaimer resmi. | `src/components/hud/BottomAttributionBar.tsx`, `src/components/brand/GeocareLogo.tsx` |
| **Larangan Prediksi AI** | Copilot mengunci status resmi dari backend dan menolak prediksi waktu erupsi/gempa. | `src/services/ai/orchestrator.ts`, `src/app/api/ai/copilot/route.ts` |
| **Keamanan RBAC & Unggah File** | Validasi `zod`, cookie JWT `HS256` (`HttpOnly`, `SameSite=Lax`), pemeriksaan MIME, ukuran `≤ 2 MB`, dan *magic bytes*. | `src/lib/auth.ts`, `src/app/api/reports/route.ts`, `src/app/api/reports/[id]/route.ts` |

---

## 3. Arsitektur & Struktur Folder

```text
src/
├── app/
│   ├── api/
│   │   ├── ai/copilot/route.ts             # Hybrid AI Orchestrator + tool calling + RAG
│   │   ├── geocode/reverse/route.ts        # Reverse geocoding koordinat laporan
│   │   ├── geology/route.ts                # Proxy geologi MAGMA + cache 3m + rate-limit 3s
│   │   ├── magma/
│   │   │   ├── geology/route.ts            # Endpoint geologi MAGMA
│   │   │   ├── location-awareness/route.ts # Lookup risiko lokasi PVMBG
│   │   │   └── wms/route.ts                # Proxy WMS resmi PVMBG (whitelist)
│   │   ├── reports/
│   │   │   ├── auth/route.ts               # Autentikasi sesi JWT petugas
│   │   │   ├── route.ts                    # Daftar & tambah laporan (RBAC)
│   │   │   └── [id]/route.ts               # Edit, ubah status, & hapus laporan (RBAC)
│   │   ├── simulator/analyze/route.ts      # Analisis dampak gunung api + sektor arah + OSM
│   │   └── weather/wind/route.ts           # Proxy Open-Meteo (cache 10m, point & indonesia)
│   ├── simulator/page.tsx                  # Halaman Disaster Impact Simulator
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx                            # Halaman peta utama
├── components/
│   ├── brand/GeocareLogo.tsx
│   ├── hud/                                # TopHudBar (dropdown), BottomAttributionBar, UserGuideModal
│   ├── map/
│   │   ├── CompactProximityBar.tsx         # Cek GPS & Klik Peta
│   │   ├── GeologicalMapCanvas.tsx         # MapLibre utama + DEM + hillshade + clustering
│   │   ├── hazardZones.ts                  # Warna tematik zona bahaya terpisah
│   │   ├── hypsometricProtocol.ts          # Protokol kustom MapLibre AWS Terrarium DEM
│   │   ├── MapLegend.tsx                   # Legenda interaktif + elevasi DEM
│   │   ├── markerIcons.ts                  # Ikon SVG terasterisasi & popup dark navy
│   │   └── WindFlowOverlay.tsx             # Canvas partikel angin berjangkar geografis
│   ├── panels/
│   │   ├── HazardFeedPanel.tsx             # Pantauan Bahaya + search + akordeon halus
│   │   ├── IncidentReportsPanel.tsx        # Laporan Kejadian khusus petugas + search
│   │   └── RightWorkspacePanel.tsx         # Hybrid AI Assistant & Quick Prompts
│   ├── simulator/
│   │   ├── ImpactSimulatorShell.tsx        # UI simulator scroll independen + angin otomatis
│   │   └── SimulatorMapCanvas.tsx          # Peta simulasi Topografi/Jalan + juring sektor
│   └── CommandCenterShell.tsx              # Shell responsif desktop/tablet/mobile
├── lib/                                    # auth.ts, cn.ts, geo.ts
├── services/
│   ├── ai/                                 # orchestrator.ts, tools.ts, knowledgeBase.ts
│   ├── magma/                              # cache.ts, client.ts, mockData.ts, tokenManager.ts
│   └── reports/store.ts                    # Store laporan (in-memory untuk demo/lokal)
└── types/                                  # geology.ts, magma.ts
```

---

## 4. Instalasi & Menjalankan Secara Lokal

### Prasyarat
- Node.js `v20+`
- `npm` `v10+`

### Langkah
1. Instal dependensi:
   ```bash
   npm install
   ```
2. Salin atau buat file `.env` (jangan pernah di-commit ke GitHub; sudah di-ignore oleh `.gitignore`):
   ```env
   # Mode data MAGMA ("true" untuk mock lokal, "false" untuk API live)
   USE_MOCK_MAGMA="true"
   MAGMA_APP_ID="<app_id_resmi>"
   MAGMA_SECRET_KEY="<secret_key_resmi>"

   # Secret JWT untuk sesi petugas laporan
   REPORT_JWT_SECRET="<minimal_32_karakter_acak>"

   # Opsional: konfigurasi Hybrid AI (otomatis mendeteksi key Groq gsk_)
   AI_API_KEY="<api_key_llm>"
   AI_PROVIDER="groq"
   AI_MODEL="openai/gpt-oss-120b"
   AI_BASE_URL="https://api.groq.com/openai/v1"
   ```
3. Jalankan mode pengembangan:
   ```bash
   npm run dev
   ```
   Akses:
   - Peta Utama: `http://localhost:3000`
   - Disaster Impact Simulator: `http://localhost:3000/simulator`

4. Pemeriksaan tipe & build produksi:
   ```bash
   npm run typecheck
   npm run build
   npm start
   ```

---

## 5. Catatan Deploy ke Vercel

Project ini menggunakan Next.js 15 standar dan dapat langsung di-deploy dari GitHub ke Vercel dengan memperhatikan:
1. **Environment Variables**: masukkan seluruh variabel dari `.env` ke **Project Settings → Environment Variables** di Vercel.
2. **Persistensi Data**: store laporan petugas dan `.cache/magma-token.json` saat ini menggunakan memori/filesystem lokal. Pada lingkungan *serverless* Vercel, data tersebut bersifat sementara dan perlu dihubungkan ke database eksternal (mis. PostgreSQL/Supabase) untuk penyimpanan permanen.
3. **Pastikan build bersih**: jalankan `npm run build` setelah menghentikan `next dev` sebelum melakukan deployment produksi.

---

## 6. Batasan Data & Transparansi

- **Data Angin (Open-Meteo)**: merupakan analisis/prakiraan cuaca per jam pada ketinggian 10 m, bukan sensor anemometer langsung di kawah gunung api.
- **Data Elevasi (AWS Terrarium DEM)**: sumber elevasi aktual dari SRTM/ETOPO1/GMTED untuk visualisasi hypsometric & hillshade, bukan survei DEM resolusi tinggi lokal.
- **Simulasi Bencana**: model numerik ShakeMap/GMPE (gempa), inundasi tsunami, dan kerentanan gerakan tanah berbasis DEM lokal belum terintegrasi sehingga dinonaktifkan secara jujur tanpa data fiktif.
- **Layer WMS PVMBG**: hanya melayani layer yang di-whitelist dan diizinkan oleh server upstream (`pmbgi:krb_tsunami_indonesia`, `stakeholder_pvmbg:Jabar_Zonasi`).

## 7. Flight Monitoring

- Visualisasi pesawat ADS-B ditambahkan sebagai overlay pada peta utama di halaman `/`, bukan sebagai peta terpisah. Tombol **Pesawat** menampilkan posisi dan heading; tombol **Jalur** menampilkan jejak posisi aktual yang sudah terkumpul selama sesi. Keduanya nonaktif secara default; data hanya diambil saat salah satu overlay diaktifkan.
- Posisi diambil lewat proxy server `GET /api/flights` dari OpenSky (`/api/states/all`). Bounding box hanya mempersempit kueri (`94.5–141.5° BT`, `11.5° LS–6.5° LU`, luas sekitar `846°²`); setiap posisi aktual tetap divalidasi terhadap MultiPolygon Indonesia sebelum dikirim ke peta.
- Polygon batas berasal dari **geoBoundaries Indonesia ADM0 (2017), OpenStreetMap/Wambacher**, lisensi **ODbL 1.0**. Batas ini adalah geometri administratif generalisasi berbasis daratan, bukan batas FIR, bukan penetapan kedaulatan ruang udara, dan tidak mencakup wilayah laut di luar polygon. Posisi pesawat di atas perairan atau pulau kecil yang tidak tercakup sumber dapat terlewat.
- OpenSky memakai OAuth2 client credentials bila tersedia. Simpan `OPENSKY_CLIENT_ID` dan `OPENSKY_CLIENT_SECRET` hanya di environment server; tanpa keduanya aplikasi mencoba akses anonim. Interval minimum pemantauan adalah `120` detik dengan OAuth2 dan `900` detik untuk anonim. Satu kueri bounding box ini berbiaya `4` kredit menurut dokumentasi OpenSky; interval anonim dipilih agar tetap di bawah kuota anonim harian standar. Respons dan token di-cache di server, dan respons publik dapat di-cache oleh CDN sesuai interval.
- Riwayat lintasan hanya berisi posisi aktual yang diterima selama salah satu overlay aktif, maksimal `6` jam dan `180` titik per pesawat. Jalur diputus bila ada jeda data lebih dari `3` menit; riwayat tidak disimpan permanen.
