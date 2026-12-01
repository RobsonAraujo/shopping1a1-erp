"use client";

import { Button } from "@/components/ui/button";
import { BlockingOverlay } from "@/components/ui/blocking-overlay";
import { dreMonthShortLabel } from "@/lib/dre/dre-table-rows";

export type DreSyncOverlayItem = {
  month: number;
  message: string;
};

export function DreSyncOverlay({
  year,
  items,
  syncingAll = false,
  onCancel,
}: {
  year: number;
  items: DreSyncOverlayItem[];
  syncingAll?: boolean;
  onCancel?: () => void;
}) {
  const title =
    syncingAll || items.length > 1
      ? "Sincronizando DRE"
      : `Sincronizando ${dreMonthShortLabel(items[0]?.month ?? 1)}/${year}`;

  return (
    <BlockingOverlay
      title={title}
      description={
        <div className="space-y-1">
          {items.map((item) => (
            <p key={item.month}>
              {items.length > 1 ? (
                <>
                  <span className="font-medium text-[var(--foreground)]">
                    {dreMonthShortLabel(item.month)}
                  </span>
                  {": "}
                </>
              ) : null}
              {item.message}
            </p>
          ))}
        </div>
      }
    >
      <p className="mt-3 text-xs leading-relaxed text-[var(--muted-foreground)]">
        Consultando Mercado Livre e recalculando o(s) mês(es). Meses
        com muitos pedidos podem levar alguns minutos.
      </p>
      {onCancel ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-3"
          onClick={onCancel}
        >
          Cancelar
        </Button>
      ) : null}
    </BlockingOverlay>
  );
}
