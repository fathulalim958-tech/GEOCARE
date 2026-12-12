export interface MagmaLoginResponse {
  token: string;
  type: string;
  days_remaining?: number;
  expired_at: string;
}

export interface MagmaVolcanoVarItem {
  gunung_api: {
    code: string;
    nama: string;
    deskripsi: string;
    status: number;
    koordinat: {
      latitude: number;
      longitude: number;
    };
    elevation: number;
  };
  laporan_terakhir: {
    noticenumber: string;
    tanggal: string;
    dibuat_oleh?: string;
    visual?: {
      deskripsi?: string;
      lainnya?: string;
      foto?: string | null;
    };
    klimatologi?: {
      deskripsi?: string;
    };
    gempa?: {
      deskripsi?: string[];
      grafik?: string;
    };
    rekomendasi?: string;
  };
  url?: string;
  share?: {
    url?: string;
    description?: string;
    photo?: string | null;
  };
}

export interface MagmaVolcanoListItem {
  ga_code: string;
  ga_nama_gapi: string;
  ga_kab_gapi: string | null;
  ga_prov_gapi: string | null;
  ga_koter_gapi: string | null;
  ga_elev_gapi: number;
  ga_lat_gapi: number;
  ga_lon_gapi: number;
  ga_status: number;
  has_vona: boolean;
  url: string;
  since?: {
    date: string;
    timezone_type: number;
    timezone: string;
  };
}

export interface MagmaVolcanoVenItem {
  id: string;
  code_ga: string;
  nama_gunung_api: string;
  latitude: number;
  longitude: number;
  elevation: number;
  local_date: string;
  local_time: string;
  local_datetime: string;
  time_zone: string;
  iso_datetime: string;
  foto: string | null;
  tingkat_aktivitas: string;
  rekomendasi: string;
  deskripsi?: {
    visual?: string;
    instrumental?: string;
  };
  pelapor?: string;
  share?: {
    url?: string;
    description?: string;
    photo?: string | null;
  };
}

export interface MagmaPaginatedResponse<T> {
  data: T[];
  links?: {
    first?: string | null;
    last?: string | null;
    prev?: string | null;
    next?: string | null;
  };
  meta?: {
    current_page?: number;
    last_page?: number;
    total?: number;
  };
}

export type MagmaVolcanoVenResponse = MagmaPaginatedResponse<MagmaVolcanoVenItem>;

export interface MagmaEarthquakeItem {
  id: string;
  judul: string;
  deskripsi: string;
  rekomendasi: string;
  date?: string;
  local_datetime: string;
  time_zone?: string;
  magnitude: number;
  kedalaman: number;
  latitude: number;
  longitude: number;
  lokasi: string;
  kota_terdekat?: string;
  zone?: string;
  intensitas: string | null;
  berpotensi_tsunami: boolean;
  url?: string;
  thumbnail?: string | null;
  share?: {
    url?: string;
    description?: string;
  };
}

export type MagmaEarthquakeResponse = MagmaPaginatedResponse<MagmaEarthquakeItem>;

export interface MagmaGroundMovementItem {
  id: string;
  judul: string;
  pelapor?: string;
  local_datetime: string;
  updated_at?: string;
  time_zone?: string;
  iso_datetime?: string;
  latitude: number;
  longitude: number;
  provinsi: string;
  kabupaten_kota: string;
  kecamatan: string;
  kelurahan: string;
  deskripsi: string;
  kerentanan: string;
  rekomendasi: string;
  url?: string;
  thumbnail?: string | null;
  share?: {
    url?: string;
    description?: string;
  };
}

export type MagmaGroundMovementResponse =
  MagmaPaginatedResponse<MagmaGroundMovementItem>;

export interface MagmaLocationAwarenessResponse {
  success: boolean;
  message?: string;
  data?: {
    provinsi: string | null;
    kab_kota: string | null;
    volcano: {
      id?: number;
      object_id1?: number;
      namobj: string;
      remark: string;
      indga: number;
    } | null;
    volcano_advisory: {
      namobj?: string;
      remark: string;
      indga?: number;
    } | null;
    ground_movement: {
      id?: number;
      unsur: string;
      keterangan: string;
      wilayah: string;
      zona: string;
    } | null;
    earthquake: {
      krbid?: string;
      kelas: string;
      namobj: string;
    } | null;
    tsunami: {
      unsur: string;
      wilayah?: string;
      tahun?: string | number;
    } | null;
  };
}
