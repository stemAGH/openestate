-- NULL inherits the administrator/default policy. Explicit grants and denials
-- are per staff account, not changes to shared roles or customer-portal access.
ALTER TABLE "users" ADD COLUMN "reveal_contact_phones" BOOLEAN;
