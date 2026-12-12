# GEOCARE: Geological Disaster Intelligence & Community Response

**GEOCARE** adalah aplikasi web pemantauan bahaya geologi, kalkulasi kedekatan radius aman berbasis jarak Haversine, edukasi mitigasi kontekstual, dan pelaporan kondisi lapangan komunitas yang dirancang untuk kompetisi **MAGMA API Hackathon 2026 (PVMBG, Kementerian ESDM)**.

> **Pernyataan Kepatuhan Resmi:** Sumber data geologi mengacu pada **MAGMA Indonesia, PVMBG**. **Aplikasi ini bukan kanal peringatan resmi PVMBG.** Seluruh penetapan tingkat aktivitas gunung api (Level I Normal hingga Level IV Awas), parameter gempa bumi, dan rekomendasi zona bahaya mengikuti rilis resmi PVMBG tanpa prediksi atau pengubahan status oleh AI.

---

## 1. Kepatuhan Aturan Kompetisi

| Aturan Kompetisi | Implementasi Teknis di GEOCARE | Lokasi Kode |
| :--- | :--- | :--- |
| **Isolasi Kredensial & Proxy Server** | `MAGMA_APP_ID`, `MAGMA_SECRET_KEY`, dan `Bearer Token` hanya dibaca di proses Node.js server tanpa prefix `NEXT_PUBLIC_`. Klien hanya memanggil `/api/geology`; katalog `/api/v2/volcano/list` melengkapi simbol untuk gunung api tanpa laporan harian. | `src/services/magma/tokenManager.ts`, `src/app/api/geology/route.ts`, `src/services/magma/client.ts` |
| **Batas Autentikasi Maks 1x / Jam** | `MagmaTokenManager` menyimpan token beserta `expiresAtMs` dan riwayat waktu login pada memori singleton serta `.cache/magma-token.json`, serta menolak login ulang sebelum jeda 1 jam berakhir. | `src/services/magma/tokenManager.ts` |
| **Response Caching 3 Menit & Anti-Polling < 3 Detik** | `GeologyResponseCache` menyimpan payload geologi selama `180.000 ms` (3 menit) dan mengembalikan HTTP `429 Too Many Requests` (`Retry-After`) bila satu klien memanggil ulang di bawah `3.000 ms`. | `src/services/magma/cache.ts`, `src/app/api/geology/route.ts` |
| **Atribusi Permanen & Larangan Logo Pemerintah** | Footer permanen memuat sumber `MAGMA Indonesia, PVMBG`, timestamp + usia cache, dan disclaimer resmi. Identitas aplikasi memakai SVG vektor orisinal GEOCARE. | `src/components/hud/BottomAttributionBar.tsx`, `src/components/brand/GeocareLogo.tsx` |
| **Larangan Prediksi AI** | Endpoint `/api/ai/copilot` mengunci status resmi dari `MagmaService`, menolak pertanyaan prediksi waktu letusan/gempa, dan hanya menghasilkan penjelasan istilah teknis, langkah evakuasi resmi, serta checklist tas siaga 72 jam. | `src/app/api/ai/copilot/route.ts` |
| **Validasi Input & Keamanan Unggah Laporan** | Seluruh parameter API divalidasi dengan `zod`. Pengiriman laporan warga mewajibkan cookie JWT `HS256` (`HttpOnly`, `SameSite=Lax`) serta pemeriksaan tipe MIME (`JPEG/PNG/WebP`), ukuran maksimum `2 MB`, dan verifikasi *magic bytes* header biner gambar. | `src/lib/auth.ts`, `src/app/api/reports/route.ts`, `src/app/api/reports/auth/route.ts` |
| **100% Open-Source** | Memakai Next.js 15, MapLibre GL JS, peta dasar OpenStreetMap & Esri World Topographic, Tailwind CSS, Zod, dan Lucide Icons. Tampilan awal berpusat pada seluruh wilayah Indonesia dalam mode 2D. | `THIRD_PARTY_LICENSES.md` |

---

## 2. Arsitektur Sistem & Struktur Folder

