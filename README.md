# GEoCARE — Geological Hazard Monitoring & Community Mitigation

Aplikasi web pemantauan bahaya geologi Indonesia, simulasi potensi dampak bencana, pemantauan lalu lintas udara terhadap gunung api aktif, asisten mitigasi AI, serta pelaporan kejadian khusus petugas untuk **MAGMA API Hackathon 2026 (PVMBG, Kementerian ESDM)**.

> **Pernyataan Kepatuhan:** Sumber data kebencanaan mengacu pada **MAGMA Indonesia, PVMBG**. **Aplikasi ini bukan kanal peringatan resmi PVMBG.** Seluruh penetapan tingkat aktivitas gunung api, data gempa, dan rekomendasi zona bahaya mengikuti rilis resmi PVMBG tanpa prediksi oleh AI.

---

## 1. Permasalahan yang Ingin Diselesaikan

1. **Akses informasi geologi yang terfragmentasi:** masyarakat kesulitan membaca data mentah kebencanaan (gunung api, gempa, gerakan tanah, tsunami) beserta konteks jarak aman terhadap lokasi mereka.
2. **Kurangnya konteks spasial & lingkungan:** peta dasar biasa tidak menunjukkan elevasi medan (topografi), arah angin aktual untuk kewaspadaan sebaran abu vulkanik, maupun kedekatan jalur pesawat terhadap gunung api berstatus waspada/siaga/awas.
3. **Keterbatasan alat edukasi & simulasi mitigasi:** masyarakat dan petugas membutuhkan simulasi skenario yang transparan untuk memahami potensi dampak serta panduan kesiapsiagaan berdasarkan data aktual, bukan prediksi fiktif.
4. **Validitas laporan lapangan:** laporan kejadian di ruang publik rentan disinformasi sehingga perlu mekanisme verifikasi dan kontrol akses khusus petugas.

---

## 2. Fitur Utama & Cara Kerja Aplikasi

### A. Peta Utama Geospasial
- **Tampilan awal bersih:** kedua sidebar (kiri & kanan) tertutup saat pertama kali masuk dengan peta **Topografi DEM** dan **Arah Angin** langsung aktif.
- **Topografi Tematik (Hypsometric Tinting DEM):** pewarnaan elevasi aktual dari **AWS / Mapzen Terrarium DEM** (SRTM/ETOPO1/GMTED) lengkap dengan *hillshade 3D* dan garis kontur utama.
- **Pemisahan Warna Tematik Bahaya:** KRB I (kuning), KRB II (oranye), KRB III (merah), Gempa (ungu), Tsunami (biru terang), dan Gerakan Tanah (magenta).
- **Cek Jarak Aman:** tombol **Cek GPS** dan **Klik Peta** menghitung jarak Haversine ke pusat bahaya terdekat dan memeriksa risiko lokasi via PVMBG.
- **Visualisasi Arah Angin Aktual (ON/OFF):** partikel aliran angin bergerak sesuai vektor `wind_direction_10m` dan `wind_speed_10m` dari **Open-Meteo API** (cache 10 menit), terjangkar koordinat geografis sehingga stabil saat zoom, pan, dan rotasi.
- **Pemantauan Pesawat ADS-B & Jalur Gunung Api:** menampilkan posisi & jalur pesawat di dalam polygon wilayah Indonesia (sumber utama **OpenSky Network OAuth2** dengan fallback otomatis **adsb.lol / airplanes.live / adsb.fi**), proyeksi jalur depan untuk screening kedekatan terhadap gunung api berstatus Waspada/Siaga/Awas, indikator status terpisah (`CONNECTED`, `UPDATING`, `DEGRADED`, `STALE`, `EMPTY`, `UNAVAILABLE`), serta **Panel Detail Pesawat** (identitas, kecepatan, ketinggian, heading, vertical rate, riwayat jalur, dan metadata maskapai/rute dari **adsbdb.com** bila tersedia).

