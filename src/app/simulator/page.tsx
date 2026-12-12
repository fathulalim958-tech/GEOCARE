import React from "react";
import { ImpactSimulatorShell } from "@/components/simulator/ImpactSimulatorShell";
import { magmaService } from "@/services/magma/client";

export const dynamic = "force-dynamic";

export default async function SimulatorPage() {
  const initialGeology = await magmaService.getCombinedGeology();
  return <ImpactSimulatorShell initialGeology={initialGeology} />;
}
