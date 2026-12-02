import "server-only";

import { curvaAConfig } from "@/config/curva-a";
import { prisma } from "@/lib/db/db";
import type { CurvaARefreshDeps } from "@/lib/insights/curva-a/curva-a-refresh";
import { forEachPaidOrdersBatch } from "@/lib/mercadolibre/api";
import { toDbSellerId } from "@/lib/mercadolibre/account/seller-id";
import { loadListingGroups } from "@/lib/products/listing-groups/listing-groups";

/** Banco e Mercado Livre de verdade para `refreshCurvaA`. */
export function createCurvaARefreshDeps(
  organizationId: string,
  seller: { mlUserId: number; accessToken: string },
): CurvaARefreshDeps {
  const key = { organizationId, mlUserId: toDbSellerId(seller.mlUserId) };

  return {
    async claim({ periodEnd, version, now }) {
      await prisma.curvaASnapshot.createMany({ data: [key], skipDuplicates: true });
      // Uma condição só, no próprio UPDATE: duas abas ao mesmo tempo, uma ganha.
      const claimed = await prisma.curvaASnapshot.updateMany({
        where: {
          ...key,
          AND: [
            {
              OR: [
                { windowEnd: null },
                { windowEnd: { not: periodEnd } },
                { payloadVersion: { not: version } },
              ],
            },
            {
              OR: [
                { refreshStartedAt: null },
                { refreshStartedAt: { lt: new Date(now.getTime() - curvaAConfig.refreshStaleMs) } },
              ],
            },
          ],
        },
        data: { refreshStartedAt: now },
      });
      if (claimed.count > 0) return "claimed";

      const row = await prisma.curvaASnapshot.findUnique({
        where: { organizationId_mlUserId: key },
        select: { windowEnd: true, payloadVersion: true },
      });
      return row?.windowEnd === periodEnd && row.payloadVersion === version ? "fresh" : "busy";
    },

    async save(payload, version) {
      await prisma.curvaASnapshot.update({
        where: { organizationId_mlUserId: key },
        data: {
          payload,
          payloadVersion: version,
          windowEnd: payload.periodEnd,
          computedAt: new Date(),
          refreshStartedAt: null,
        },
      });
    },

    async release() {
      await prisma.curvaASnapshot.update({
        where: { organizationId_mlUserId: key },
        data: { refreshStartedAt: null },
      });
    },

    readOrders: (window, onOrders, onProgress) =>
      forEachPaidOrdersBatch(
        seller.accessToken,
        seller.mlUserId,
        window.from,
        window.to,
        onOrders,
        { onProgress },
      ),

    async loadPrincipalOf() {
      return (await loadListingGroups(organizationId)).principalOf;
    },

    async loadImages(mlItemIds) {
      const rows = await prisma.listing.findMany({
        where: { organizationId, mlItemId: { in: mlItemIds }, imageUrlSnapshot: { not: null } },
        select: { mlItemId: true, imageUrlSnapshot: true },
      });
      return new Map(
        rows.flatMap((row) =>
          row.imageUrlSnapshot ? [[row.mlItemId, row.imageUrlSnapshot] as const] : [],
        ),
      );
    },
  };
}
