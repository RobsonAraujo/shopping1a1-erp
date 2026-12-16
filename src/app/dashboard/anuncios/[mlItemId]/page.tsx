import type { Metadata } from "next";
import { cache, Suspense, type ReactNode } from "react";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { ItemCatalogCard, ItemCatalogPausedCard } from "@/components/items/ItemCatalogCard";
import { ItemFacts, ItemVariationsCard } from "@/components/items/ItemFacts";
import { ItemHeader } from "@/components/items/ItemHeader";
import { ItemMarginCard } from "@/components/items/ItemMarginCard";
import { ItemOptions } from "@/components/items/ItemOptions";
import { ItemPrice } from "@/components/items/ItemPrice";
import { ItemSalesPanel } from "@/components/items/ItemSalesPanel";
import { ItemCardSkeleton, ItemSalesSkeleton } from "@/components/items/ItemSkeletons";
import { ItemStockCard } from "@/components/items/ItemStockCard";
import { Breadcrumbs } from "@/components/shared/navigation/Breadcrumbs";
import { Skeleton } from "@/components/ui/skeleton";
import { UserFeedback } from "@/components/ui/user-feedback";
import { catalogCompetitionConfig } from "@/config/catalog-competition";
import { mlItemIdSchema } from "@/lib/api/api-validation";
import { logServerError, publicPageLoadMessage } from "@/lib/infra/server-public-error";
import {
  loadItemCatalog,
  loadItemMargin,
  loadItemProduct,
  loadItemSales,
  loadItemStock,
} from "@/lib/items/item-detail-data";
import { fetchCategoryById, fetchItemById } from "@/lib/mercadolibre/api";
import { readSession } from "@/lib/mercadolibre/account/session";
import type { ItemBody } from "@/lib/mercadolibre/types";
import { getOrganizationContext } from "@/lib/organizations/context";

type PageProps = {
  params: Promise<{ mlItemId: string }>;
};

const FALLBACK_TITLE = "Detalhe do anúncio";

/** O título da aba e a página leem o mesmo anúncio: uma chamada só por visita. */
const getItem = cache(fetchItemById);

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { mlItemId } = await params;
  const { accessToken } = readSession(await cookies());
  if (!accessToken || !mlItemIdSchema.safeParse(mlItemId).success) return { title: FALLBACK_TITLE };
  try {
    return { title: (await getItem(accessToken, mlItemId))?.title ?? FALLBACK_TITLE };
  } catch {
    // A página mostra o erro; aqui só falta o título da aba.
    return { title: FALLBACK_TITLE };
  }
}

type LoadResult<T> = { ok: true; data: T } | { ok: false };

/** Uma falha fica no bloco dela: o resto da página continua de pé. */
async function settle<T>(section: string, work: Promise<T>): Promise<LoadResult<T>> {
  try {
    return { ok: true, data: await work };
  } catch (error) {
    logServerError(`dashboard/anuncios ${section}`, error);
    return { ok: false };
  }
}

async function Loaded<T>({
  result,
  failure,
  children,
}: {
  result: Promise<LoadResult<T>>;
  failure: ReactNode;
  children: (data: T) => ReactNode;
}) {
  const loaded = await result;
  return loaded.ok ? children(loaded.data) : failure;
}

function SectionFailure({ what }: { what: string }) {
  return (
    <UserFeedback tone="warning" title={`Não deu para carregar ${what}`}>
      O Mercado Livre pode estar instável. Recarregue a página em instantes.
    </UserFeedback>
  );
}

export default async function ItemDetailPage({ params }: PageProps) {
  const { mlItemId } = await params;
  // O código vem da URL: só um id de anúncio vai para a API do ML.
  if (!mlItemIdSchema.safeParse(mlItemId).success) notFound();
  const { accessToken, userId } = readSession(await cookies());
  if (!accessToken || userId === undefined) return null;

  const orgContext = await getOrganizationContext();
  if (orgContext.status !== "active") return null;

  let item: ItemBody | null;
  try {
    item = await getItem(accessToken, mlItemId);
  } catch (error) {
    return (
      <UserFeedback title="Não foi possível abrir o anúncio">
        {publicPageLoadMessage(
          "dashboard/anuncios",
          error,
          "O Mercado Livre não respondeu agora. Tente de novo em instantes.",
        )}
      </UserFeedback>
    );
  }
  // Anúncio público de outro vendedor também é lido pela API: aqui só os da conta.
  if (!item || (item.seller_id !== undefined && item.seller_id !== userId)) notFound();

  return (
    <ItemDetail
      item={item}
      organizationId={orgContext.organization.id}
      seller={{ accessToken, userId }}
    />
  );
}