### B. Disaster Simulation Engine (`/simulator`)
Tata letak 3 panel dengan scroll independen (**Pengaturan**, **Peta Topografi/Jalan**, **Hasil & AI Insight**):
- **Gunung Api (MVP PVMBG):** preset radius resmi PVMBG, penyangga erupsi `2.5×`, atau radius kustom `1–20 km`, **arah mata angin otomatis** dari data Open-Meteo, serta pencarian fasilitas nyata sekitar lokasi (OSM Overpass API).
- **Gempa Bumi (Hybrid):** GMPE terdokumentasi (**Boore-Joyner-Fumal 1997** untuk kerak dangkal / **Youngs et al. 1997** untuk subduksi), faktor situs SNI 1726, konversi **Worden et al. 2012** (PGA → MMI), dan cincin isoseismal.
- **Tsunami (Tier 1 Screening):** evaluasi ancaman pesisir berbasis parameter sumber gempa + pemindaian elevasi DEM 36 titik. *(Tier 2 propagasi & inundasi numerik jujur ditandai belum tersedia karena dataset batimetri belum terintegrasi.)*
- **Gerakan Tanah (Weighted Overlay):** indeks kerawanan skenario `I = Σ(Wi × Si)` pada grid 5×5 dari elevasi & lereng DEM nyata (bukan probabilitas/prediksi).
- **Riwayat Simulasi:** menyimpan parameter, versi model, dan hasil melalui `/api/simulator/history`.

### C. Hybrid AI Disaster Assistant
- Terintegrasi dengan LLM backend (**Groq / OpenAI-compatible**), *tool calling* ke data aktual MAGMA, basis pengetahuan mitigasi (**RAG**), tabel/grafik terdeduplikasi, dan aksi kontrol peta tervalidasi.
- Mengunci status resmi dari backend dan menolak permintaan prediksi kejadian bencana.

### D. Laporan Kejadian (RBAC Khusus Petugas)
- Terpisah dari menu **Pantauan Bahaya** dan **AI Assistant**.
- Validasi hak akses frontend & backend (`HTTP 401/403`): hanya akun **`PETUGAS`** yang dapat membuat, mengedit, mengubah status (`Draft`, `Menunggu Verifikasi`, `Terverifikasi`, `Dipublikasikan`, `Ditolak`), dan menghapus laporan; publik hanya melihat laporan **`Dipublikasikan`**.
- Mendukung pilih titik lokasi via **GPS / Klik Peta** dengan *reverse geocoding* otomatis dan unggah foto tervalidasi (`JPEG/PNG/WebP`, maks `2 MB`, pemeriksaan *magic bytes*).

---

## 3. Pemanfaatan API MAGMA Indonesia

Seluruh komunikasi ke **MAGMA Indonesia Open API V2** dilakukan **hanya dari sisi server** (Next.js Route Handlers) tanpa mengekspos kredensial ke browser:

| Mekanisme | Implementasi | File Utama |
| :--- | :--- | :--- |
| **Isolasi Kredensial & Proxy** | `MAGMA_APP_ID`, `MAGMA_SECRET_KEY`, dan Bearer Token hanya dibaca di server (tanpa prefix `NEXT_PUBLIC_`). | `src/services/magma/tokenManager.ts`, `src/app/api/geology/route.ts` |
| **Pembatasan Login 1× / Jam** | Token disimpan beserta `expiresAtMs` dan riwayat login untuk mencegah login berulang sebelum jeda 1 jam berakhir. | `src/services/magma/tokenManager.ts` |
| **Caching & Anti-Polling** | Response geologi di-cache `3 menit` (`180.000 ms`); permintaan ulang klien `< 3 detik` ditolak `HTTP 429`. | `src/services/magma/cache.ts` |
| **Integrasi Data Resmi** | Mengambil daftar & status gunung api, laporan erupsi, gempa bumi, gerakan tanah, lookup risiko lokasi (`location-awareness`), serta proxy WMS KRB resmi (whitelist). | `src/services/magma/client.ts`, `src/app/api/magma/` |
| **Atribusi Permanen** | Footer permanen memuat sumber `MAGMA Indonesia, PVMBG`, usia cache, dan disclaimer bukan kanal peringatan resmi. | `src/components/hud/BottomAttributionBar.tsx` |

---

## 4. Teknologi yang Digunakan

