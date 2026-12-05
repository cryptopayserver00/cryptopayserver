ALTER TABLE `payout_settings`
  ADD COLUMN `payout_mode` VARCHAR(32) NOT NULL DEFAULT 'eoa',
  ADD COLUMN `multisig_permission_id` INT NOT NULL DEFAULT 2,
  ADD COLUMN `multisig_threshold` INT NOT NULL DEFAULT 2,
  ADD COLUMN `multisig_signers` LONGTEXT NULL;

UPDATE `payout_settings`
SET `multisig_signers` = '[]'
WHERE `multisig_signers` IS NULL OR `multisig_signers` = '';

ALTER TABLE `payout_settings`
  MODIFY `multisig_signers` LONGTEXT NOT NULL;

CREATE TABLE `payout_tx_proposals` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `store_id` INT NOT NULL,
  `user_id` INT NOT NULL,
  `payout_id` BIGINT NOT NULL,
  `chain_id` INT NOT NULL,
  `network` INT NOT NULL,
  `from_address` VARCHAR(256) NOT NULL,
  `to_address` VARCHAR(256) NOT NULL,
  `crypto` VARCHAR(32) NOT NULL,
  `crypto_amount` VARCHAR(64) NOT NULL,
  `permission_id` INT NOT NULL,
  `threshold` INT NOT NULL,
  `unsigned_tx` LONGTEXT NOT NULL,
  `signatures` LONGTEXT NOT NULL,
  `proposal_status` VARCHAR(32) NOT NULL,
  `tx` VARCHAR(128) NULL,
  `last_error` TEXT NULL,
  `status` INT NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `payout_tx_proposals_store_id_proposal_status_status_idx`(`store_id`, `proposal_status`, `status`),
  INDEX `payout_tx_proposals_payout_id_status_idx`(`payout_id`, `status`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
