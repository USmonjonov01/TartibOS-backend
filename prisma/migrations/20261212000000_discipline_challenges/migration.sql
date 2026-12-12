-- AlterTable
ALTER TABLE "users" ADD COLUMN "disciplineSettledDate" TEXT,
ADD COLUMN "prayerEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "prayerRegion" TEXT;

-- AlterTable
ALTER TABLE "goals" ADD COLUMN "dailyHours" DOUBLE PRECISION,
ADD COLUMN "deadline" TEXT;

-- AlterTable
ALTER TABLE "roadmap_steps" ADD COLUMN "estimateDays" INTEGER,
ADD COLUMN "successCriteria" TEXT,
ADD COLUMN "tasks" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "xp_events" (
    "id" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "sourceKey" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" TEXT NOT NULL,
    CONSTRAINT "xp_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "challenges" (
    "id" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "slot" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "difficulty" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'offered',
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" TEXT NOT NULL,
    CONSTRAINT "challenges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pomodoro_sessions" (
    "id" TEXT NOT NULL,
    "plannedMin" INTEGER NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'running',
    "label" TEXT,
    "userId" TEXT NOT NULL,
    CONSTRAINT "pomodoro_sessions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "xp_events_userId_sourceKey_key" ON "xp_events"("userId", "sourceKey");
CREATE INDEX "xp_events_userId_date_idx" ON "xp_events"("userId", "date");
CREATE UNIQUE INDEX "challenges_userId_date_slot_key" ON "challenges"("userId", "date", "slot");
CREATE INDEX "pomodoro_sessions_userId_startedAt_idx" ON "pomodoro_sessions"("userId", "startedAt");

ALTER TABLE "xp_events" ADD CONSTRAINT "xp_events_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pomodoro_sessions" ADD CONSTRAINT "pomodoro_sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
