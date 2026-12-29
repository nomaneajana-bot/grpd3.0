-- Coach tools: additive only. Nothing existing is dropped or rewritten.

ALTER TABLE "clubs" ADD COLUMN "groups" JSONB;
ALTER TABLE "sessions" ADD COLUMN "program" JSONB, ADD COLUMN "rollAt" TIMESTAMP(3);
ALTER TABLE "session_attendance" ADD COLUMN "present" BOOLEAN;
