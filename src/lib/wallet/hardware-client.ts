import { CHAINS } from '@/packages/constants/blockchain/chain'
import {
  bitcoinAddressFormat,
  expectedHardwareAccounts,
  type HardwareAccountInput,
} from '@/lib/wallet/hardware'
import { hardwareAccountXpubPath } from '@/lib/deposit/hd-xpub'
import type { HardwareVendor } from '@/lib/wallet/kinds'

export type HardwareReadProgress = {
  current: number
  total: number
  label: string
}

async function ensureBuffer(): Promise<void> {
  const globalRef = globalThis as typeof globalThis & { Buffer?: typeof Buffer }
  if (typeof globalRef.Buffer === 'undefined') {
    const { Buffer } = await import('buffer')
    globalRef.Buffer = Buffer
  }
}

function ledgerPath(path: string): string {
  return path.replace(/^m\//, '')
}

function accountLabel(account: { chainId: number; network: number; note: string }): string {
  const chain = account.chainId === CHAINS.ETHEREUM ? 'Ethereum' : 'Bitcoin'
  const net = account.network === 1 ? 'mainnet' : 'testnet'
  return `${chain} ${account.note} (${net})`
}

async function readLedgerAccounts(
  onProgress?: (progress: HardwareReadProgress) => void
): Promise<HardwareAccountInput[]> {
  await ensureBuffer()
  const TransportWebHID = (await import('@ledgerhq/hw-transport-webhid')).default
  const Btc = (await import('@ledgerhq/hw-app-btc')).default
  const Eth = (await import('@ledgerhq/hw-app-eth')).default

  const expected = expectedHardwareAccounts()
  const accounts: HardwareAccountInput[] = []
  let transport = await TransportWebHID.create()

  try {
    const btcAccounts = expected.filter((item) => item.chainId === CHAINS.BITCOIN)
    const btc = new Btc({ transport, currency: 'bitcoin' })
    for (const [index, spec] of btcAccounts.entries()) {
      onProgress?.({
        current: index + 1,
        total: expected.length,
        label: `Open the Bitcoin app, then confirm ${accountLabel(spec)}`,
      })
      const verify = spec.note === 'NATIVESEGWIT' && spec.network === 1
      const result = await btc.getWalletPublicKey(ledgerPath(spec.path), {
        verify,
        format: bitcoinAddressFormat(spec.note),
      })
      const account = await btc.getWalletPublicKey(ledgerPath(hardwareAccountXpubPath(spec.path)), {
        verify: false,
        format: bitcoinAddressFormat(spec.note),
      })
      accounts.push({
        chainId: spec.chainId,
        network: spec.network,
        note: spec.note,
        path: spec.path,
        address: result.bitcoinAddress,
        publicKey: result.publicKey,
        xpubPublicKey: account.publicKey,
        xpubChainCode: account.chainCode,
      })
    }

    await transport.close()
    onProgress?.({
      current: btcAccounts.length,
      total: expected.length,
      label: 'Open the Ethereum app on the Ledger, then continue',
    })
    transport = await TransportWebHID.create()
    const ethAccounts = expected.filter((item) => item.chainId === CHAINS.ETHEREUM)
    const eth = new Eth(transport)
    for (const [index, spec] of ethAccounts.entries()) {
      onProgress?.({
        current: btcAccounts.length + index + 1,
        total: expected.length,
        label: `Confirm ${accountLabel(spec)} on the device`,
      })
      const result = await eth.getAddress(ledgerPath(spec.path), spec.network === 1)
      accounts.push({
        chainId: spec.chainId,
        network: spec.network,
        note: spec.note,
        path: spec.path,
        address: result.address,
        publicKey: result.publicKey,
      })
    }
  } finally {
    try {
      await transport.close()
    } catch {
      // Device may already be closed after an app switch.
    }
  }

  return accounts
}

async function initTrezor(): Promise<typeof import('@trezor/connect-web').default> {
  const TrezorConnect = (await import('@trezor/connect-web')).default
  await TrezorConnect.init({
    manifest: {
      appName: 'CryptoPayServer',
      appUrl: window.location.origin,
      email: 'developers@cryptopayserver.space',
    },
  })
  return TrezorConnect
}

function trezorErrorMessage(resp: { success: boolean; error?: unknown; payload?: unknown }): string {
  if (resp.success) return ''
  const err = resp.error
  if (typeof err === 'string' && err) return err
  if (err && typeof err === 'object' && 'message' in err && typeof err.message === 'string') {
    return err.message
  }
  const payload = resp.payload as { error?: string } | undefined
  return payload?.error || 'Trezor request failed'
}

function trezorScriptType(
  note: string
): 'SPENDADDRESS' | 'SPENDP2SHWITNESS' | 'SPENDWITNESS' | 'SPENDTAPROOT' {
  if (note === 'NESTEDSEGWIT') return 'SPENDP2SHWITNESS'
  if (note === 'NATIVESEGWIT') return 'SPENDWITNESS'
  if (note === 'TAPROOT') return 'SPENDTAPROOT'
  return 'SPENDADDRESS'
}

async function readTrezorAccounts(
  onProgress?: (progress: HardwareReadProgress) => void
): Promise<HardwareAccountInput[]> {
  const TrezorConnect = await initTrezor()
  const expected = expectedHardwareAccounts()
  const accounts: HardwareAccountInput[] = []

  for (const [index, spec] of expected.entries()) {
    onProgress?.({
      current: index + 1,
      total: expected.length,
      label: `Confirm ${accountLabel(spec)} on Trezor`,
    })

    const verify = (spec.note === 'NATIVESEGWIT' && spec.network === 1) || spec.chainId === CHAINS.ETHEREUM
    if (spec.chainId === CHAINS.ETHEREUM) {
      const addressResp = await TrezorConnect.ethereumGetAddress({
        path: spec.path,
        showOnTrezor: verify,
      })
      if (!addressResp.success) {
        throw new Error(trezorErrorMessage(addressResp) || 'Trezor Ethereum address request failed')
      }
      const pubkeyResp = await TrezorConnect.ethereumGetPublicKey({
        path: spec.path,
        showOnTrezor: false,
      })
      if (!pubkeyResp.success) {
        throw new Error(
          trezorErrorMessage(pubkeyResp) || 'Trezor Ethereum public key request failed'
        )
      }
      accounts.push({
        chainId: spec.chainId,
        network: spec.network,
        note: spec.note,
        path: spec.path,
        address: addressResp.payload.address,
        publicKey: pubkeyResp.payload.publicKey,
      })
      continue
    }

    const coin = spec.network === 1 ? 'btc' : 'test'
    const scriptType = trezorScriptType(spec.note)
    const addressResp = await TrezorConnect.getAddress({
      path: spec.path,
      coin,
      showOnTrezor: verify,
      scriptType,
    })
    if (!addressResp.success) {
      throw new Error(trezorErrorMessage(addressResp) || 'Trezor Bitcoin address request failed')
    }
    const pubkeyResp = await TrezorConnect.getPublicKey({
      path: spec.path,
      coin,
      showOnTrezor: false,
      scriptType,
    })
    if (!pubkeyResp.success) {
      throw new Error(trezorErrorMessage(pubkeyResp) || 'Trezor Bitcoin public key request failed')
    }
    const accountResp = await TrezorConnect.getPublicKey({
      path: hardwareAccountXpubPath(spec.path),
      coin,
      showOnTrezor: false,
      scriptType,
    })
    if (!accountResp.success) {
      throw new Error(trezorErrorMessage(accountResp) || 'Trezor Bitcoin account xpub request failed')
    }
    accounts.push({
      chainId: spec.chainId,
      network: spec.network,
      note: spec.note,
      path: spec.path,
      address: addressResp.payload.address,
      publicKey: pubkeyResp.payload.publicKey,
      xpub: String(accountResp.payload.xpub || ''),
      xpubPublicKey: String(accountResp.payload.publicKey || ''),
      xpubChainCode: String((accountResp.payload as { chainCode?: string }).chainCode || ''),
    })
  }

  return accounts
}

export async function readHardwareWalletAccounts(
  vendor: HardwareVendor,
  onProgress?: (progress: HardwareReadProgress) => void
): Promise<HardwareAccountInput[]> {
  if (vendor === 'ledger') return readLedgerAccounts(onProgress)
  return readTrezorAccounts(onProgress)
}
