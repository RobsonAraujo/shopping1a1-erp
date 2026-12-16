import {
  HOME_WIDGET_LIST_CAP,
  HomeWidgetList,
  HomeWidgetListRow,
} from "@/components/home/grid/HomeWidgetCard";
import { formatFinancialMoney } from "@/lib/pricing/financial-margin";
import { sellerListingModifyUrl } from "@/lib/mercadolibre/links/seller-listing-url";
import type { PmaAlertRow } from "@/lib/home/widgets/pma-alert-data";

/** Só o corpo da lista — o cabeçalho, o contador e o estado vazio são do
 * `HomeWidgetCard` de quem renderiza. */
export function DashboardPmaAlertPanel({ rows }: { rows: PmaAlertRow[] }) {
  return (
    <HomeWidgetList hiddenCount={Math.max(0, rows.length - HOME_WIDGET_LIST_CAP)}>
      {rows.slice(0, HOME_WIDGET_LIST_CAP).map((row) => (
        <HomeWidgetListRow
          key={row.mlItemId}
          mlItemId={row.mlItemId}
          listingTitle={row.title}
          mercadoLivre={{ href: sellerListingModifyUrl(row.mlItemId), verb: "Editar" }}
          imageUrl={row.imageUrl}
          title={row.sku}
          subtitle={`${formatFinancialMoney(row.currentPrice)} · PMA ${formatFinancialMoney(row.pmaPrice)}`}
          trailing={`-${row.shortfallPercent.toLocaleString("pt-BR", {
            maximumFractionDigits: 1,
          })}%`}
          trailingClassName="text-rose-700"
        />
      ))}
    </HomeWidgetList>
  );
}
