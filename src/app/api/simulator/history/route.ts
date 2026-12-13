import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { simulationHistoryStore } from "@/services/simulator/historyStore";
import type { SimulationHistoryRecord } from "@/services/simulator/types";

const SaveHistorySchema = z.object({
  hazardType: z.enum(["earthquake", "tsunami", "landslide"]),
  locationName: z.string().trim().min(1).max(200),
  coordinates: z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
  }),
  modelVersion: z.string().trim().min(1).max(180),
  summaryHeadline: z.string().trim().min(1).max(240),
  result: z.record(z.unknown()),
});

export async function GET() {
  const items = simulationHistoryStore.list();
  return NextResponse.json({
    total: items.length,
    items,
  });
}

export async function POST(request: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Payload riwayat tidak valid." },
      { status: 400 }
    );
  }

  const parsed = SaveHistorySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Struktur data riwayat simulasi tidak valid." },
      { status: 400 }
    );
  }

  const record: SimulationHistoryRecord = {
    id: `sim-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    hazardType: parsed.data.hazardType,
    locationName: parsed.data.locationName,
    coordinates: parsed.data.coordinates,
    modelVersion: parsed.data.modelVersion,
    summaryHeadline: parsed.data.summaryHeadline,
    createdAt: new Date().toISOString(),
    result: parsed.data.result as unknown as SimulationHistoryRecord["result"],
  };

  simulationHistoryStore.save(record);
  return NextResponse.json({ saved: true, record }, { status: 201 });
}

export async function DELETE(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Parameter id wajib diisi." }, { status: 400 });
  }
  const deleted = simulationHistoryStore.delete(id);
  return NextResponse.json({ deleted });
}
