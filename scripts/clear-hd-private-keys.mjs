/**
 * Clear per-address private_key ciphertext for HD wallets that already store a mnemonic.
 * Signing paths derive keys from mnemonic at use-time (HD-only).
 *
 * Usage:
 *   node --env-file=.env scripts/clear-hd-private-keys.mjs           # dry-run
 *   node --env-file=.env scripts/clear-hd-private-keys.mjs --apply   # write updates
 *
 * Requires DATABASE_URL. Does not touch imported-key wallets (empty mnemonic).
 */
import { PrismaClient } from '@prisma/client'

const APPLY = process.argv.includes('--apply')
const prisma = new PrismaClient()

async function main() {
  const wallets = await prisma.wallets.findMany({
    where: {
      status: 1,
      NOT: { mnemonic: '' },
    },
    select: { id: true },
  })
  const walletIds = wallets.map((w) => w.id)
  if (walletIds.length === 0) {
    console.log('No HD wallets found.')
    return
  }

  const candidates = await prisma.addresses.findMany({
    where: {
      wallet_id: { in: walletIds },
      status: 1,
      NOT: { private_key: '' },
    },
    select: { id: true, wallet_id: true, chain_id: true, address: true },
  })

  console.log(
    `${APPLY ? 'APPLY' : 'DRY-RUN'}: ${candidates.length} address row(s) with stored private_key across ${walletIds.length} HD wallet(s)`
  )

  if (!APPLY) {
    console.log('Re-run with --apply to clear private_key columns.')
    return
  }

  const result = await prisma.addresses.updateMany({
    where: {
      id: { in: candidates.map((c) => c.id) },
    },
    data: { private_key: '' },
  })
  console.log(`Cleared private_key on ${result.count} address row(s).`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
