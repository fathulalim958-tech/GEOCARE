import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { geologyCache } from "@/services/magma/cache";
import { magmaService } from "@/services/magma/client";

const GeologyQuerySchema = z.object({
  category: z
    .enum(["all", "volcano", "earthquake", "tsunami", "landslide"])
    .optional()
    .default("all"),
});

function resolveClientKey(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  return request.headers.get("x-real-ip") || "local-client";
}

export async function GET(request: NextRequest) {
  const rawCategory = request.nextUrl.searchParams.get("category") ?? undefined;
  const parsedQuery = GeologyQuerySchema.safeParse({ category: rawCategory });

  if (!parsedQuery.success) {
    return NextResponse.json(
      {
        error: "Parameter kategori geologi tidak valid.",
        issues: parsedQuery.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const clientKey = resolveClientKey(request);
  const pollCheck = geologyCache.checkClientPollAllowed(clientKey);
  if (!pollCheck.allowed) {
    const retrySec = Math.max(1, Math.ceil(pollCheck.retryAfterMs / 1000));
    return NextResponse.json(
      {
        error: `Permintaan terlalu cepat. Interval minimum pembaruan adalah 3 detik (coba lagi dalam ${retrySec} detik).`,
        retryAfterMs: pollCheck.retryAfterMs,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(retrySec),
        },
      }
    );
  }

  try {
    const data = await magmaService.getCombinedGeology();
    const { category } = parsedQuery.data;

    const filtered = {
      volcanoes:
        category === "all" || category === "volcano" ? data.volcanoes : [],
      earthquakes:
        category === "all" || category === "earthquake" ? data.earthquakes : [],
      tsunamis:
        category === "all" || category === "tsunami" ? data.tsunamis : [],
      landslides:
        category === "all" || category === "landslide" ? data.landslides : [],
      meta: data.meta,
    };

    return NextResponse.json(filtered, {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
        "X-Geocare-Data-Status": data.meta.upstreamStatus || data.meta.dataSourceMode,
      },
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Terjadi kesalahan saat memuat data geologi dari server.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
