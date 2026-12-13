import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { runEarthquakeSimulation } from "@/services/simulator/earthquakeEngine";
import { runLandslideSimulation } from "@/services/simulator/landslideEngine";
import { runTsunamiSimulation } from "@/services/simulator/tsunamiEngine";

const EarthquakeSchema = z.object({
  hazardType: z.literal("earthquake"),
  magnitude: z.coerce.number().min(3.0).max(9.0),
  depthKm: z.coerce.number().min(0).max(300),
  latitude: z.coerce.number().min(-15).max(10),
  longitude: z.coerce.number().min(90).max(145),
  soilType: z.enum(["hard", "medium", "soft"]),
});

const TsunamiSchema = z.object({
  hazardType: z.literal("tsunami"),
  magnitude: z.coerce.number().min(5.0).max(9.0),
  depthKm: z.coerce.number().min(0).max(100),
  latitude: z.coerce.number().min(-15).max(10),
  longitude: z.coerce.number().min(90).max(145),
  deformation: z.enum(["unknown", "low", "moderate", "high"]),
  initialWaveHeightM: z.coerce.number().min(0).max(30).optional(),
});

const LandslideSchema = z.object({
  hazardType: z.literal("landslide"),
  latitude: z.coerce.number().min(-15).max(10),
  longitude: z.coerce.number().min(90).max(145),
  rainfallMm24h: z.coerce.number().min(0).max(500),
  slopeDeg: z.coerce.number().min(0).max(90),
  soilType: z.enum(["clay", "sand", "silt", "rocky", "mixed"]),
  landCover: z.enum([
    "forest",
    "plantation",
    "agriculture",
    "settlement",
    "bare",
  ]),
  drainage: z.enum(["good", "moderate", "poor"]),
  disturbance: z.enum(["none", "moderate", "high"]),
});

const RunSimulationSchema = z.discriminatedUnion("hazardType", [
  EarthquakeSchema,
  TsunamiSchema,
  LandslideSchema,
]);

export async function POST(request: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Payload JSON tidak valid." },
      { status: 400 }
    );
  }

  const parsed = RunSimulationSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Parameter simulasi di luar rentang atau tidak valid.",
        issues: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  try {
    const data = parsed.data;
    if (data.hazardType === "earthquake") {
      const result = await runEarthquakeSimulation({
        magnitude: data.magnitude,
        depthKm: data.depthKm,
        latitude: data.latitude,
        longitude: data.longitude,
        soilType: data.soilType,
      });
      return NextResponse.json(result);
    }

    if (data.hazardType === "tsunami") {
      const result = await runTsunamiSimulation({
        magnitude: data.magnitude,
        depthKm: data.depthKm,
        latitude: data.latitude,
        longitude: data.longitude,
        deformation: data.deformation,
        initialWaveHeightM: data.initialWaveHeightM,
      });
      return NextResponse.json(result);
    }

    const result = await runLandslideSimulation({
      latitude: data.latitude,
      longitude: data.longitude,
      rainfallMm24h: data.rainfallMm24h,
      slopeDeg: data.slopeDeg,
      soilType: data.soilType,
      landCover: data.landCover,
      drainage: data.drainage,
      disturbance: data.disturbance,
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Gagal menjalankan Disaster Simulation Engine.",
      },
      { status: 500 }
    );
  }
}
