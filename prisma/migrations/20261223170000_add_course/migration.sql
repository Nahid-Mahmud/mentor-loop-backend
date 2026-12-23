-- CreateEnum
CREATE TYPE "CourseLevel" AS ENUM ('BEGINNER', 'INTERMEDIATE', 'ADVANCED');

-- CreateEnum
CREATE TYPE "MeetingPlatform" AS ENUM ('ZOOM', 'GOOGLE_MEET');

-- CreateEnum
CREATE TYPE "Weekday" AS ENUM ('MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY');

-- CreateTable
CREATE TABLE "course" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "outcomes" TEXT NOT NULL,
    "level" "CourseLevel" NOT NULL,
    "price" INTEGER NOT NULL,
    "totalSeats" INTEGER NOT NULL,
    "seatsLeft" INTEGER NOT NULL,
    "platform" "MeetingPlatform" NOT NULL,
    "startDate" DATE NOT NULL,
    "days" "Weekday"[],
    "startTime" TEXT NOT NULL,
    "sessionMinutes" INTEGER NOT NULL,
    "sessionCount" INTEGER NOT NULL,
    "meetingLink" TEXT,
    "categoryId" TEXT NOT NULL,
    "instructorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "course_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session_link" (
    "courseId" TEXT NOT NULL,
    "sessionNumber" INTEGER NOT NULL,
    "link" TEXT NOT NULL,

    CONSTRAINT "session_link_pkey" PRIMARY KEY ("courseId","sessionNumber")
);

-- CreateIndex
CREATE INDEX "course_categoryId_idx" ON "course"("categoryId");

-- CreateIndex
CREATE INDEX "course_instructorId_idx" ON "course"("instructorId");

-- AddForeignKey
ALTER TABLE "course" ADD CONSTRAINT "course_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "category"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course" ADD CONSTRAINT "course_instructorId_fkey" FOREIGN KEY ("instructorId") REFERENCES "user"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_link" ADD CONSTRAINT "session_link_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Written by hand: Prisma schemas cannot describe checks.
-- Even two requests at the same moment cannot oversell a course.
ALTER TABLE "course" ADD CONSTRAINT "course_seatsLeft_check" CHECK ("seatsLeft" BETWEEN 0 AND "totalSeats");
