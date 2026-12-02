import { prisma } from "@/lib/db/db";

/** O pedaço do Prisma que esta escrita usa — recebido por parâmetro para o
 * teste trocar por um falso sem banco. */
export type ProductStatusDb = {
  product: {
    updateMany(args: {
      where: { mlItemId: string; organizationId: string };
      data: { active: boolean };
    }): Promise<{ count: number }>;
  };
};

export type SetProductActiveResult =
  | { ok: true; product: { mlItemId: string; active: boolean } }
  | { ok: false; reason: "not_found" };

/**
 * Ativa ou desativa o cadastro do produto **desta organização** (flag
 * `Product.active`, só na Maipo; o anúncio no Mercado Livre não muda).
 *
 * `updateMany` com o tenant no `where`: um `mlItemId` de outra organização,
 * ou de um anúncio sem cadastro (o Kanban mostra anúncio sem cadastro), não
 * atualiza nada e volta `not_found`, em vez de estourar exceção.
 */
export async function setProductActiveStatus(
  organizationId: string,
  mlItemId: string,
  active: boolean,
  db: ProductStatusDb = prisma,
): Promise<SetProductActiveResult> {
  const { count } = await db.product.updateMany({
    where: { mlItemId, organizationId },
    data: { active },
  });
  if (count === 0) return { ok: false, reason: "not_found" };
  return { ok: true, product: { mlItemId, active } };
}
