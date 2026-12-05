ALTER TABLE `invoices`
  ADD COLUMN `deposit_salt` VARCHAR(66) NULL,
  ADD COLUMN `deposit_factory` VARCHAR(256) NULL,
  ADD COLUMN `deposit_deployed` INT NOT NULL DEFAULT 2;

ALTER TABLE `invoices` ADD INDEX `invoices_destination_address_status_idx`(`destination_address`, `status`);

ALTER TABLE `escrow_settings`
  ADD COLUMN `create2_factory_address` VARCHAR(256) NOT NULL DEFAULT '',
  ADD COLUMN `create2_implementation_address` VARCHAR(256) NOT NULL DEFAULT '',
  ADD COLUMN `create2_treasury_address` VARCHAR(256) NOT NULL DEFAULT '';

CREATE TABLE `deposit_sweep_jobs` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `store_id` INT NOT NULL,
  `invoice_id` INT NOT NULL,
  `order_id` BIGINT NOT NULL,
  `chain_id` INT NOT NULL,
  `network` INT NOT NULL,
  `deposit_address` VARCHAR(256) NOT NULL,
  `deposit_salt` VARCHAR(66) NOT NULL,
  `token_symbol` VARCHAR(32) NOT NULL,
  `job_status` VARCHAR(32) NOT NULL,
  `tx_hash` VARCHAR(128) NULL,
  `last_error` TEXT NULL,
  `status` INT NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `deposit_sweep_jobs_store_id_job_status_status_idx`(`store_id`, `job_status`, `status`),
  INDEX `deposit_sweep_jobs_order_id_status_idx`(`order_id`, `status`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
