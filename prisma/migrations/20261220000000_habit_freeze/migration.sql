-- CreateTable
CREATE TABLE "habit_freezes" (
    "id" TEXT NOT NULL,
    "habitKey" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "reason" TEXT,
    "startDate" TEXT NOT NULL,
    "endDate" TEXT,
    "notifyDaysBefore" INTEGER NOT NULL DEFAULT 3,
    "notifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "habit_freezes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "habit_freezes_userId_idx" ON "habit_freezes"("userId");

-- CreateIndex
CREATE INDEX "habit_freezes_userId_habitKey_idx" ON "habit_freezes"("userId", "habitKey");

-- AddForeignKey
ALTER TABLE "habit_freezes" ADD CONSTRAINT "habit_freezes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
