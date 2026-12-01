-- AlterTable
ALTER TABLE "stock_count_lines" ADD COLUMN     "counted_at" TIMESTAMP(3),
ADD COLUMN     "expected_at_count_qty" INTEGER;
