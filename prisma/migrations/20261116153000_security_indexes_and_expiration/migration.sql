-- Fix expiration_at: was incorrectly marked as @updatedAt (auto-bumped on every row update)
-- MySQL: dropping ON UPDATE CURRENT_TIMESTAMP if present is handled by MODIFY without ON UPDATE.
ALTER TABLE `invoices` MODIFY `expiration_at` DATETIME(3) NOT NULL;
ALTER TABLE `payment_requests` MODIFY `expiration_at` DATETIME(3) NOT NULL;
ALTER TABLE `pull_payments` MODIFY `expiration_at` DATETIME(3) NOT NULL;

-- Hot-path indexes for schedule scans, wallet lookups, and tenant scoping.
-- Use ALTER TABLE ... ADD INDEX (works with ALTER privilege). CREATE INDEX requires INDEX privilege.
ALTER TABLE `addresses` ADD INDEX `addresses_wallet_id_chain_id_network_status_idx`(`wallet_id`, `chain_id`, `network`, `status`);
ALTER TABLE `addresses` ADD INDEX `addresses_user_id_status_idx`(`user_id`, `status`);

ALTER TABLE `invoices` ADD INDEX `invoices_order_status_status_idx`(`order_status`, `status`);
ALTER TABLE `invoices` ADD INDEX `invoices_store_id_status_idx`(`store_id`, `status`);
ALTER TABLE `invoices` ADD INDEX `invoices_user_id_store_id_idx`(`user_id`, `store_id`);
ALTER TABLE `invoices` ADD INDEX `invoices_expiration_at_order_status_status_idx`(`expiration_at`, `order_status`, `status`);

ALTER TABLE `notifications` ADD INDEX `notifications_user_id_store_id_status_idx`(`user_id`, `store_id`, `status`);
ALTER TABLE `notifications` ADD INDEX `notifications_user_id_is_seen_status_idx`(`user_id`, `is_seen`, `status`);

ALTER TABLE `payment_requests` ADD INDEX `payment_requests_store_id_status_idx`(`store_id`, `status`);
ALTER TABLE `payment_requests` ADD INDEX `payment_requests_user_id_store_id_status_idx`(`user_id`, `store_id`, `status`);
ALTER TABLE `payment_requests` ADD INDEX `payment_requests_expiration_at_payment_request_status_status_idx`(`expiration_at`, `payment_request_status`, `status`);

ALTER TABLE `payment_settings` ADD INDEX `payment_settings_store_id_chain_id_network_status_idx`(`store_id`, `chain_id`, `network`, `status`);
ALTER TABLE `payment_settings` ADD INDEX `payment_settings_user_id_store_id_status_idx`(`user_id`, `store_id`, `status`);

ALTER TABLE `pull_payments` ADD INDEX `pull_payments_store_id_status_idx`(`store_id`, `status`);
ALTER TABLE `pull_payments` ADD INDEX `pull_payments_user_id_store_id_status_idx`(`user_id`, `store_id`, `status`);
ALTER TABLE `pull_payments` ADD INDEX `pull_payments_expiration_at_pull_payment_status_status_idx`(`expiration_at`, `pull_payment_status`, `status`);

ALTER TABLE `wallets` ADD INDEX `wallets_user_id_store_id_status_idx`(`user_id`, `store_id`, `status`);
ALTER TABLE `wallets` ADD INDEX `wallets_store_id_status_idx`(`store_id`, `status`);
