-- Who invited this user (invite badge). Additive, nullable, no FK so a
-- deleted inviter never blocks anything.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "invitedById" TEXT;
CREATE INDEX IF NOT EXISTS "User_invitedById_idx" ON "User"("invitedById");
