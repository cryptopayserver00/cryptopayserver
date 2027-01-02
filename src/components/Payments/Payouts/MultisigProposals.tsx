import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useSnackPresistStore, useStorePresistStore, useUserPresistStore } from '@/lib/store'
import { PAYOUT_PROPOSAL_STATUS } from '@/packages/constants'
import axios from '@/utils/http/axios'
import { getApiErrorMessage } from '@/utils/http/api-error'
import { Http } from '@/utils/http/http'
import { promptAccountPassword, promptWalletPasswordIfNeeded } from '@/utils/wallet-password'
import { useShallow } from 'zustand/react/shallow'

type ProposalRow = {
  id: number
  payoutId: number | string
  fromAddress: string
  toAddress: string
  crypto: string
  cryptoAmount: string
  threshold: number
  signatureCount: number
  proposalStatus: string
  tx: string | null
  lastError: string | null
  chainId?: number
}

export default function MultisigProposals(props: { refreshToken?: number }) {
  const { t } = useTranslation()
  const [rows, setRows] = useState<ProposalRow[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [signerById, setSignerById] = useState<Record<number, string>>({})

  const { network } = useUserPresistStore(
    useShallow((state) => ({
      network: state.network,
    }))
  )
  const { storeId } = useStorePresistStore(
    useShallow((state) => ({
      storeId: state.storeId,
    }))
  )
  const { setSnackSeverity, setSnackMessage, setSnackOpen } = useSnackPresistStore(
    useShallow((state) => ({
      setSnackSeverity: state.setSnackSeverity,
      setSnackMessage: state.setSnackMessage,
      setSnackOpen: state.setSnackOpen,
    }))
  )

  const load = useCallback(async () => {
    try {
      setLoading(true)
      const response: any = await axios.get(Http.find_multisig_proposals, {
        params: {
          store_id: storeId,
          network: network === 'mainnet' ? 1 : 2,
        },
      })
      if (response.result) {
        setRows((response.data || []) as ProposalRow[])
      } else {
        setRows([])
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
    } finally {
      setLoading(false)
    }
  }, [network, storeId, setSnackMessage, setSnackOpen, setSnackSeverity])

  useEffect(() => {
    if (storeId) void load()
  }, [storeId, load, props.refreshToken])

  useEffect(() => {
    if (!props.refreshToken || loading) return
    const openCount = rows.filter(
      (row) =>
        row.proposalStatus === PAYOUT_PROPOSAL_STATUS.PendingSignatures ||
        row.proposalStatus === PAYOUT_PROPOSAL_STATUS.Ready ||
        row.proposalStatus === PAYOUT_PROPOSAL_STATUS.Failed
    ).length
    if (openCount === 0) return
    document.getElementById('tron-multisig-proposals')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    })
  }, [props.refreshToken, loading, rows])

  const onSign = async (row: ProposalRow) => {
    const signer = String(signerById[row.id] || '').trim()
    if (!signer) {
      setSnackSeverity('error')
      setSnackMessage('Enter a signer address that exists in your wallets')
      setSnackOpen(true)
      return
    }
    try {
      const accountPassword = await promptAccountPassword(
        'Enter your account password to sign this multisig proposal'
      )
      if (!accountPassword) return

      setBusyId(row.id)
      let response: any = await axios.post(Http.sign_multisig_payout, {
        store_id: storeId,
        proposal_id: row.id,
        signer_address: signer,
        account_password: accountPassword,
      })

      if (!response.result && response.data?.needsWalletPassword && response.data?.walletId) {
        const walletPassword = await promptWalletPasswordIfNeeded(Number(response.data.walletId))
        if (walletPassword === null) return
        response = await axios.post(Http.sign_multisig_payout, {
          store_id: storeId,
          proposal_id: row.id,
          signer_address: signer,
          account_password: accountPassword,
          wallet_password: walletPassword,
        })
      }

      if (response.result) {
        setSnackSeverity('success')
        setSnackMessage(
          `Signed proposal #${row.id} (${response.data?.signatureCount}/${response.data?.threshold})`
        )
        setSnackOpen(true)
        await load()
      } else {
        setSnackSeverity('error')
        setSnackMessage(response.message || 'Sign failed')
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
    } finally {
      setBusyId(null)
    }
  }

  const onBroadcast = async (row: ProposalRow) => {
    try {
      const accountPassword = await promptAccountPassword(
        'Enter your account password to broadcast this multisig proposal'
      )
      if (!accountPassword) return
      setBusyId(row.id)
      let response: any = await axios.post(Http.broadcast_multisig_payout, {
        store_id: storeId,
        proposal_id: row.id,
        account_password: accountPassword,
      })
      if (!response.result && response.data?.needsWalletPassword && response.data?.walletId) {
        const walletPassword = await promptWalletPasswordIfNeeded(Number(response.data.walletId))
        if (walletPassword === null) return
        response = await axios.post(Http.broadcast_multisig_payout, {
          store_id: storeId,
          proposal_id: row.id,
          account_password: accountPassword,
          wallet_password: walletPassword,
        })
      }
      if (response.result) {
        setSnackSeverity('success')
        setSnackMessage(`Broadcast tx ${response.data?.txHash || ''}`)
        setSnackOpen(true)
        await load()
      } else {
        setSnackSeverity('error')
        setSnackMessage(response.message || 'Broadcast failed')
        setSnackOpen(true)
      }
    } catch (e) {
      setSnackSeverity('error')
      setSnackMessage(getApiErrorMessage(e))
      setSnackOpen(true)
    } finally {
      setBusyId(null)
    }
  }

  const openRows = rows.filter(
    (row) =>
      row.proposalStatus === PAYOUT_PROPOSAL_STATUS.PendingSignatures ||
      row.proposalStatus === PAYOUT_PROPOSAL_STATUS.Ready ||
      row.proposalStatus === PAYOUT_PROPOSAL_STATUS.Failed
  )

  if (loading && openRows.length === 0) {
    return null
  }

  if (openRows.length === 0) {
    return null
  }

  return (
    <div id="tron-multisig-proposals" className="space-y-3 rounded-md border p-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold">{t('payments.payouts.multisigTitle')}</h3>
          <p className="text-sm text-muted-foreground">{t('payments.payouts.multisigDescription')}</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()} disabled={busyId != null}>
          {t('common.refresh')}
        </Button>
      </div>

      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('grid.id')}</TableHead>
              <TableHead>{t('grid.payoutLabel')}</TableHead>
              <TableHead>{t('grid.amount')}</TableHead>
              <TableHead>{t('grid.sigs')}</TableHead>
              <TableHead>{t('grid.status')}</TableHead>
              <TableHead>{t('grid.signer')}</TableHead>
              <TableHead className="text-right">{t('grid.actions')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {openRows.map((row) => {
              const busy = busyId === row.id
              const canSign =
                row.proposalStatus === PAYOUT_PROPOSAL_STATUS.PendingSignatures ||
                row.proposalStatus === PAYOUT_PROPOSAL_STATUS.Ready
              const canBroadcast =
                row.proposalStatus === PAYOUT_PROPOSAL_STATUS.Ready ||
                (row.signatureCount >= row.threshold &&
                  row.proposalStatus !== PAYOUT_PROPOSAL_STATUS.Broadcast)
              return (
                <TableRow key={row.id}>
                  <TableCell>#{row.id}</TableCell>
                  <TableCell>{String(row.payoutId)}</TableCell>
                  <TableCell>
                    {row.cryptoAmount} {row.crypto}
                  </TableCell>
                  <TableCell>
                    {row.signatureCount}/{row.threshold}
                  </TableCell>
                  <TableCell>
                    <div className="space-y-1">
                      <div>{row.proposalStatus}</div>
                      {row.lastError ? (
                        <div className="max-w-[220px] truncate text-xs text-destructive">
                          {row.lastError}
                        </div>
                      ) : null}
                      {row.tx ? (
                        <div className="max-w-[220px] truncate text-xs text-muted-foreground">
                          {row.tx}
                        </div>
                      ) : null}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="space-y-1 min-w-[180px]">
                      <Label className="sr-only" htmlFor={`signer-${row.id}`}>
                        {t('grid.signer')}
                      </Label>
                      <Input
                        id={`signer-${row.id}`}
                        placeholder="T…"
                        value={signerById[row.id] || ''}
                        onChange={(e) =>
                          setSignerById((prev) => ({ ...prev, [row.id]: e.target.value }))
                        }
                        disabled={!canSign || busy}
                      />
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex flex-wrap justify-end gap-1">
                      {canSign ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => void onSign(row)}
                        >
                          {t('payments.payouts.sign')}
                        </Button>
                      ) : null}
                      {canBroadcast ? (
                        <Button
                          size="sm"
                          disabled={busy}
                          onClick={() => void onBroadcast(row)}
                        >
                          {t('payments.payouts.broadcast')}
                        </Button>
                      ) : null}
                    </div>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
