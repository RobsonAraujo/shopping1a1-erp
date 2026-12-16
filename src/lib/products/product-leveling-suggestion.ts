import type { Product } from "@/generated/prisma/client";
import type { LevelableProductFieldKey } from "@/lib/products/product-data";
import { zonedYmd } from "@/lib/report-timezone";

/**
 * Se salvar o cadastro deve oferecer um nivelamento do custo anterior.
 *
 * Nivelar só faz sentido quando um custo real valeu em algum dia já passado:
 * - produto pendente de custo (o cadastro em lote nasce com custo 0) ainda não
 *   entrava no DRE, então o "custo anterior" é um 0 provisório, não um custo;
 * - produto cadastrado hoje não tem dia anterior com o custo antigo.
 */
export function shouldSuggestCostLeveling(
  before: Pick<Product, "needsCostReview" | "createdAt">,
  changedFields: readonly LevelableProductFieldKey[],
  now: Date = new Date(),
): boolean {
  if (changedFields.length === 0) return false;
  if (before.needsCostReview) return false;
  return zonedYmd(before.createdAt) < zonedYmd(now);
}
