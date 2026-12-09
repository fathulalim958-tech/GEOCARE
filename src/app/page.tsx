import React from "react";
import { CommandCenterShell } from "@/components/CommandCenterShell";
import { magmaService } from "@/services/magma/client";
import { communityReportStore } from "@/services/reports/store";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [initialGeology, initialReports] = await Promise.all([
    magmaService.getCombinedGeology(),
    Promise.resolve(communityReportStore.list()),
  ]);

  return (
    <CommandCenterShell
      initialGeology={initialGeology}
      initialReports={initialReports}
    />
  );
}
