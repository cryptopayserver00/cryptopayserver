-- CreateTable
CREATE TABLE `platform_ai_settings` (
    `id` INTEGER NOT NULL DEFAULT 1,
    `enabled` INTEGER NOT NULL DEFAULT 2,
    `provider` VARCHAR(32) NOT NULL DEFAULT 'openai_compatible',
    `base_url` VARCHAR(512) NOT NULL DEFAULT 'https://api.openai.com/v1',
    `api_key` TEXT NOT NULL,
    `model` VARCHAR(128) NOT NULL DEFAULT 'gpt-4o-mini',
    `default_monthly_request_limit` INTEGER NOT NULL DEFAULT 200,
    `default_monthly_token_limit` INTEGER NOT NULL DEFAULT 200000,
    `platform_monthly_request_limit` INTEGER NOT NULL DEFAULT 0,
    `platform_monthly_token_limit` INTEGER NOT NULL DEFAULT 0,
    `default_plan_code` VARCHAR(32) NOT NULL DEFAULT 'none',
    `status` INTEGER NOT NULL DEFAULT 1,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `store_ai_settings` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NOT NULL,
    `store_id` INTEGER NOT NULL,
    `enabled` INTEGER NOT NULL DEFAULT 2,
    `key_mode` VARCHAR(16) NOT NULL DEFAULT 'platform',
    `provider` VARCHAR(32) NOT NULL DEFAULT 'openai_compatible',
    `base_url` VARCHAR(512) NOT NULL DEFAULT 'https://api.openai.com/v1',
    `api_key` TEXT NOT NULL,
    `model` VARCHAR(128) NOT NULL DEFAULT 'gpt-4o-mini',
    `platform_granted` INTEGER NOT NULL DEFAULT 2,
    `monthly_request_limit` INTEGER NOT NULL DEFAULT 0,
    `monthly_token_limit` INTEGER NOT NULL DEFAULT 0,
    `plan_code` VARCHAR(32) NOT NULL DEFAULT 'none',
    `status` INTEGER NOT NULL DEFAULT 1,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `store_ai_settings_store_id_key`(`store_id`),
    INDEX `store_ai_settings_user_id_status_idx`(`user_id`, `status`),
    INDEX `store_ai_settings_platform_granted_enabled_status_idx`(`platform_granted`, `enabled`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ai_usage_events` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `store_id` INTEGER NOT NULL,
    `actor_user_id` INTEGER NULL,
    `source` VARCHAR(16) NOT NULL,
    `period_key` VARCHAR(7) NOT NULL,
    `plan_code` VARCHAR(32) NOT NULL DEFAULT 'none',
    `provider` VARCHAR(32) NOT NULL,
    `model` VARCHAR(128) NOT NULL,
    `request_kind` VARCHAR(32) NOT NULL,
    `resource_type` VARCHAR(32) NULL,
    `resource_id` VARCHAR(64) NULL,
    `prompt_tokens` INTEGER NOT NULL DEFAULT 0,
    `completion_tokens` INTEGER NOT NULL DEFAULT 0,
    `total_tokens` INTEGER NOT NULL DEFAULT 0,
    `outcome` VARCHAR(16) NOT NULL,
    `error_code` VARCHAR(64) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ai_usage_events_store_id_period_key_source_idx`(`store_id`, `period_key`, `source`),
    INDEX `ai_usage_events_period_key_source_outcome_idx`(`period_key`, `source`, `outcome`),
    INDEX `ai_usage_events_created_at_idx`(`created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
