import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { runHybridDisasterAssistant } from "@/services/ai/orchestrator";
import { magmaService } from "@/services/magma/client";

const CopilotRequestSchema = z.object({
  hazardId: z.string().max(80).nullable().optional(),
  userCoordinates: z
    .object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
    })
    .nullable()
    .optional(),
  customQuestion: z.string().trim().max(400).optional(),
  conversationHistory: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        text: z.string().trim().max(2000),
      })
    )
    .max(8)
    .optional(),
});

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

  const parsed = CopilotRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validasi parameter AI Copilot gagal.",
        issues: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  try {
    const geology = await magmaService.getCombinedGeology();
    const { hazardId, userCoordinates, customQuestion, conversationHistory } =
      parsed.data;

    const responsePayload = await runHybridDisasterAssistant({
      geology,
      question:
        customQuestion || "Berikan ringkasan pantauan geologi hari ini.",
      history: conversationHistory ?? [],
      userCoordinates,
      hazardId,
    });

    return NextResponse.json(responsePayload, { status: 200 });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Gagal menyusun panduan mitigasi kontekstual.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
