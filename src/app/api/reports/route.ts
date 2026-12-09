import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { SESSION_COOKIE_NAME, verifyVolunteerJwt } from "@/lib/auth";
import { communityReportStore } from "@/services/reports/store";

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const ListQuerySchema = z.object({
  category: z
    .enum([
      "ALL",
      "HUJAN_ABU",
      "GUNCANGAN_GEMPA",
      "RETAKAN_TANAH",
      "JALUR_EVAKUASI",
      "VISUAL_KAWAH",
    ])
    .optional()
    .default("ALL"),
});

const CreateReportSchema = z.object({
  category: z.enum([
    "HUJAN_ABU",
    "GUNCANGAN_GEMPA",
    "RETAKAN_TANAH",
    "JALUR_EVAKUASI",
    "VISUAL_KAWAH",
  ]),
  title: z
    .string()
    .trim()
    .min(5, "Judul laporan minimal 5 karakter.")
    .max(90, "Judul laporan maksimal 90 karakter."),
  description: z
    .string()
    .trim()
    .min(12, "Deskripsi kondisi lapangan minimal 12 karakter.")
    .max(500, "Deskripsi maksimal 500 karakter."),
  locationName: z
    .string()
    .trim()
    .min(3, "Nama lokasi minimal 3 karakter.")
    .max(80, "Nama lokasi maksimal 80 karakter."),
  latitude: z.coerce
    .number()
    .min(-12, "Lintang harus berada di wilayah Indonesia (-12 s/d 7).")
    .max(7, "Lintang harus berada di wilayah Indonesia (-12 s/d 7)."),
  longitude: z.coerce
    .number()
    .min(94, "Bujur harus berada di wilayah Indonesia (94 s/d 142).")
    .max(142, "Bujur harus berada di wilayah Indonesia (94 s/d 142)."),
  relatedHazardId: z.string().trim().max(80).optional(),
});

// Verify binary file header bytes so spoofed MIME extensions cannot bypass upload checks.
function matchesImageMagicBytes(bytes: Uint8Array, mime: string): boolean {
  if (bytes.length < 12) {
    return false;
  }

  if (mime === "image/jpeg") {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }

  if (mime === "image/png") {
    return (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47
    );
  }

  if (mime === "image/webp") {
    const riff =
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46;
    const webp =
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50;
    return riff && webp;
  }

  return false;
}

export async function GET(request: NextRequest) {
  const rawCategory = request.nextUrl.searchParams.get("category") ?? undefined;
  const parsed = ListQuerySchema.safeParse({ category: rawCategory });

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Filter kategori laporan warga tidak valid." },
      { status: 400 }
    );
  }

  const allReports = communityReportStore.list();
  const filtered =
    parsed.data.category === "ALL"
      ? allReports
      : allReports.filter((item) => item.category === parsed.data.category);

  return NextResponse.json({ reports: filtered }, { status: 200 });
}

export async function POST(request: NextRequest) {
  const cookieToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const headerAuth = request.headers.get("authorization");
  const bearerToken = headerAuth?.startsWith("Bearer ")
    ? headerAuth.slice(7).trim()
    : null;

  const session = verifyVolunteerJwt(cookieToken || bearerToken);
  if (!session) {
    return NextResponse.json(
      {
        error:
          "Akses ditolak: silakan masuk ke Sesi Relawan terlebih dahulu untuk mengirim laporan warga.",
      },
      { status: 401 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Format pengiriman laporan wajib berupa FormData." },
      { status: 400 }
    );
  }

  const rawFields = {
    category: formData.get("category"),
    title: formData.get("title"),
    description: formData.get("description"),
    locationName: formData.get("locationName"),
    latitude: formData.get("latitude"),
    longitude: formData.get("longitude"),
    relatedHazardId: formData.get("relatedHazardId") || undefined,
  };

  const parsed = CreateReportSchema.safeParse(rawFields);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validasi kolom laporan gagal. Periksa kembali isian Anda.",
        issues: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  let photoDataUrl: string | undefined;
  let photoMimeType: string | undefined;

  const uploadedPhoto = formData.get("photo");
  if (uploadedPhoto instanceof File && uploadedPhoto.size > 0) {
    if (!ALLOWED_IMAGE_MIMES.has(uploadedPhoto.type)) {
      return NextResponse.json(
        {
          error:
            "Tipe file tidak diizinkan. Unggah gambar berformat JPEG, PNG, atau WebP.",
        },
        { status: 415 }
      );
    }

    if (uploadedPhoto.size > MAX_IMAGE_BYTES) {
      return NextResponse.json(
        {
          error: "Ukuran foto melebihi batas maksimum 2 MB.",
        },
        { status: 413 }
      );
    }

    const arrayBuffer = await uploadedPhoto.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    if (!matchesImageMagicBytes(bytes, uploadedPhoto.type)) {
      return NextResponse.json(
        {
          error:
            "Header biner file tidak sesuai dengan format gambar yang diklaim.",
        },
        { status: 415 }
      );
    }

    photoMimeType = uploadedPhoto.type;
    photoDataUrl = `data:${uploadedPhoto.type};base64,${Buffer.from(arrayBuffer).toString("base64")}`;
  }

  const created = communityReportStore.create({
    reporterUnit: session.unitName,
    reporterRole: session.role,
    category: parsed.data.category,
    title: parsed.data.title,
    description: parsed.data.description,
    locationName: parsed.data.locationName,
    coordinates: {
      latitude: parsed.data.latitude,
      longitude: parsed.data.longitude,
    },
    relatedHazardId: parsed.data.relatedHazardId,
    photoDataUrl,
    photoMimeType,
    verifiedSession: true,
    isSimulatedExample: false,
  });

  return NextResponse.json({ report: created }, { status: 201 });
}
