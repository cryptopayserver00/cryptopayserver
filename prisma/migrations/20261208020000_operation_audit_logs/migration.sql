-- CreateTable
CREATE TABLE `operation_audit_logs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `store_id` INTEGER NOT NULL,
    `actor_user_id` INTEGER NULL,
    `actor_email` VARCHAR(255) NULL,
    `action` VARCHAR(128) NOT NULL,
    `category` VARCHAR(32) NOT NULL,
    `resource_type` VARCHAR(64) NULL,
    `resource_id` VARCHAR(128) NULL,
    `outcome` VARCHAR(16) NOT NULL DEFAULT 'success',
    `ip` VARCHAR(64) NULL,
    `user_agent` VARCHAR(512) NULL,
    `summary` VARCHAR(512) NULL,
    `metadata` LONGTEXT NULL,
    `status` INTEGER NOT NULL DEFAULT 1,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `operation_audit_logs_store_id_created_at_idx`(`store_id`, `created_at`),
    INDEX `operation_audit_logs_store_id_category_created_at_idx`(`store_id`, `category`, `created_at`),
    INDEX `operation_audit_logs_store_id_actor_user_id_created_at_idx`(`store_id`, `actor_user_id`, `created_at`),
    INDEX `operation_audit_logs_action_created_at_idx`(`action`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
