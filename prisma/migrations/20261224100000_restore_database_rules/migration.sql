-- Written by hand. A database made with "prisma db push" does not have these rules, because
-- Prisma schemas cannot describe them. Other databases already have them from earlier
-- migrations, so this must also work when they exist.
CREATE UNIQUE INDEX IF NOT EXISTS "enrollment_active_key" ON "enrollment"("studentId", "courseId") WHERE "status" <> 'CANCELLED';

ALTER TABLE "course" DROP CONSTRAINT IF EXISTS "course_seatsLeft_check";
ALTER TABLE "course" ADD CONSTRAINT "course_seatsLeft_check" CHECK ("seatsLeft" BETWEEN 0 AND "totalSeats");

ALTER TABLE "review" DROP CONSTRAINT IF EXISTS "review_rating_check";
ALTER TABLE "review" ADD CONSTRAINT "review_rating_check" CHECK ("rating" BETWEEN 1 AND 5);
