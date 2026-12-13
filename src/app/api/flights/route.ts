import { NextResponse } from "next/server";
import { getOpenSkyFlightFeed } from "@/services/flights/openSky";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const maxDuration = 30;

export async function GET() {
  const payload = await getOpenSkyFlightFeed();
  return NextResponse.json(payload, {
    headers: {
      "Cache-Control": `public, max-age=0, s-maxage=${payload.refreshAfterSeconds}`,
    },
  });
}
