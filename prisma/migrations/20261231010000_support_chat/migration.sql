-- CreateTable
CREATE TABLE `support_conversations` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `visitor_token_hash` VARCHAR(64) NULL,
    `user_id` INTEGER NULL,
    `visitor_name` VARCHAR(120) NOT NULL DEFAULT '',
    `visitor_email` VARCHAR(255) NOT NULL DEFAULT '',
    `page_url` VARCHAR(512) NOT NULL DEFAULT '',
    `user_agent` VARCHAR(512) NOT NULL DEFAULT '',
    `ip` VARCHAR(64) NOT NULL DEFAULT '',
    `conversation_status` INTEGER NOT NULL DEFAULT 1,
    `last_message_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `last_message_preview` VARCHAR(255) NOT NULL DEFAULT '',
    `awaiting_reply` INTEGER NOT NULL DEFAULT 2,
    `visitor_last_read_id` INTEGER NOT NULL DEFAULT 0,
    `admin_last_read_id` INTEGER NOT NULL DEFAULT 0,
    `last_notified_at` DATETIME(3) NULL,
    `status` INTEGER NOT NULL DEFAULT 1,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `support_conversations_visitor_token_hash_key`(`visitor_token_hash`),
    INDEX `support_conversations_user_id_status_idx`(`user_id`, `status`),
    INDEX `support_conversations_status_last_message_at_idx`(`status`, `last_message_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `support_messages` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `conversation_id` INTEGER NOT NULL,
    `sender` VARCHAR(16) NOT NULL,
    `admin_user_id` INTEGER NULL,
    `body` TEXT NOT NULL,
    `images` VARCHAR(512) NOT NULL DEFAULT '[]',
    `status` INTEGER NOT NULL DEFAULT 1,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `support_messages_conversation_id_id_idx`(`conversation_id`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `support_images` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `image_id` VARCHAR(32) NOT NULL,
    `conversation_id` INTEGER NULL,
    `uploader_hash` VARCHAR(64) NULL,
    `uploader_user_id` INTEGER NULL,
    `mime` VARCHAR(32) NOT NULL,
    `size` INTEGER NOT NULL,
    `status` INTEGER NOT NULL DEFAULT 1,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `support_images_image_id_key`(`image_id`),
    INDEX `support_images_conversation_id_idx`(`conversation_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
