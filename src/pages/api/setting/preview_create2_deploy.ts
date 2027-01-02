import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import { rateLimit, requireStorePermission, STORE_PERMISSION } from '@/lib/auth'
import {
  buildCreate2DeployPlan,
  buildCreate2FundingStatus,
} from '@/lib/create2/deploy-plan'
import {
  buildCreate2EvmDeployPlan,
  buildCreate2EvmFundingStatus,
} from '@/lib/create2/deploy-evm'
import { loadStoreCreate2DeployWalletMeta } from '@/lib/create2/deploy-wallet'
import { getOrCreateEscrowSettings, serializeEscrowSettings, withCreate2ForChain } from '@/lib/escrow/settings'
import { isCreate2Configured } from '@/lib/create2/address'
import { isCreate2FactoryChain, isEvmCreate2Chain } from '@/lib/create2/supported'
import { TRON } from '@/packages/web3/chain/tron'
import { getEvmProvider } from '@/lib/create2/evm-provider'
import { CHAINS } from '@/packages/constants/blockchain/chain'
import { FindChainNamesByChains } from '@/utils/web3'
import type { CpsNetworkId } from '@/lib/network'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.GET) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const access = await requireStorePermission(
      req,
      res,
      req.query.store_id,
      STORE_PERMISSION.ModifyStores,
      req.query.user_id
    )
    if (!access) return

    if (
      !(await rateLimit(req, res, {
        scope: `preview_create2_deploy:${access.userId}`,
        limit: 60,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const network = Number(req.query.network)
    if (network !== 1 && network !== 2) {
      return res.status(200).json({ message: 'Invalid network', result: false, data: null })
    }
    const chainId = Number(req.query.chain_id || CHAINS.TRON)
    if (!isCreate2FactoryChain(chainId)) {
      return res.status(200).json({
        message: 'Factory deploy is only required for CREATE2 chains',
        result: false,
        data: null,
      })
    }

    const loaded = await loadStoreCreate2DeployWalletMeta({
      userId: access.userId,
      storeId: access.storeId,
      network,
      chainId,
    })
    if (!loaded.ok) {
      return res.status(200).json({ message: loaded.message, result: false, data: null })
    }

    const treasuryOverride = String(req.query.treasury_address || '').trim()
    let funding
    if (isEvmCreate2Chain(chainId)) {
      try {
        const provider = await getEvmProvider(chainId, network === 1)
        const balance = await provider.getBalance(loaded.wallet.address)
        funding = buildCreate2EvmFundingStatus(balance)
      } catch (e) {
        console.error(e)
        funding = buildCreate2EvmFundingStatus(BigInt(0))
        funding.warning =
          'Could not read deployer native balance. Make sure the address has enough gas before confirming.'
        funding.sufficient = false
      }
    } else {
      try {
        const trxBalance = await TRON.getTRXBalance(network === 1, loaded.wallet.address)
        funding = buildCreate2FundingStatus(trxBalance)
      } catch (e) {
        console.error(e)
        funding = buildCreate2FundingStatus(0)
        funding.warning =
          'Could not read deployer TRX balance. Make sure the address has enough TRX/energy before confirming.'
        funding.sufficient = false
      }
    }

    const plan = isEvmCreate2Chain(chainId)
      ? buildCreate2EvmDeployPlan({
          network,
          chainId,
          chainLabel: FindChainNamesByChains(chainId as CHAINS) || 'EVM',
          deployerAddress: loaded.wallet.address,
          treasuryAddress: treasuryOverride || loaded.wallet.address,
          funding,
        })
      : buildCreate2DeployPlan({
          network,
          deployerAddress: loaded.wallet.address,
          treasuryAddress: treasuryOverride || loaded.wallet.address,
          funding,
        })

    const settings = await getOrCreateEscrowSettings(access.storeId, access.userId)
    const networkId = network as CpsNetworkId
    const scoped = withCreate2ForChain(settings, chainId, networkId)

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        plan,
        funding,
        walletId: loaded.wallet.walletId,
        hasWalletPassword: loaded.wallet.hasWalletPassword,
        currentSettings: serializeEscrowSettings(settings, networkId, chainId),
        alreadyConfigured: isCreate2Configured(scoped),
        chainId,
      },
    })
  } catch (e) {
    console.error(e)
    return res.status(500).json({
      message: 'Internal server error',
      result: false,
      data: null,
    })
  }
}
