-- CreateTable
CREATE TABLE `platform_ai_subscriptions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `store_id` INTEGER NOT NULL,
    `buyer_user_id` INTEGER NOT NULL,
    `plan_code` VARCHAR(32) NOT NULL,
    `source` VARCHAR(16) NOT NULL DEFAULT 'paid',
    `monthly_request_limit` INTEGER NOT NULL DEFAULT 0,
    `monthly_token_limit` INTEGER NOT NULL DEFAULT 0,
    `starts_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expires_at` DATETIME(3) NULL,
    `last_order_id` VARCHAR(32) NULL,
    `status` INTEGER NOT NULL DEFAULT 1,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `platform_ai_subscriptions_store_id_key`(`store_id`),
    INDEX `platform_ai_subscriptions_buyer_user_id_status_idx`(`buyer_user_id`, `status`),
    INDEX `platform_ai_subscriptions_plan_code_status_idx`(`plan_code`, `status`),
    INDEX `platform_ai_subscriptions_expires_at_status_idx`(`expires_at`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `platform_ai_purchases` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `billing_store_id` INTEGER NOT NULL,
    `buyer_store_id` INTEGER NOT NULL,
    `buyer_user_id` INTEGER NOT NULL,
    `plan_code` VARCHAR(32) NOT NULL,
    `amount` DOUBLE NOT NULL,
    `currency` VARCHAR(16) NOT NULL,
    `order_id` VARCHAR(32) NOT NULL,
    `invoice_id` INTEGER NOT NULL,
    `purchase_status` VARCHAR(16) NOT NULL DEFAULT 'pending',
    `status` INTEGER NOT NULL DEFAULT 1,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `platform_ai_purchases_order_id_key`(`order_id`),
    INDEX `platform_ai_purchases_buyer_store_id_purchase_status_idx`(`buyer_store_id`, `purchase_status`),
    INDEX `platform_ai_purchases_billing_store_id_purchase_status_idx`(`billing_store_id`, `purchase_status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
