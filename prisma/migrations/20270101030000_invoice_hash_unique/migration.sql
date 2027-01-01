-- Empty hashes must be NULL so unpaid invoices do not collide under the unique index.
UPDATE `invoices` SET `hash` = NULL WHERE `hash` = '';

-- One chain payment can settle only one invoice.
CREATE UNIQUE INDEX `invoices_hash_key` ON `invoices`(`hash`);
