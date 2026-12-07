-- Shopify V2 fields + order link mapping; expand Pay Button / POS / Crowdfund

ALTER TABLE `shopify_settings`
  ADD COLUMN `api_secret` LONGTEXT NOT NULL DEFAULT ('') AFTER `api_key`,
  ADD COLUMN `webhook_secret` LONGTEXT NOT NULL DEFAULT ('') AFTER `admin_api_access_token`,
  ADD COLUMN `enabled` INT NOT NULL DEFAULT 1 AFTER `webhook_secret`,
  ADD COLUMN `default_chain_id` INT NULL AFTER `enabled`,
  ADD COLUMN `default_network` INT NOT NULL DEFAULT 1 AFTER `default_chain_id`,
  ADD COLUMN `default_crypto` VARCHAR(32) NULL AFTER `default_network`,
  ADD COLUMN `api_version` VARCHAR(16) NOT NULL DEFAULT ('2024-10') AFTER `default_crypto`;

-- Legacy installs often stored the Client Secret in api_key; copy into api_secret when empty.
UPDATE `shopify_settings`
SET `api_secret` = `api_key`
WHERE TRIM(COALESCE(`api_secret`, '')) = ''
  AND TRIM(COALESCE(`api_key`, '')) <> '';

CREATE TABLE IF NOT EXISTS `shopify_order_links` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `user_id` INT NOT NULL,
  `store_id` INT NOT NULL,
  `shopify_setting_id` INT NOT NULL,
  `shop_name` VARCHAR(191) NOT NULL,
  `shopify_order_id` VARCHAR(64) NOT NULL,
  `shopify_order_name` VARCHAR(64) NULL,
  `invoice_order_id` BIGINT NOT NULL,
  `amount` DOUBLE NOT NULL,
  `currency` VARCHAR(191) NOT NULL,
  `checkout_url` LONGTEXT NOT NULL,
  `link_status` INT NOT NULL DEFAULT 1,
  `status` INT NOT NULL DEFAULT 1,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `shopify_order_links_store_id_shopify_order_id_key` (`store_id`, `shopify_order_id`),
  INDEX `shopify_order_links_invoice_order_id_idx` (`invoice_order_id`),
  INDEX `shopify_order_links_shopify_setting_id_status_idx` (`shopify_setting_id`, `status`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Stub plugin tables were empty shells; rebuild with real columns.
DELETE FROM `pay_buttons`;
ALTER TABLE `pay_buttons`
  ADD COLUMN `user_id` INT NOT NULL AFTER `id`,
  ADD COLUMN `store_id` INT NOT NULL AFTER `user_id`,
  ADD COLUMN `network` INT NOT NULL DEFAULT 1 AFTER `store_id`,
  ADD COLUMN `public_id` BIGINT NOT NULL AFTER `network`,
  ADD COLUMN `name` VARCHAR(191) NOT NULL AFTER `public_id`,
  ADD COLUMN `description` VARCHAR(500) NOT NULL DEFAULT ('') AFTER `name`,
  ADD COLUMN `amount` DOUBLE NOT NULL AFTER `description`,
  ADD COLUMN `currency` VARCHAR(191) NOT NULL AFTER `amount`,
  ADD COLUMN `default_chain_id` INT NULL AFTER `currency`,
  ADD COLUMN `default_crypto` VARCHAR(32) NULL AFTER `default_chain_id`,
  ADD COLUMN `button_text` VARCHAR(64) NOT NULL DEFAULT ('Pay with crypto') AFTER `default_crypto`,
  ADD UNIQUE INDEX `pay_buttons_public_id_key` (`public_id`),
  ADD INDEX `pay_buttons_store_id_status_idx` (`store_id`, `status`),
  ADD INDEX `pay_buttons_user_id_store_id_status_idx` (`user_id`, `store_id`, `status`);

DELETE FROM `point_of_sales`;
ALTER TABLE `point_of_sales`
  ADD COLUMN `user_id` INT NOT NULL AFTER `id`,
  ADD COLUMN `store_id` INT NOT NULL AFTER `user_id`,
  ADD COLUMN `network` INT NOT NULL DEFAULT 1 AFTER `store_id`,
  ADD COLUMN `public_id` BIGINT NOT NULL AFTER `network`,
  ADD COLUMN `name` VARCHAR(191) NOT NULL AFTER `public_id`,
  ADD COLUMN `currency` VARCHAR(191) NOT NULL AFTER `name`,
  ADD COLUMN `default_amount` DOUBLE NULL AFTER `currency`,
  ADD COLUMN `default_chain_id` INT NULL AFTER `default_amount`,
  ADD COLUMN `default_crypto` VARCHAR(32) NULL AFTER `default_chain_id`,
  ADD UNIQUE INDEX `point_of_sales_public_id_key` (`public_id`),
  ADD INDEX `point_of_sales_store_id_status_idx` (`store_id`, `status`),
  ADD INDEX `point_of_sales_user_id_store_id_status_idx` (`user_id`, `store_id`, `status`);

DELETE FROM `crowdfunds`;
ALTER TABLE `crowdfunds`
  ADD COLUMN `user_id` INT NOT NULL AFTER `id`,
  ADD COLUMN `store_id` INT NOT NULL AFTER `user_id`,
  ADD COLUMN `network` INT NOT NULL DEFAULT 1 AFTER `store_id`,
  ADD COLUMN `public_id` BIGINT NOT NULL AFTER `network`,
  ADD COLUMN `title` VARCHAR(191) NOT NULL AFTER `public_id`,
  ADD COLUMN `description` LONGTEXT NOT NULL DEFAULT ('') AFTER `title`,
  ADD COLUMN `goal_amount` DOUBLE NOT NULL AFTER `description`,
  ADD COLUMN `raised_amount` DOUBLE NOT NULL DEFAULT 0 AFTER `goal_amount`,
  ADD COLUMN `currency` VARCHAR(191) NOT NULL AFTER `raised_amount`,
  ADD COLUMN `default_chain_id` INT NULL AFTER `currency`,
  ADD COLUMN `default_crypto` VARCHAR(32) NULL AFTER `default_chain_id`,
  ADD COLUMN `status` INT NOT NULL DEFAULT 1 AFTER `default_crypto`,
  ADD UNIQUE INDEX `crowdfunds_public_id_key` (`public_id`),
  ADD INDEX `crowdfunds_store_id_status_idx` (`store_id`, `status`),
  ADD INDEX `crowdfunds_user_id_store_id_status_idx` (`user_id`, `store_id`, `status`);
