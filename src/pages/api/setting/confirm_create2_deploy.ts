import type { NextApiRequest, NextApiResponse } from 'next'
import { ResponseData, CorsMiddleware, CorsMethod, HttpMethod } from '..'
import {
  rateLimit,
  requireAccountPassword,
  requireStorePermission,
  requireWalletPasswordIfSet,
  STORE_PERMISSION,
} from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { deployCreate2StackOnTron } from '@/lib/create2/deploy-tron'
import { deployCreate2StackOnEvm } from '@/lib/create2/deploy-evm'
import { loadStoreCreate2DeployWallet } from '@/lib/create2/deploy-wallet'
import {
  buildCreate2ByNetworkUpdate,
  getOrCreateEscrowSettings,
  serializeEscrowSettings,
  withCreate2ForChain,
} from '@/lib/escrow/settings'
import { DEPOSIT_MODE } from '@/packages/constants'
import { isCreate2Configured } from '@/lib/create2/address'
import { isCreate2FactoryChain, isEvmCreate2Chain } from '@/lib/create2/supported'
import { CHAINS } from '@/packages/constants/blockchain/chain'
import type { CpsNetworkId } from '@/lib/network'

export default async function handler(req: NextApiRequest, res: NextApiResponse<ResponseData>) {
  try {
    await CorsMiddleware(req, res, CorsMethod)

    if (req.method !== HttpMethod.POST) {
      return res.status(405).json({ message: 'Method not allowed', result: false, data: null })
    }

    const access = await requireStorePermission(
      req,
      res,
      req.body.store_id,
      STORE_PERMISSION.ModifyStores,
      req.body.user_id
    )
    if (!access) return

    if (
      !(await rateLimit(req, res, {
        scope: `confirm_create2_deploy:${access.userId}`,
        limit: 10,
        windowMs: 15 * 60 * 1000,
      }))
    ) {
      return
    }

    const network = Number(req.body.network)
    if (network !== 1 && network !== 2) {
      return res.status(200).json({ message: 'Invalid network', result: false, data: null })
    }
    const chainId = Number(req.body.chain_id || CHAINS.TRON)
    if (!isCreate2FactoryChain(chainId)) {
      return res.status(200).json({
        message: 'Factory deploy is only required for CREATE2 chains',
        result: false,
        data: null,
      })
    }

    if (req.body.confirm !== true && req.body.confirm !== 1) {
      return res.status(200).json({
        message: 'Set confirm=true after reviewing the deployment plan',
        result: false,
        data: null,
      })
    }

    const loaded = await loadStoreCreate2DeployWallet({
      userId: access.userId,
      storeId: access.storeId,
      network,
      chainId,
    })
    if (!loaded.ok) {
      return res.status(200).json({ message: loaded.message, result: false, data: null })
    }

    if (
      !(await requireAccountPassword(
        req,
        res,
        access.userId,
        req.body.account_password || req.body.password,
        'Account password required to deploy contracts'
      ))
    ) {
      return
    }

    const walletRow = await prisma.wallets.findFirst({
      where: { id: loaded.wallet.walletId, user_id: access.userId, status: 1 },
      select: { id: true, password: true },
    })
    if (!walletRow) {
      return res.status(200).json({ message: 'Wallet not found', result: false, data: null })
    }
    if (!(await requireWalletPasswordIfSet(req, res, walletRow, req.body.wallet_password))) {
      return
    }

    const treasuryAddress = String(req.body.treasury_address || loaded.wallet.address).trim()
    const enableCreate2Mode = req.body.enable_create2_mode !== false && req.body.enable_create2_mode !== 2
    const forceRedeploy = req.body.force_redeploy === true || req.body.force_redeploy === 1

    const networkId = network as CpsNetworkId
    const current = await getOrCreateEscrowSettings(access.storeId, access.userId)
    const scopedCurrent = withCreate2ForChain(current, chainId, networkId)
    if (isCreate2Configured(scopedCurrent) && !forceRedeploy) {
      return res.status(200).json({
        message:
          'CREATE2 factory is already configured for this chain and network. Pass force_redeploy=true only if you intentionally want new contracts (old invoices keep the previous factory).',
        result: false,
        data: {
          alreadyConfigured: true,
          currentSettings: {
            ...serializeEscrowSettings(current, networkId, chainId),
            create2Configured: true,
          },
        },
      })
    }

    let deployed
    try {
      deployed = isEvmCreate2Chain(chainId)
        ? await deployCreate2StackOnEvm({
            network,
            chainId,
            privateKey: loaded.wallet.privateKey,
            treasuryAddress,
          })
        : await deployCreate2StackOnTron({
            network,
            privateKey: loaded.wallet.privateKey,
            treasuryAddress,
          })
    } catch (e) {
      console.error(e)
      return res.status(200).json({
        message: e instanceof Error ? e.message : 'Deployment failed',
        result: false,
        data: null,
      })
    }

    const create2Update = buildCreate2ByNetworkUpdate({
      current,
      network: networkId,
      chainId,
      factory: deployed.factoryAddress,
      implementation: deployed.implementationAddress,
      treasury: deployed.treasuryAddress,
    })
    const updated = await prisma.escrow_settings.update({
      where: { id: current.id },
      data: {
        ...create2Update,
        ...(enableCreate2Mode ? { deposit_mode: DEPOSIT_MODE.Create2 } : {}),
      },
    })
    const scoped = withCreate2ForChain(updated as typeof current, chainId, networkId)

    return res.status(200).json({
      message: '',
      result: true,
      data: {
        deployment: deployed,
        settings: {
          ...serializeEscrowSettings(updated as typeof current, networkId, chainId),
          create2Configured: isCreate2Configured(scoped),
        },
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
