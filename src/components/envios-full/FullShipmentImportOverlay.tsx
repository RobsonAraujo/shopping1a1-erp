"use client";

import { BlockingOverlay } from "@/components/ui/blocking-overlay";

export type FullShipmentImportProgress = {
  message: string;
};

export function FullShipmentImportOverlay({
  progress,
}: {
  progress: FullShipmentImportProgress;
}) {
  return (
    <BlockingOverlay title="Importando coletas Full" description={progress.message}>
      <p className="mt-3 text-xs leading-relaxed text-[var(--muted-foreground)]">
        Consultando o faturamento do Mercado Livre. Isso pode levar alguns
        segundos.
      </p>
    </BlockingOverlay>
  );
}
