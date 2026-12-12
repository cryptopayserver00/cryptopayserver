import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { EthereumTransactionDetail } from '@/packages/web3/types'
import { useUserPresistStore } from '@/lib/store'
import { FormatCryptoDisplay } from '@/utils/number'
import { GetBlockchainTxUrlByChainIds } from '@/utils/web3'
import { useShallow } from 'zustand/react/shallow'

export default function TransactionsTab({ rows }: { rows: EthereumTransactionDetail[] }) {
  const { t } = useTranslation()
  const { network } = useUserPresistStore(
    useShallow((state) => ({
      network: state.network,
    }))
  )

  return (
    <div className="w-full overflow-x-auto bg-white rounded-lg shadow border border-gray-200">
      <table className="w-full text-left text-sm text-gray-600">
        <thead className="bg-gray-50 text-xs font-semibold text-gray-700 uppercase border-b border-gray-200">
          <tr>
            {/* <th className="px-6 py-3">Chain</th> */}
            <th className="px-6 py-3">{t('wallets.transactionsTab.hash')}</th>
            <th className="px-6 py-3">{t('wallets.transactionsTab.value')}</th>
            <th className="px-6 py-3">{t('wallets.transactionsTab.asset')}</th>
            <th className="px-6 py-3">{t('wallets.transactionsTab.type')}</th>
            {/* <th className="px-6 py-3">Contract Address</th> */}
            <th className="px-6 py-3">{t('wallets.transactionsTab.blockTimestamp')}</th>
            <th className="px-6 py-3">{t('wallets.transactionsTab.status')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-200">
          {rows && rows.length > 0 ? (
            rows.map((row, index) => (
              <tr key={index} className="hover:bg-gray-50 transition-colors">
                {/* <td className="px-6 py-4">{FindChainNamesByChains(row.chainId)}</td> */}
                <td className="px-6 py-4 font-mono text-xs max-w-[200px] truncate">
                  <Link
                    href={GetBlockchainTxUrlByChainIds(
                      network === 'mainnet',
                      row.chainId,
                      row.hash
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="text-blue-600 hover:underline"
                  >
                    {row.hash}
                  </Link>
                </td>
                <td
                  className="px-6 py-4 whitespace-nowrap"
                  title={row.amount != null ? String(row.amount) : undefined}
                >
                  {FormatCryptoDisplay(row.amount, { coin: row.asset })}
                </td>
                <td className="px-6 py-4 whitespace-nowrap">{row.asset}</td>
                <td className="px-6 py-4 whitespace-nowrap">{row.type}</td>
                {/* <td className="px-6 py-4">{row.contractAddress}</td> */}
                <td className="px-6 py-4 whitespace-nowrap">
                  {(() => {
                    const ts = Number(row.blockTimestamp)
                    if (!Number.isFinite(ts) || ts <= 0) return '—'
                    const ms = ts < 1e12 ? ts * 1000 : ts
                    return new Date(ms).toLocaleString()
                  })()}
                </td>
                <td className="px-6 py-4 whitespace-nowrap font-bold text-gray-900">
                  {row.status}
                </td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={6} className="px-6 py-8 text-center text-gray-500">
                {t('wallets.transactionsTab.noRows')}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}
