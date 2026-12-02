-- AlterEnum
ALTER TYPE "MediaDriver" ADD VALUE 'DATABASE';

-- CreateTable
CREATE TABLE "PublicFile" (
    "key" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PublicFile_pkey" PRIMARY KEY ("key")
);