function ItemDetail({
  item,
  organizationId,
  seller,
}: {
  item: ItemBody;
  organizationId: string;
  seller: { accessToken: string; userId: number };
}) {
  // Tudo começa junto; cada bloco aparece quando o seu termina.
  const productWork = loadItemProduct(organizationId, seller, item);
  const salesWork = productWork.then((product) => loadItemSales(organizationId, seller, product));
  const product = settle("product", productWork);
  const sales = settle(
    "sales",
    Promise.all([salesWork, productWork]).then(([data, { memberIds }]) => ({
      ...data,
      optionCount: memberIds.length,
    })),
  );
  const stock = settle(
    "stock",
    productWork.then(async (loaded) => ({
      data: await loadItemStock(organizationId, loaded, salesWork),
      optionCount: loaded.memberIds.length,
    })),
  );
  const margin = settle("margin", loadItemMargin(organizationId, seller, item));
  const variations = item.variations ?? [];
  const listedPrice = <ItemPrice salePrice={item.price} regularPrice={null} pmaPrice={null} />;

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ label: "Início", href: "/dashboard" }, { label: "Anúncio" }]} />

      <ItemHeader
        item={item}
        price={
          <Suspense fallback={<Skeleton className="h-12 w-52" />}>
            <Loaded result={margin} failure={listedPrice}>
              {(data) => (data ? <ItemPrice {...data} /> : listedPrice)}
            </Loaded>
          </Suspense>
        }
        options={
          <Suspense fallback={null}>
            <Loaded result={product} failure={null}>
              {({ options }) =>
                options ? <ItemOptions options={options} currentId={item.id} /> : null
              }
            </Loaded>
          </Suspense>
        }
      />

      <Suspense fallback={<ItemSalesSkeleton />}>
        <Loaded result={sales} failure={<SectionFailure what="as vendas" />}>
          {(data) => (
            <ItemSalesPanel
              sales={data.sales}
              optionCount={data.optionCount}
              soldTotal={item.sold_quantity ?? 0}
            />
          )}
        </Loaded>
      </Suspense>

      <div className="grid gap-6 lg:grid-cols-2">
        <Suspense fallback={<ItemCardSkeleton />}>
          <Loaded result={margin} failure={<SectionFailure what="a margem" />}>
            {(data) => <ItemMarginCard margin={data} />}
          </Loaded>
        </Suspense>
        <Suspense fallback={<ItemCardSkeleton />}>
          <Loaded result={stock} failure={<SectionFailure what="o estoque" />}>
            {({ data, optionCount }) => <ItemStockCard stock={data} optionCount={optionCount} />}
          </Loaded>
        </Suspense>
      </div>

      {item.catalog_listing && catalogCompetitionConfig.paused ? <ItemCatalogPausedCard /> : null}
      {item.catalog_listing && !catalogCompetitionConfig.paused ? (
        <Suspense fallback={<Skeleton className="h-56 rounded-3xl" />}>
          <Loaded
            result={settle("catalog", loadItemCatalog(organizationId, item.id))}
            failure={<SectionFailure what="a disputa no catálogo" />}
          >
            {(data) => (data ? <ItemCatalogCard itemId={item.id} catalog={data} /> : null)}
          </Loaded>
        </Suspense>
      ) : null}

      {variations.length > 0 ? <ItemVariationsCard variations={variations} /> : null}

      <ItemFacts
        item={item}
        category={
          <Suspense fallback={<Skeleton className="h-5 w-32" />}>
            <Loaded
              result={settle(
                "category",
                item.category_id
                  ? fetchCategoryById(seller.accessToken, item.category_id)
                  : Promise.resolve(null),
              )}
              failure={item.category_id}
            >
              {(data) => data?.name ?? item.category_id}
            </Loaded>
          </Suspense>
        }
      />
    </div>
  );
}
