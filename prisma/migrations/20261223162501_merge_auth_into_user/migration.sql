-- Moves the login columns from "auth" to "user" and keeps the existing data.

-- User: add the columns, copy the values, then make "email" required
ALTER TABLE "user" ADD COLUMN "email" TEXT,
ADD COLUMN "password" TEXT,
ADD COLUMN "emailVerifiedAt" TIMESTAMP(3),
ADD COLUMN "tokenVersion" INTEGER NOT NULL DEFAULT 0;

UPDATE "user" SET
  "email" = "auth"."email",
  "password" = "auth"."password",
  "emailVerifiedAt" = "auth"."emailVerifiedAt",
  "tokenVersion" = "auth"."tokenVersion"
FROM "auth" WHERE "auth"."id" = "user"."authId";

ALTER TABLE "user" ALTER COLUMN "email" SET NOT NULL;
CREATE UNIQUE INDEX "user_email_key" ON "user"("email");

-- Account: point to the user instead of the auth record
ALTER TABLE "account" DROP CONSTRAINT "account_authId_fkey";
ALTER TABLE "account" RENAME COLUMN "authId" TO "userId";
ALTER INDEX "account_authId_idx" RENAME TO "account_userId_idx";
UPDATE "account" SET "userId" = "user"."id" FROM "user" WHERE "user"."authId" = "account"."userId";
ALTER TABLE "account" ADD CONSTRAINT "account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AuthToken: the same
ALTER TABLE "auth_token" DROP CONSTRAINT "auth_token_authId_fkey";
ALTER TABLE "auth_token" RENAME COLUMN "authId" TO "userId";
ALTER INDEX "auth_token_authId_type_idx" RENAME TO "auth_token_userId_type_idx";
UPDATE "auth_token" SET "userId" = "user"."id" FROM "user" WHERE "user"."authId" = "auth_token"."userId";
ALTER TABLE "auth_token" ADD CONSTRAINT "auth_token_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Remove the old table
ALTER TABLE "user" DROP CONSTRAINT "user_authId_fkey";
DROP INDEX "user_authId_key";
ALTER TABLE "user" DROP COLUMN "authId";
DROP TABLE "auth";
