-- CreateTable
CREATE TABLE "kanban_board_notes" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "kind" "OperationCycleKind" NOT NULL,
    "text" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "kanban_board_notes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "kanban_board_notes_organization_id_kind_created_at_idx" ON "kanban_board_notes"("organization_id", "kind", "created_at");

-- AddForeignKey
ALTER TABLE "kanban_board_notes" ADD CONSTRAINT "kanban_board_notes_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
