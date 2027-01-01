ALTER TABLE `invoices`
  ADD COLUMN `aml_status` VARCHAR(32) NOT NULL DEFAULT 'none',
  ADD COLUMN `aml_reason` VARCHAR(512) NULL,
  ADD COLUMN `aml_screened_at` DATETIME(3) NULL;

