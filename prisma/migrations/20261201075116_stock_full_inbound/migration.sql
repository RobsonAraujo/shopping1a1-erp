-- AlterEnum
ALTER TYPE "StockMovementSource" ADD VALUE 'ml_fulfillment';

-- AlterEnum
ALTER TYPE "StockMovementType" ADD VALUE 'full_inbound';

-- AlterTable
ALTER TABLE "stock_count_lines" ADD COLUMN     "in_transit_qty" INTEGER;

-- AlterTable
ALTER TABLE "stock_item_ml_positions" ADD COLUMN     "full_accounted_at" TIMESTAMP(3),
ADD COLUMN     "full_accounted_qty" INTEGER,
ADD COLUMN     "full_accounted_sales" INTEGER,
ADD COLUMN     "full_deficit_qty" INTEGER NOT NULL DEFAULT 0;
