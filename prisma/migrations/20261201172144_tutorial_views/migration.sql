-- CreateEnum
CREATE TYPE "TutorialOutcome" AS ENUM ('completed', 'skipped');

-- CreateTable
CREATE TABLE "tutorial_views" (
    "organization_id" TEXT NOT NULL,
    "ml_user_id" BIGINT NOT NULL,
    "tutorial_key" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "outcome" "TutorialOutcome" NOT NULL,
    "seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tutorial_views_pkey" PRIMARY KEY ("organization_id","ml_user_id","tutorial_key","version")
);

-- AddForeignKey
ALTER TABLE "tutorial_views" ADD CONSTRAINT "tutorial_views_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
