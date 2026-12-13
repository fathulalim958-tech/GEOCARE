import { NextRequest, NextResponse } from "next/server";
import {
  fetchDemSlopeGrid,
  getAutomaticGeographicData,
} from "@/services/simulator/geographicDataService";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const lat = Number(searchParams.get("lat"));
  const lng = Number(searchParams.get("lng"));
  const includeSlope = searchParams.get("includeSlope") === "true";

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -15 ||
    lat > 10 ||
    lng < 90 ||
    lng > 145
  ) {
    return NextResponse.json(
      { error: "Koordinat harus berada di dalam wilayah Indonesia." },
      { status: 400 }
    );
  }

  try {
    const [auto, demGrid] = await Promise.all([
      getAutomaticGeographicData(lat, lng),
      includeSlope
        ? fetchDemSlopeGrid(lat, lng, 3, 0.5)
        : Promise.resolve({ cells: [], status: "UNAVAILABLE" as const }),
    ]);

    const centerCell = demGrid.cells.find((c) => c.row === 1 && c.col === 1);

    return NextResponse.json({
      ...auto,
      estimatedSlopeDeg: centerCell ? centerCell.slopeDeg : null,
    });
  } catch {
    return NextResponse.json(
      { error: "Gagal memuat pratinjau data geografis otomatis." },
      { status: 500 }
    );
  }
}
