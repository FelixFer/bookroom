-- CreateEnum
CREATE TYPE "EntryKind" AS ENUM ('NOTE', 'QUOTE');

-- AlterTable
ALTER TABLE "Book" ADD COLUMN     "isbn13" TEXT,
ADD COLUMN     "openLibraryKey" TEXT,
ADD COLUMN     "pageCount" INTEGER,
ADD COLUMN     "publishedYear" INTEGER,
ADD COLUMN     "subjects" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "UserBook" ADD COLUMN     "currentPage" INTEGER,
ADD COLUMN     "finishedAt" TIMESTAMP(3),
ADD COLUMN     "rereadCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "startedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "ReadingEntry" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "userBookId" TEXT NOT NULL,
    "kind" "EntryKind" NOT NULL DEFAULT 'NOTE',
    "content" TEXT NOT NULL,
    "page" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReadingEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReadingSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "userBookId" TEXT,
    "durationSeconds" INTEGER NOT NULL,
    "pagesRead" INTEGER,
    "sessionDate" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReadingSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReadingGoal" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "targetBooks" INTEGER NOT NULL,
    "targetPages" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReadingGoal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ReadingEntry_userId_createdAt_idx" ON "ReadingEntry"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "ReadingEntry_userBookId_createdAt_idx" ON "ReadingEntry"("userBookId", "createdAt");

-- CreateIndex
CREATE INDEX "ReadingSession_userId_sessionDate_idx" ON "ReadingSession"("userId", "sessionDate");

-- CreateIndex
CREATE INDEX "ReadingSession_userBookId_idx" ON "ReadingSession"("userBookId");

-- CreateIndex
CREATE UNIQUE INDEX "ReadingGoal_userId_year_key" ON "ReadingGoal"("userId", "year");

-- CreateIndex
CREATE UNIQUE INDEX "Book_openLibraryKey_key" ON "Book"("openLibraryKey");

-- CreateIndex
CREATE UNIQUE INDEX "Book_isbn13_key" ON "Book"("isbn13");

-- CreateIndex
CREATE INDEX "Book_title_idx" ON "Book"("title");

-- CreateIndex
CREATE INDEX "UserBook_userId_status_updatedAt_idx" ON "UserBook"("userId", "status", "updatedAt");

-- CreateIndex
CREATE INDEX "UserBook_userId_finishedAt_idx" ON "UserBook"("userId", "finishedAt");

-- CreateIndex
CREATE INDEX "UserBook_userId_favorite_idx" ON "UserBook"("userId", "favorite");

-- CreateIndex
CREATE INDEX "UserBook_userId_bookmarkSlot_idx" ON "UserBook"("userId", "bookmarkSlot");

-- AddForeignKey
ALTER TABLE "ReadingEntry" ADD CONSTRAINT "ReadingEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReadingEntry" ADD CONSTRAINT "ReadingEntry_userBookId_fkey" FOREIGN KEY ("userBookId") REFERENCES "UserBook"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReadingSession" ADD CONSTRAINT "ReadingSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReadingSession" ADD CONSTRAINT "ReadingSession_userBookId_fkey" FOREIGN KEY ("userBookId") REFERENCES "UserBook"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReadingGoal" ADD CONSTRAINT "ReadingGoal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill reading dates for existing books
UPDATE "UserBook" SET "finishedAt" = "updatedAt" WHERE "status" = 'COMPLETED' AND "finishedAt" IS NULL;
UPDATE "UserBook" SET "startedAt" = "createdAt" WHERE "status" IN ('READING', 'COMPLETED', 'RE_READING') AND "startedAt" IS NULL;
