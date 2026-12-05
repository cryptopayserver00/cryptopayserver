-- Phase 5: beneficiary allowlist, emergency payout pause, deposit_salt uniqueness

ALTER TABLE `escrow_settings`
  ADD COLUMN `beneficiary_allowlist` LONGTEXT NULL,
  ADD COLUMN `require_beneficiary_allowlist` INT NOT NULL DEFAULT 2,
  ADD COLUMN `payouts_paused` INT NOT NULL DEFAULT 2;

UPDATE `escrow_settings`
SET `beneficiary_allowlist` = '[]'
WHERE `beneficiary_allowlist` IS NULL OR `beneficiary_allowlist` = '';

ALTER TABLE `escrow_settings`
  MODIFY `beneficiary_allowlist` LONGTEXT NOT NULL;

-- MySQL/MariaDB allows multiple NULLs in a UNIQUE index (fixed-mode invoices stay NULL).
ALTER TABLE `invoices` ADD UNIQUE INDEX `invoices_deposit_salt_key`(`deposit_salt`);
