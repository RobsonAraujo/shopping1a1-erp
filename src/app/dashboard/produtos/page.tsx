import type { Metadata } from "next";
import { ProductsClient } from "@/components/products/ProductsClient";
import { parseSituationParam } from "@/lib/products/product-list-url";

export const metadata: Metadata = {
  title: "Meus produtos",
};

export default async function ProdutosPage({
  searchParams,
}: {
  // `searchParams` é Promise no Next 16 — precisa de `await`.
  searchParams: Promise<{ situacao?: string | string[] }>;
}) {
  const { situacao } = await searchParams;
  return <ProductsClient initialSituation={parseSituationParam(situacao)} />;
}
