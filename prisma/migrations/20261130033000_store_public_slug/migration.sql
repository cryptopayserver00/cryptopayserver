-- Custom public store URLs: /s/{slug}
ALTER TABLE `stores`
  ADD COLUMN `slug` VARCHAR(64) NULL;

-- Backfill unique defaults for existing rows (store-{id}).
UPDATE `stores`
SET `slug` = CONCAT('store-', `id`)
WHERE `slug` IS NULL OR `slug` = '';

ALTER TABLE `stores`
  MODIFY `slug` VARCHAR(64) NOT NULL;

ALTER TABLE `stores`
  ADD UNIQUE INDEX `stores_slug_key` (`slug`);
