import Link from "next/link";
import { UserFeedback } from "@/components/ui/user-feedback";
import type { OpenStockCount } from "@/lib/stock/counts/stock-counts";
import { formatDateTime } from "@/components/stock/stock-format";

/**
 * Aviso de inventário em andamento: cada produto congela na hora em que a
 * contagem dele é digitada. Na Posição leva para a contagem; na contagem,
 * diz também o que contar.
 */
export function StockCountOpenNotice({
  counts,
  showWhatToCount = false,
  linkToCount = true,
}: {
  counts: OpenStockCount[];
  showWhatToCount?: boolean;
  linkToCount?: boolean;
}) {
  if (counts.length === 0) return null;
  return (
    <UserFeedback tone="info" title={counts.length === 1 ? "Inventário em andamento" : "Inventários em andamento"}>
      <ul className="space-y-0.5">
        {counts.map((c) => (
          <li key={c.id}>
            Aberto em {formatDateTime(c.referenceAt)}
            {c.supplierName ? ` · ${c.supplierName}` : " · todos os fornecedores"}
            {linkToCount ? (
              <>
                {" · "}
                <Link
                  href={`/dashboard/inventory/inventario/${c.id}`}
                  className="font-medium text-[var(--primary)] underline-offset-2 hover:underline"
                >
                  Abrir contagem
                </Link>
              </>
            ) : null}
          </li>
        ))}
      </ul>
      <p className="mt-1.5">
        Cada produto congela na hora em que você digita a contagem dele: o que saiu do galpão antes já está no que você
        contou, e o que vender depois baixa normalmente. O Full não entra no inventário.
      </p>
      {showWhatToCount ? (
        <p className="mt-1.5">
          <span className="font-medium text-[var(--foreground)]">O que contar:</span> tudo que está no galpão, o
          separado para o Depósito Flex/Agência e o não separado, inclusive pedidos embalados esperando envio. Não
          conte o Full; o que já foi despachado para o Full e o ML ainda não recebeu vai em &quot;A caminho do
          Full&quot;. Digite cada produto logo depois de contar: a hora da digitação é a hora da contagem.
        </p>
      ) : null}
    </UserFeedback>
  );
}
