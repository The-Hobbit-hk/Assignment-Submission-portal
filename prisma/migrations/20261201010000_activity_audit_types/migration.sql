-- Expand ActivityType for audit trail (auth + ERP submits).
ALTER TYPE "ActivityType" ADD VALUE IF NOT EXISTS 'LOGIN_FAILED';
ALTER TYPE "ActivityType" ADD VALUE IF NOT EXISTS 'PASSWORD_CHANGED';
ALTER TYPE "ActivityType" ADD VALUE IF NOT EXISTS 'PASSWORD_RESET';
ALTER TYPE "ActivityType" ADD VALUE IF NOT EXISTS 'BLUEBOOK_SUBMITTED';
ALTER TYPE "ActivityType" ADD VALUE IF NOT EXISTS 'REPORT_SUBMITTED';
ALTER TYPE "ActivityType" ADD VALUE IF NOT EXISTS 'CITATION_SUBMITTED';

-- Admin Activity Log filters
CREATE INDEX IF NOT EXISTS "Activity_userId_createdAt_idx" ON "Activity"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "Activity_type_createdAt_idx" ON "Activity"("type", "createdAt");