```text
src/
├── app/
│   ├── api/
│   │   ├── ai/copilot/route.ts      # Asisten edukasi mitigasi non-prediktif + fallback rule engine
│   │   ├── geology/route.ts         # Proxy geologi tervalidasi Zod + cache 3m + rate-limit 3s
│   │   └── reports/
│   │       ├── auth/route.ts        # Penerbit & pemeriksa sesi cookie JWT HttpOnly relawan
│   │       └── route.ts             # Feed laporan komunitas & unggah foto (maks 2MB + magic-byte check)
│   ├── globals.css                  # Tema dasar #090D16, indikator fokus WCAG AA, aturan reduced-motion
│   ├── layout.tsx                   # Dokumen utama berbahasa Indonesia (lang="id")
│   └── page.tsx                     # Server Component penyedia snapshot awal tanpa waterfall
├── components/
│   ├── brand/GeocareLogo.tsx        # Logo SVG geometris orisinal GEOCARE
│   ├── hud/
│   │   ├── TopHudBar.tsx            # Status cache/API, pemilih tampilan 2D/3D, peta dasar, jeda animasi
│   │   └── BottomAttributionBar.tsx # Banner atribusi wajib PVMBG & status kuota login 1x/jam
│   ├── map/
│   │   ├── GeologicalMapCanvas.tsx  # Kanvas peta Indonesia 2D/3D, poligon radius, garis Haversine
│   │   └── ProximityStatusBanner.tsx# Kalkulator radius aman GPS / klik peta / titik uji cepat
│   ├── panels/
│   │   ├── HazardFeedPanel.tsx      # Filter kategori bahaya & kartu prioritas Level IV Awas
│   │   └── RightWorkspacePanel.tsx  # Tab Edukasi Mitigasi (Checklist 72 jam) & Tab Laporan Warga
│   └── CommandCenterShell.tsx       # Tata letak responsif 3 tahap (Seluler, Tablet, Desktop)
├── lib/
│   ├── auth.ts                      # Penandatanganan & verifikasi JWT HMAC-SHA256
│   ├── cn.ts                        # Helper kelas Tailwind
│   └── geo.ts                       # Rumus Haversine, klasifikasi zona bahaya, generator poligon GeoJSON
├── services/
│   ├── magma/
│   │   ├── cache.ts                 # Singleton cache TTL 3 menit & penjaga jeda polling 3 detik
│   │   ├── client.ts                # Adapter Pattern (MockMagmaAdapter & LiveMagmaApiAdapter)
│   │   ├── mockData.ts              # Dataset simulasi realistis Indonesia (berlabel [SIMULASI])
│   │   └── tokenManager.ts          # Manajer token server-side dengan batas autentikasi 1x/jam
│   └── reports/store.ts             # Penyimpanan laporan komunitas terverifikasi
└── types/
    └── geology.ts                   # Kontrak TypeScript ketat untuk Gunung Api, Gempa, Tsunami, Longsor
```

---

## 3. Panduan Instalasi & Menjalankan Proyek

### Prasyarat
- Node.js `v20+` (teruji pada Node.js `v26` dan Next.js `15.5.29`)
- `npm` `v10+`

### Langkah Instalasi

1. Salin berkas konfigurasi environment:
   ```bash
   cp .env.example .env.local
   ```

2. Instal seluruh dependensi:
   ```bash
   npm install
   ```

3. Jalankan server pengembangan (secara bawaan berjalan dalam mode `USE_MOCK_MAGMA="true"` sehingga langsung dapat diuji tanpa koneksi kredensial eksternal):
   ```bash
   npm run dev
   ```
   Buka `http://localhost:3000` di peramban.

4. Untuk beralih ke endpoint resmi **MAGMA API** saat evaluasi kompetisi, perbarui `.env.local`:
   ```env
   USE_MOCK_MAGMA="false"
   MAGMA_APP_ID="<app_id_resmi_dari_panitia>"
   MAGMA_SECRET_KEY="<secret_key_resmi_dari_panitia>"
   REPORT_JWT_SECRET="<32_karakter_acak_aman>"
   ```
   Lalu jalankan build produksi:
   ```bash
   npm run typecheck
   npm run build
   npm start
   ```

---

## 4. Alur Keamanan API & Simulasi Pengujian Fitur

1. **Uji Kalkulasi Radius Bahaya Haversine**:
   - Tekan tombol **Cek GPS Saya**, aktifkan **Klik Titik Peta** lalu klik area mana pun di peta 3D, atau gunakan tombol uji cepat seperti **Lereng Merapi (3.8 km)** untuk melihat lingkaran poligon GeoJSON radius bahaya dan garis penghubung Haversine secara langsung.
2. **Uji Anti-Polling < 3 Detik**:
   - Tekan tombol **Segarkan** dua kali berturut-turut dalam waktu kurang dari 3 detik. Server `/api/geology` akan menahan permintaan kedua dengan status HTTP `429` dan menampilkan pemberitahuan batas jeda pada Top HUD.
3. **Uji Proteksi JWT & Unggah Laporan Warga**:
   - Buka tab **Respons Warga** pada panel kanan.
   - Masuk menggunakan nama pos relawan (misal `Pos Siaga Desa Umbulharjo`) dan kode verifikasi demo `SIAGA2026`. Server menerbitkan cookie `geocare_volunteer_token` bertanda tangan `HMAC-SHA256` (`HttpOnly`).
   - Kirim laporan lapangan beserta foto (`JPEG/PNG/WebP` maksimal `2 MB`). Titik laporan langsung muncul pada peta 3D.

---

## 5. Catatan Penggunaan AI Assistant

- **Di Dalam Produk (Runtime Copilot)**: Copilot pada `/api/ai/copilot` menjawab pertanyaan tentang seluruh fitur dan panduan situs, serta data aktif gunung api, gempa, tsunami, gerakan tanah, dan laporan warga. Konteks mencakup sumber/status data dan riwayat percakapan terakhir agar pertanyaan lanjutan tetap dipahami. Jika `AI_API_KEY` diisi, LLM dibatasi pada konteks GEOCARE; jika dikosongkan, *rule engine* memberi jawaban untuk panduan situs dan topik mitigasi yang didukung. Copilot tidak menjawab seolah memiliki data yang tidak tersedia, bukan kanal peringatan resmi, dan dilarang memprediksi letusan atau gempa maupun mengubah status PVMBG.
- **Dalam Pengembangan Perangkat Lunak**: Bantuan asisten kode AI selama pengembangan diarahkan untuk penulisan kerangka kode TypeScript, pengujian kontras aksesibilitas WCAG AA, serta pemeriksaan kualitas arsitektur. Seluruh aturan bisnis keamanan proxy MAGMA, pembatasan token 1x/jam, dan kepatuhan atribusi PVMBG diverifikasi secara langsung pada kode sumber.
