-- A runner can have another group for one kind of session. Additive only.
ALTER TABLE "club_memberships" ADD COLUMN "kindGroups" JSONB;
