-- Support hash FOR UPDATE gap locks during invoice settlement.
CREATE INDEX `invoices_hash_status_idx` ON `invoices`(`hash`, `status`);
