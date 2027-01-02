import { ContractFactory, ethers } from 'ethers'
import artifacts from '@/lib/create2/artifacts/deposit-evm.json'
import { getEvmProvider, isEvmAddress, normalizeEvmPrivateKey } from '@/lib/create2/evm-provider'
import type { Create2DeployPlan, Create2FundingStatus } from '@/lib/create2/deploy-plan'

export type Create2EvmDeployResult = {
  implementationAddress: string
  factoryAddress: string
  treasuryAddress: string
  deployerAddress: string
  receiverTxId: string
  factoryTxId: string
}

const CREATE2_MIN_NATIVE_WEI = ethers.parseEther('0.01')

function bytecodeByteLength(bytecode: string): number {
  const hex = bytecode.replace(/^0x/i, '')
  return Math.floor(hex.length / 2)
}

export function buildCreate2EvmFundingStatus(balanceWei: bigint): Create2FundingStatus {
  const sufficient = balanceWei >= CREATE2_MIN_NATIVE_WEI
  const native = ethers.formatEther(balanceWei)
  return {
    trxBalance: native,
    trxBalanceNumber: Number(native),
    recommendedMinTrx: 0.01,
    sufficient,
    warning: sufficient
      ? null
      : `Deployer has only ${native} native tokens; recommend ≥ 0.01 for two contract deploys.`,
  }
}

export function buildCreate2EvmDeployPlan(params: {
  network: number
  chainId: number
  chainLabel: string
  deployerAddress: string
  treasuryAddress?: string
  funding?: Create2FundingStatus
}): Create2DeployPlan {
  const isMainnet = params.network === 1
  const treasuryAddress = String(params.treasuryAddress || params.deployerAddress).trim()
  const notes = [
    'Two contract deployments will be signed with your store EVM payment wallet.',
    'Treasury defaults to the deployer address and can sweep future deposits.',
    'After success, escrow CREATE2 addresses are saved automatically.',
    'A Safe treasury can be pasted here; EOA auto-sweep requires treasury == store payment address.',
  ]
  if (params.funding?.warning) {
    notes.unshift(params.funding.warning)
  }
  return {
    network: params.network,
    isMainnet,
    networkLabel: `${params.chainLabel} ${isMainnet ? 'mainnet' : 'testnet'}`,
    deployerAddress: params.deployerAddress,
    treasuryAddress,
    contracts: [
      {
        name: 'DepositReceiver',
        role: 'Implementation (clone target)',
        bytecodeBytes: bytecodeByteLength(artifacts.DepositReceiver.bytecode),
      },
      {
        name: 'DepositFactoryEvm',
        role: 'CREATE2 factory (0xff)',
        bytecodeBytes: bytecodeByteLength(artifacts.DepositFactory.bytecode),
      },
    ],
    feeLimitSun: 0,
    notes,
    funding: params.funding,
  }
}

async function deployContract(params: {
  wallet: ethers.Wallet
  abi: unknown[]
  bytecode: string
  args?: unknown[]
}): Promise<{ address: string; txId: string }> {
  const factory = new ContractFactory(params.abi as never, params.bytecode, params.wallet)
  const contract = await factory.deploy(...(params.args || []))
  const tx = contract.deploymentTransaction()
  if (!tx?.hash) throw new Error('missing deploy tx hash')
  await contract.waitForDeployment()
  const address = await contract.getAddress()
  return { address, txId: tx.hash }
}

export async function deployCreate2StackOnEvm(params: {
  network: number
  chainId: number
  privateKey: string
  treasuryAddress?: string
}): Promise<Create2EvmDeployResult> {
  const provider = await getEvmProvider(params.chainId, params.network === 1)
  const wallet = new ethers.Wallet(normalizeEvmPrivateKey(params.privateKey), provider)
  const deployerAddress = await wallet.getAddress()
  const treasuryAddress = String(params.treasuryAddress || deployerAddress).trim()
  if (!isEvmAddress(treasuryAddress)) {
    throw new Error('treasury must be a 0x EVM address')
  }

  const receiver = await deployContract({
    wallet,
    abi: artifacts.DepositReceiver.abi as unknown[],
    bytecode: artifacts.DepositReceiver.bytecode,
  })

  const factory = await deployContract({
    wallet,
    abi: artifacts.DepositFactory.abi as unknown[],
    bytecode: artifacts.DepositFactory.bytecode,
    args: [receiver.address, treasuryAddress],
  })

  return {
    implementationAddress: receiver.address,
    factoryAddress: factory.address,
    treasuryAddress,
    deployerAddress,
    receiverTxId: receiver.txId,
    factoryTxId: factory.txId,
  }
}