- **Frontend & Framework:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Lucide Icons
- **Peta & Geospasial:** MapLibre GL JS 5, GeoJSON, Haversine Formula, AWS/Mapzen Terrarium DEM (`raster-dem` + `hillshade` 3D), OpenStreetMap & Overpass API
- **Data Eksternal & AI:** MAGMA Indonesia Open API V2 (PVMBG), Open-Meteo API (angin, elevasi DEM, curah hujan), OpenSky Network OAuth2 (+ fallback `adsb.lol`, `airplanes.live`, `adsb.fi`), `adsbdb.com` (metadata pesawat/rute), Groq / OpenAI-compatible LLM
- **Keamanan & Validasi:** Zod, JWT HMAC-SHA256 (`HttpOnly`, `SameSite=Lax`), validasi *magic bytes* unggah gambar

---

## 5. Petunjuk Instalasi & Penggunaan

### Prasyarat
- Node.js `v20+` dan `npm` `v10+`

### Instalasi Lokal
1. Instal dependensi:
   ```bash
   npm install
   ```
2. Buat file `.env` di root proyek (jangan di-commit ke GitHub):
   ```env
   # MAGMA Indonesia API ("false" untuk live, "true" untuk mock lokal)
   USE_MOCK_MAGMA="false"
   MAGMA_API_BASE_URL="<url_magma>"
   MAGMA_VOLCANO_ENDPOINT="<endpoint_volcano>"
   MAGMA_ERUPTION_ENDPOINT="<endpoint_eruption>"
   MAGMA_EARTHQUAKE_ENDPOINT="<endpoint_earthquake>"
   MAGMA_LANDSLIDE_ENDPOINT="<endpoint_landslide>"
   MAGMA_APP_ID="<app_id_resmi>"
   MAGMA_SECRET_KEY="<secret_key_resmi>"
   MAGMA_CACHE_TTL_MS="180000"
   MAGMA_LOCATION_CACHE_TTL_MS="180000"
   MAGMA_MIN_POLL_INTERVAL_MS="3000"

   # Auth Laporan Petugas
   REPORT_JWT_SECRET="<minimal_32_karakter_acak>"

   # Opsional: Hybrid AI Assistant
   AI_PROVIDER="groq"
   AI_API_KEY="<api_key_llm>"
   AI_MODEL="openai/gpt-oss-120b"
   AI_BASE_URL="https://api.groq.com/openai/v1"

   # Opsional: OpenSky ADS-B OAuth2
   OPENSKY_CLIENT_ID="<client_id>"
   OPENSKY_CLIENT_SECRET="<client_secret>"
   OPENSKY_REFRESH_SECONDS="60"
   ```
3. Jalankan aplikasi:
   ```bash
   npm run dev
   ```
   - Peta Utama: `http://localhost:3000`
   - Disaster Impact Simulator: `http://localhost:3000/simulator`
4. Pemeriksaan tipe & build produksi:
   ```bash
   npm run typecheck
   npm run build
   npm start
   ```

### Cara Penggunaan Singkat
- **Peta Utama (`/`):** klik **Pantauan Bahaya** / **Laporan Kejadian** / **AI Assistant** pada navbar untuk membuka panel; gunakan **Cek GPS** atau **Klik Peta** untuk mengukur jarak aman; aktifkan **Pesawat** & **Jalur** lalu klik simbol pesawat untuk melihat detail & rute; gunakan **Legenda** untuk keterangan warna elevasi DEM dan zona bahaya.
- **Simulasi (`/simulator`):** pilih jenis bencana (**Gunung Api**, **Gempa Bumi**, **Tsunami**, **Gerakan Tanah**), pilih lokasi di peta, atur parameter, lalu tekan **Mulai Simulasi / Jalankan Analisis**.

### Catatan Deploy Vercel
- Import repository dari GitHub ke Vercel dan masukkan seluruh variabel `.env` ke **Settings → Environment Variables**.
- Store laporan petugas (`in-memory`) dan `.cache/` (`magma-token.json`, `simulation-history.json`) bersifat sementara pada lingkungan serverless; untuk penyimpanan permanen gunakan database eksternal (mis. PostgreSQL/Supabase).
