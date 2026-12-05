-- Escrow + split fields on invoices (compatible with fixed-address and future CREATE2 deposits).
ALTER TABLE `invoices`
  ADD COLUMN `deposit_mode` VARCHAR(32) NOT NULL DEFAULT 'fixed',
  ADD COLUMN `escrow_status` VARCHAR(32) NOT NULL DEFAULT 'none',
  ADD COLUMN `release_id` VARCHAR(128) NULL,
  ADD COLUMN `beneficiary_address` VARCHAR(256) NULL,
  ADD COLUMN `platform_fee_bps` INT NULL,
  ADD COLUMN `platform_crypto_amount` DOUBLE NULL,
  ADD COLUMN `beneficiary_crypto_amount` DOUBLE NULL,
  ADD COLUMN `held_at` DATETIME(3) NULL,
  ADD COLUMN `released_at` DATETIME(3) NULL,
  ADD COLUMN `refunded_at` DATETIME(3) NULL,
  ADD COLUMN `platform_payout_id` BIGINT NULL,
  ADD COLUMN `beneficiary_payout_id` BIGINT NULL,
  ADD COLUMN `refund_payout_id` BIGINT NULL;

ALTER TABLE `invoices` ADD INDEX `invoices_store_id_escrow_status_status_idx`(`store_id`, `escrow_status`, `status`);

-- Unique when release_id is set (MySQL allows multiple NULLs).
ALTER TABLE `invoices` ADD UNIQUE INDEX `invoices_store_id_release_id_key`(`store_id`, `release_id`);

CREATE TABLE `escrow_settings` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `user_id` INT NOT NULL,
  `store_id` INT NOT NULL,
  `enabled` INT NOT NULL DEFAULT 2,
  `deposit_mode` VARCHAR(32) NOT NULL DEFAULT 'fixed',
  `platform_fee_bps` INT NOT NULL DEFAULT 2000,
  `platform_address` VARCHAR(256) NOT NULL DEFAULT '',
  `allow_payout_before_release` INT NOT NULL DEFAULT 2,
  `status` INT NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `escrow_settings_store_id_key`(`store_id`),
  INDEX `escrow_settings_user_id_status_idx`(`user_id`, `status`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
