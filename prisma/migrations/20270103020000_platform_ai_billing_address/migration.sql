-- AlterTable
ALTER TABLE `platform_ai_settings`
    ADD COLUMN `billing_store_id` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `billing_chain_id` INTEGER NOT NULL DEFAULT 6,
    ADD COLUMN `billing_network` INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN `billing_crypto` VARCHAR(16) NOT NULL DEFAULT 'USDT',
    ADD COLUMN `billing_currency` VARCHAR(16) NOT NULL DEFAULT 'USD',
    ADD COLUMN `billing_address` VARCHAR(256) NOT NULL DEFAULT '',
    ADD COLUMN `billing_configured` INTEGER NOT NULL DEFAULT 0;
