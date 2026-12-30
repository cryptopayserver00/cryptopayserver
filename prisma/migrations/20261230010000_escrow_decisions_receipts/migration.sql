-- AlterTable
ALTER TABLE `escrow_settings` ADD COLUMN `require_api_reason` INTEGER NOT NULL DEFAULT 2,
    ADD COLUMN `share_receipts_on_checkout` INTEGER NOT NULL DEFAULT 2;

-- CreateTable
CREATE TABLE `escrow_receipt_keys` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `store_id` INTEGER NOT NULL,
    `active_store_id` INTEGER NULL,
    `key_id` VARCHAR(64) NOT NULL,
    `public_key` VARCHAR(130) NOT NULL,
    `private_key` VARCHAR(512) NOT NULL,
    `status` INTEGER NOT NULL DEFAULT 1,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `escrow_receipt_keys_active_store_id_key`(`active_store_id`),
    UNIQUE INDEX `escrow_receipt_keys_key_id_key`(`key_id`),
    INDEX `escrow_receipt_keys_store_id_status_idx`(`store_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `escrow_decisions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `store_id` INTEGER NOT NULL,
    `invoice_id` INTEGER NOT NULL,
    `order_id` BIGINT NOT NULL,
    `decision_type` VARCHAR(16) NOT NULL,
    `operation_id` VARCHAR(128) NOT NULL,
    `phase` VARCHAR(32) NOT NULL DEFAULT 'held',
    `actor_type` VARCHAR(16) NOT NULL,
    `actor_user_id` INTEGER NULL,
    `actor_api_key_id` INTEGER NULL,
    `actor_label` VARCHAR(255) NULL,
    `actor_role` VARCHAR(191) NULL,
    `reason` VARCHAR(500) NULL,
    `decided_at` DATETIME(3) NOT NULL,
    `receipt_id` VARCHAR(64) NOT NULL,
    `receipt_payload` LONGTEXT NOT NULL,
    `receipt_hash` VARCHAR(64) NOT NULL,
    `receipt_signature` VARCHAR(128) NOT NULL,
    `receipt_key_id` VARCHAR(64) NOT NULL,
    `receipt_public_key` VARCHAR(130) NOT NULL,
    `status` INTEGER NOT NULL DEFAULT 1,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `escrow_decisions_receipt_id_key`(`receipt_id`),
    INDEX `escrow_decisions_invoice_id_status_idx`(`invoice_id`, `status`),
    INDEX `escrow_decisions_store_id_order_id_idx`(`store_id`, `order_id`),
    UNIQUE INDEX `escrow_decisions_store_id_decision_type_operation_id_key`(`store_id`, `decision_type`, `operation_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

