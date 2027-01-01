-- Row locks for invoice hash settlement. Held until COMMIT, unlike GET_LOCK.
CREATE TABLE `invoice_hash_locks` (
    `hash` VARCHAR(191) NOT NULL,

    PRIMARY KEY (`hash`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
