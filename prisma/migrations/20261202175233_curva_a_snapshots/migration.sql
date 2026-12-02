-- CreateTable
CREATE TABLE "curva_a_snapshots" (
    "organization_id" TEXT NOT NULL,
    "ml_user_id" BIGINT NOT NULL,
    "payload" JSONB,
    "payload_version" INTEGER,
    "window_end" TEXT,
    "computed_at" TIMESTAMP(3),
    "refresh_started_at" TIMESTAMP(3),

    CONSTRAINT "curva_a_snapshots_pkey" PRIMARY KEY ("organization_id","ml_user_id")
);

-- AddForeignKey
ALTER TABLE "curva_a_snapshots" ADD CONSTRAINT "curva_a_snapshots_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
