-- Multisig CREATE2 sweep proposals + post-release refund phase

-- phase column (idempotent if partially applied)
SET @phase_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'invoice_escrow_refunds'
    AND COLUMN_NAME = 'phase'
);
SET @sql := IF(
  @phase_exists = 0,
  'ALTER TABLE `invoice_escrow_refunds` ADD COLUMN `phase` VARCHAR(32) NOT NULL DEFAULT ''held'' AFTER `payout_id`',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @idx_exists := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'invoice_escrow_refunds'
    AND INDEX_NAME = 'invoice_escrow_refunds_store_id_phase_status_idx'
);
SET @sql := IF(
  @idx_exists = 0,
  'ALTER TABLE `invoice_escrow_refunds` ADD INDEX `invoice_escrow_refunds_store_id_phase_status_idx`(`store_id`, `phase`, `status`)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

CREATE TABLE IF NOT EXISTS `deposit_sweep_proposals` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `store_id` INT NOT NULL,
  `user_id` INT NOT NULL,
  `sweep_job_id` INT NOT NULL,
  `order_id` BIGINT NOT NULL,
  `chain_id` INT NOT NULL,
  `network` INT NOT NULL,
  `step` VARCHAR(16) NOT NULL,
  `from_address` VARCHAR(256) NOT NULL,
  `contract_address` VARCHAR(256) NOT NULL,
  `function_selector` VARCHAR(128) NOT NULL,
  `permission_id` INT NOT NULL,
  `threshold` INT NOT NULL,
  `unsigned_tx` LONGTEXT NOT NULL,
  `signatures` LONGTEXT NOT NULL,
  `proposal_status` VARCHAR(32) NOT NULL,
  `tx` VARCHAR(128) NULL,
  `last_error` LONGTEXT NULL,
  `status` INT NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `deposit_sweep_proposals_store_id_proposal_status_status_idx`(`store_id`, `proposal_status`, `status`),
  INDEX `deposit_sweep_proposals_sweep_job_id_step_status_idx`(`sweep_job_id`, `step`, `status`),
  INDEX `deposit_sweep_proposals_order_id_status_idx`(`order_id`, `status`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
