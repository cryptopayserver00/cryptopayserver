-- Public store promotion page (/s/{id}): intro copy + publish toggle.
ALTER TABLE `stores`
  ADD COLUMN `intro` VARCHAR(500) NOT NULL DEFAULT '',
  ADD COLUMN `public_page` INTEGER NOT NULL DEFAULT 1;
