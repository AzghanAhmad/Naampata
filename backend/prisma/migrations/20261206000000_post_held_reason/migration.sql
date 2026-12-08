-- Why an automatic check held a post for review (null = waiting for approval, or never held).
ALTER TABLE "Listing" ADD COLUMN "heldReason" TEXT;
