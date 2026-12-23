-- AlterTable
ALTER TABLE "listings" ADD COLUMN     "catalog_boosts" JSONB,
ADD COLUMN     "catalog_winner_item_id" TEXT,
ADD COLUMN     "catalog_winner_price" DECIMAL(18,2);
