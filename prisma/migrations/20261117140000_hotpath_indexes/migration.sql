-- Hot-path lookups for API keys, invoice timelines, and wallet coin toggles
-- ALTER TABLE ... ADD INDEX (ALTER priv) instead of CREATE INDEX (INDEX priv).
ALTER TABLE `api_key_settings` ADD INDEX `api_key_settings_api_key_status_idx`(`api_key`, `status`);
ALTER TABLE `api_key_settings` ADD INDEX `api_key_settings_store_id_status_idx`(`store_id`, `status`);

ALTER TABLE `invoice_events` ADD INDEX `invoice_events_order_id_status_idx`(`order_id`, `status`);
ALTER TABLE `invoice_events` ADD INDEX `invoice_events_invoice_id_status_idx`(`invoice_id`, `status`);

ALTER TABLE `wallet_coin_enables` ADD INDEX `wallet_coin_enables_store_id_network_status_idx`(`store_id`, `network`, `status`);
ALTER TABLE `wallet_coin_enables` ADD INDEX `wallet_coin_enables_user_id_store_id_chain_id_network_status_idx`(`user_id`, `store_id`, `chain_id`, `network`, `status`);

ALTER TABLE `email_settings` ADD INDEX `email_settings_store_id_status_idx`(`store_id`, `status`);
ALTER TABLE `webhook_settings` ADD INDEX `webhook_settings_store_id_status_idx`(`store_id`, `status`);
ALTER TABLE `webhook_settings` ADD INDEX `webhook_settings_store_id_enabled_status_idx`(`store_id`, `enabled`, `status`);
ALTER TABLE `roles` ADD INDEX `roles_store_id_status_idx`(`store_id`, `status`);
ALTER TABLE `user_roles` ADD INDEX `user_roles_store_id_status_idx`(`store_id`, `status`);
ALTER TABLE `user_roles` ADD INDEX `user_roles_email_status_idx`(`email`, `status`);

ALTER TABLE `wallet_lightning_networks` ADD INDEX `wallet_lightning_networks_store_id_status_idx`(`store_id`, `status`);
ALTER TABLE `wallet_lightning_networks` ADD INDEX `wallet_lightning_networks_store_id_enabled_status_idx`(`store_id`, `enabled`, `status`);
