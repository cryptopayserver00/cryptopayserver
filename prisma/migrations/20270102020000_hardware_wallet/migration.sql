-- AlterTable
ALTER TABLE `wallets`
  ADD COLUMN `kind` VARCHAR(32) NOT NULL DEFAULT 'hd',
  ADD COLUMN `hardware_vendor` VARCHAR(32) NOT NULL DEFAULT '',
  ADD COLUMN `hardware_meta` LONGTEXT NOT NULL DEFAULT ('');
