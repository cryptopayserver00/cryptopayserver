-- Phase 4: refund idempotency, partial refunds, cumulative refunded amount

ALTER TABLE `invoices`
  ADD COLUMN `refunded_crypto_amount` DOUBLE NULL;

CREATE TABLE `invoice_escrow_refunds` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `store_id` INT NOT NULL,
  `invoice_id` INT NOT NULL,
  `order_id` BIGINT NOT NULL,
  `refund_id` VARCHAR(128) NOT NULL,
  `crypto_amount` VARCHAR(64) NOT NULL,
  `amount` DOUBLE NULL,
  `refund_address` VARCHAR(256) NULL,
  `payout_id` BIGINT NULL,
  `status` INT NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,
  UNIQUE INDEX `invoice_escrow_refunds_store_id_refund_id_key`(`store_id`, `refund_id`),
  INDEX `invoice_escrow_refunds_invoice_id_status_idx`(`invoice_id`, `status`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
