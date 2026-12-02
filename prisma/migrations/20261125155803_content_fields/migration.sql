-- AlterTable
ALTER TABLE "BusinessSettings" ADD COLUMN     "messIntro" TEXT,
ADD COLUMN     "messRules" TEXT,
ADD COLUMN     "messTimings" TEXT,
ADD COLUMN     "pgAmenities" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "pgIntro" TEXT,
ADD COLUMN     "promiseLine" TEXT;
