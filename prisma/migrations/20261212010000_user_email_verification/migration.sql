-- Email verification for accounts.
-- Existing users keep email_verify_required=0 so login is unchanged; they can verify later from Account.
-- New registrations set email_verify_required=1 until the mailbox is confirmed.

ALTER TABLE `users`
  ADD COLUMN `email_verified_at` DATETIME(3) NULL,
  ADD COLUMN `email_verify_required` INTEGER NOT NULL DEFAULT 0;
