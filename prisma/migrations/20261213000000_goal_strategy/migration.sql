-- AlterTable
ALTER TABLE "goals" ADD COLUMN "freeTimes" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "daysPerWeek" INTEGER,
ADD COLUMN "strategy" JSONB;
