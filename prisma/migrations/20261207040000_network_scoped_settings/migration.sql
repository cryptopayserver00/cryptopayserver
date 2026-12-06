-- Network-scoped CREATE2 addresses + Lightning network column

ALTER TABLE `escrow_settings`
  ADD COLUMN `create2_by_network` LONGTEXT NOT NULL DEFAULT ('{}') AFTER `create2_treasury_address`;

-- Backfill legacy flat CREATE2 into mainnet key "1" when any address is set
UPDATE `escrow_settings`
SET `create2_by_network` = CONCAT(
  '{"1":{"factory":"',
  REPLACE(COALESCE(`create2_factory_address`, ''), '"', ''),
  '","implementation":"',
  REPLACE(COALESCE(`create2_implementation_address`, ''), '"', ''),
  '","treasury":"',
  REPLACE(COALESCE(`create2_treasury_address`, ''), '"', ''),
  '"}}'
)
WHERE TRIM(COALESCE(`create2_factory_address`, '')) <> ''
   OR TRIM(COALESCE(`create2_implementation_address`, '')) <> ''
   OR TRIM(COALESCE(`create2_treasury_address`, '')) <> '';

ALTER TABLE `wallet_lightning_networks`
  ADD COLUMN `network` INT NOT NULL DEFAULT 1 AFTER `store_id`;

-- Index is optional (some MySQL grants deny INDEX); queries still filter by network.
