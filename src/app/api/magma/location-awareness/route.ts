import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { magmaService } from "@/services/magma/client";

const LocationQuerySchema = z.object({
  lat: z.coerce
    .number()
    .min(-11.5, "Lintang di luar cakupan Indonesia (-11.5 s/d 6.5).")
    .max(6.5, "Lintang di luar cakupan Indonesia (-11.5 s/d 6.5)."),
  lng: z.coerce
    .number()
    .min(94.5, "Bujur di luar cakupan Indonesia (94.5 s/d 141.5).")
    .max(141.5, "Bujur di luar cakupan Indonesia (94.5 s/d 141.5)."),
});

export async function GET(request: NextRequest) {
  const parsed = LocationQuerySchema.safeParse({
    lat: request.nextUrl.searchParams.get("lat"),
    lng: request.nextUrl.searchParams.get("lng"),
  });

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Parameter koordinat lat/lng tidak valid untuk wilayah Indonesia.",
        issues: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const result = await magmaService.getLocationAwareness(
    parsed.data.lat,
    parsed.data.lng
  );

  return NextResponse.json(result, {
    status: 200,
    headers: {
      "Cache-Control": "no-store",
      "X-Geocare-Data-Status": result.upstreamStatus,
    },
  });
}
