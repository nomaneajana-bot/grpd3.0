-- MVP: additive only. Nothing existing is dropped or rewritten.

ALTER TABLE "app_users" ADD COLUMN "city" TEXT, ADD COLUMN "paceGroup" TEXT;
ALTER TABLE "sessions" ADD COLUMN "city" TEXT, ADD COLUMN "cancelledAt" TIMESTAMP(3);
ALTER TABLE "session_attendance" ADD COLUMN "bibNumber" INTEGER;

-- Give runners who already joined a bib, in the order they joined.
UPDATE "session_attendance" a SET "bibNumber" = n.rn
FROM (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY "sessionId" ORDER BY "createdAt", id) AS rn
  FROM "session_attendance" WHERE status = 'joined'
) n
WHERE a.id = n.id;

CREATE UNIQUE INDEX "session_attendance_sessionId_bibNumber_key" ON "session_attendance"("sessionId", "bibNumber");

CREATE TABLE "auth_sessions" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "auth_sessions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "auth_sessions_tokenHash_key" ON "auth_sessions"("tokenHash");
CREATE INDEX "auth_sessions_userId_idx" ON "auth_sessions"("userId");
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "app_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "password_resets" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "password_resets_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "password_resets_tokenHash_key" ON "password_resets"("tokenHash");
CREATE INDEX "password_resets_userId_idx" ON "password_resets"("userId");
ALTER TABLE "password_resets" ADD CONSTRAINT "password_resets_userId_fkey" FOREIGN KEY ("userId") REFERENCES "app_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "rate_limits" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "resetAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "rate_limits_pkey" PRIMARY KEY ("key")
);
