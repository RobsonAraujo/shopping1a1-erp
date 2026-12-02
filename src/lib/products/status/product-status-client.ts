import { readApiError } from "@/lib/api/api-client-error";

export type ProductActiveRequestResult =
  | { ok: true; active: boolean }
  | { ok: false; message: string };

/**
 * Ativa ou desativa o produto pela rota `PATCH /api/products/[mlItemId]/status`
 * (flag da Maipo; o anúncio no ML não muda). Usado por Produtos e pelo
 * "Desativar produto" do Kanban do Full. A mensagem de erro já vem pronta para
 * o usuário.
 */
export async function requestProductActive(
  mlItemId: string,
  active: boolean,
): Promise<ProductActiveRequestResult> {
  try {
    const res = await fetch(`/api/products/${encodeURIComponent(mlItemId)}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active }),
    });
    if (!res.ok) {
      return { ok: false, message: await readApiError(res, "product_status_update_failed") };
    }
    const { product } = (await res.json()) as {
      product: { mlItemId: string; active: boolean };
    };
    return { ok: true, active: product.active };
  } catch {
    // `fetch` só rejeita sem resposta (rede caiu); erro HTTP volta acima.
    return { ok: false, message: "Falha de rede ao atualizar o status do produto." };
  }
}
