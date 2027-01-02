import { RouteType } from '@/utils/types'
import Dashboard from '@/components/Dashboard'
import Settings from '@/components/Settings'
import Bitcoin from '@/components/Wallets/Bitcoin'
import Lightning from '@/components/Wallets/Bitcoin/Lightning'
import Shopify from '@/components/Plugins/Shopify'
import Pointofsale from '@/components/Plugins/Pointofsale'
import Paybutton from '@/components/Plugins/Paybutton'
import Crowdfund from '@/components/Plugins/Crowdfund'
import PublicPayButton from '@/components/Plugins/PublicPayButton'
import PublicPointOfSale from '@/components/Plugins/PublicPointOfSale'
import PublicCrowdfund from '@/components/Plugins/PublicCrowdfund'
import Account from '@/components/Account'
import Notifications from '@/components/Notifications'
import Login from '@/components/Login'
import Register from '@/components/Register'
import ForgotPassword from '@/components/ForgotPassword'
import VerifyEmail from '@/components/VerifyEmail'
import CreateStore from '@/components/Stores/Create'
import StorePublicPage from '@/components/Stores/PublicPage'
import CreateWallet from '@/components/Wallet/Create'
import WalletImport from '@/components/Wallet/Import'
import GenerateWallet from '@/components/Wallet/Generate'
import HardwareWalletConnect from '@/components/Wallet/Hardware'
import WatchOnlyWalletImport from '@/components/Wallet/WatchOnly'
import { HardwareReceiveOnlyGate } from '@/components/Wallet/HardwareReceiveOnlyGate'
import SetPassword from '@/components/Wallet/SetPassword'
import PhraseIntro from '@/components/Wallet/Phrase/Intro'
import PhraseBackup from '@/components/Wallet/Phrase/Backup'
import PhraseBackupConfirm from '@/components/Wallet/Phrase/Backup/Confirm'
import ImportMnemonicPhraseOrPrivateKey from '@/components/Wallet/Import/MnemonicPhraseOrPrivateKey'
import Ethereum from '@/components/Wallets/Ethereum'
import Litecoin from '@/components/Wallets/Litecoin'
import Solana from '@/components/Wallets/Solana'
import Ton from '@/components/Wallets/Ton'
import Tron from '@/components/Wallets/Tron'
import Bsc from '@/components/Wallets/Bsc'
import BitcoinSend from '@/components/Wallets/Bitcoin/Send'
import InvoicesDetails from '@/components/Invoices/id'
import Manage from '@/components/Wallets/Manage'
import WalletsReceive from '@/components/Wallets/Receive'
import WalletsSend from '@/components/Wallets/Send'
import SolanaSend from '@/components/Wallets/Solana/Send'
import LitecoinSend from '@/components/Wallets/Litecoin/Send'
import TronSend from '@/components/Wallets/Tron/Send'
import TonSend from '@/components/Wallets/Ton/Send'
import PaymentTransactions from '@/components/Payments/Transactions'
import PaymentInvoices from '@/components/Payments/Invoices'
import PaymentInvoiceDetails from '@/components/Payments/Invoices/id'
import Reporting from '@/components/Payments/Reporting'
import AssistantPage from '@/components/Ai/AssistantPage'
import AiAdmin from '@/components/Admin/AiAdmin'
import Requests from '@/components/Payments/Requests'
import Pullpayments from '@/components/Payments/Pullpayments'
import Payouts from '@/components/Payments/Payouts'
import PaymentRequestsDetails from '@/components/PaymentRequests/id'
import PullPaymentsDetails from '@/components/PullPayments/id'
import EscrowReceiptPage from '@/components/Receipts/EscrowReceiptPage'
import FreeCoin from '@/components/FreeCoin'
import PricingPage from '@/components/Pricing'
import Welcome from '@/components/Welcome'
import React from 'react'
import XRP from '@/components/Wallets/Xrp'
import XrpSend from '@/components/Wallets/Xrp/Send'
import BitcoinCash from '@/components/Wallets/BitcoinCash'
import BitcoinCashSend from '@/components/Wallets/BitcoinCash/Send'
import Arbitrum from '@/components/Wallets/Arbitrum'
import ArbitrumNova from '@/components/Wallets/ArbitrumNova'
import Avalanche from '@/components/Wallets/Avalanche'
import Polygon from '@/components/Wallets/Polygon'
import Base from '@/components/Wallets/Base'
import Optimism from '@/components/Wallets/Optimism'
import ManagePassword from '@/components/Wallets/Manage/Password'
import ManagePrivateKey from '@/components/Wallets/Manage/PrivateKey'
import ManageAudit from '@/components/Wallets/Manage/Audit'
import ManageWallet from '@/components/Wallets/Manage/Wallet'
import ManageNetwork from '@/components/Wallets/Manage/Network'
import ManageAddressBook from '@/components/Wallets/Manage/AddressBook'
import MyAssets from '@/components/Wallets/Assets'
import AssetsToken from '@/components/Wallets/Assets/token'
import NodeAddressesAdmin from '@/components/Admin/NodeAddresses'
import SupportDesk from '@/components/Admin/SupportDesk'
import RiskAdmin from '@/components/Admin/RiskAdmin'
import ContractsPage from '@/components/Security/Contracts'
import ContractDetailPage from '@/components/Security/Contracts/detail'

export const routes: RouteType[] = [
  {
    path: '/',
    name: 'Home',
    title: 'CryptoPayServer',
    component: <Welcome />,
    enableSidebar: false,
    enableHomeHeader: false,
    enableHomeFooter: false,
    needLogin: false,
  },
  {
    path: '/login',
    name: 'Login',
    title: 'Login',
    component: <Login />,
    enableSidebar: false,
    enableHomeHeader: false,
    enableHomeFooter: false,
    needLogin: false,
  },
  {
    path: '/register',
    name: 'Register',
    title: 'Register',
    component: <Register />,
    enableSidebar: false,
    enableHomeHeader: false,
    enableHomeFooter: false,
    needLogin: false,
  },
  {
    path: '/forgot-password',
    name: 'ForgotPassword',
    title: 'ForgotPassword',
    component: <ForgotPassword />,
    enableSidebar: false,
    enableHomeHeader: false,
    enableHomeFooter: false,
    needLogin: false,
  },
  {
    path: '/verify-email',
    name: 'VerifyEmail',
    title: 'Verify Email',
    component: <VerifyEmail />,
    enableSidebar: false,
    enableHomeHeader: false,
    enableHomeFooter: false,
    needLogin: false,
  },
  {
    path: '/dashboard',
    name: 'Dashboard',
    title: 'Dashboard',
    component: <Dashboard />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/settings',
    name: 'Settings',
    title: 'Store Settings',
    component: <Settings />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/assistant',
    name: 'Assistant',
    title: 'AI assistant',
    component: <AssistantPage />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallets/bitcoin',
    name: 'Bitcoin',
    title: 'Bitcoin',
    component: <Bitcoin />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallets/bitcoin/send',
    name: 'BitcoinSend',
    title: 'BitcoinSend',
    component: (
      <HardwareReceiveOnlyGate>
        <BitcoinSend />
      </HardwareReceiveOnlyGate>
    ),
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallets/bitcoin/lightning',
    name: 'Lightning',
    title: 'Lightning',
    component: (
      <HardwareReceiveOnlyGate>
        <Lightning />
      </HardwareReceiveOnlyGate>
    ),
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallets/ethereum',
    name: 'Ethereum',
    title: 'Ethereum',
    component: <Ethereum />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallets/send',
    name: 'WalletsSend',
    title: 'WalletsSend',
    component: (
      <HardwareReceiveOnlyGate>
        <WalletsSend />
      </HardwareReceiveOnlyGate>
    ),
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallets/receive',
    name: 'WalletsReceive',
    title: 'WalletsReceive',
    component: <WalletsReceive />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallets/solana',
    name: 'Solana',
    title: 'Solana',
    component: <Solana />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallets/solana/send',
    name: 'SolanaSend',
    title: 'SolanaSend',
    component: (
      <HardwareReceiveOnlyGate>
        <SolanaSend />
      </HardwareReceiveOnlyGate>
    ),
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallets/bsc',
    name: 'Bsc',
    title: 'Bsc',
    component: <Bsc />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallets/litecoin',
    name: 'Litecoin',
    title: 'Litecoin',
    component: <Litecoin />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallets/litecoin/send',
    name: 'LitecoinSend',
    title: 'LitecoinSend',
    component: (
      <HardwareReceiveOnlyGate>
        <LitecoinSend />
      </HardwareReceiveOnlyGate>
    ),
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallets/tron',
    name: 'Tron',
    title: 'Tron',
    component: <Tron />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallets/tron/send',
    name: 'TronSend',
    title: 'TronSend',
    component: (
      <HardwareReceiveOnlyGate>
        <TronSend />
      </HardwareReceiveOnlyGate>
    ),
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallets/ton',
    name: 'Ton',
    title: 'Ton',
    component: <Ton />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallets/ton/send',
    name: 'TonSend',
    title: 'TonSend',
    component: (
      <HardwareReceiveOnlyGate>
        <TonSend />
      </HardwareReceiveOnlyGate>
    ),
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallets/xrp',
    name: 'Xrp',
    title: 'Xrp',
    component: <XRP />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallets/xrp/send',
    name: 'XrpSend',
    title: 'XrpSend',
    component: (
      <HardwareReceiveOnlyGate>
        <XrpSend />
      </HardwareReceiveOnlyGate>
    ),
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallets/bitcoincash',
    name: 'BitcoinCash',
    title: 'BitcoinCash',
    component: <BitcoinCash />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallets/bitcoincash/send',
    name: 'BitcoinCashSend',
    title: 'BitcoinCashSend',
    component: (
      <HardwareReceiveOnlyGate>
        <BitcoinCashSend />
      </HardwareReceiveOnlyGate>
    ),
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallets/arbitrum',
    name: 'Arbitrum',
    title: 'Arbitrum',
    component: <Arbitrum />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallets/arbitrumnova',
    name: 'ArbitrumNova',
    title: 'ArbitrumNova',
    component: <ArbitrumNova />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallets/avalanche',
    name: 'Avalanche',
    title: 'Avalanche',
    component: <Avalanche />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallets/polygon',
    name: 'Polygon',
    title: 'Polygon',
    component: <Polygon />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallets/base',
    name: 'Base',
    title: 'Base',
    component: <Base />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallets/optimism',
    name: 'Optimism',
    title: 'Optimism',
    component: <Optimism />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallets/assets',
    name: 'Assets',
    title: 'Assets',
    component: <MyAssets />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallets/assets/token',
    name: 'AssetsToken',
    title: 'AssetsToken',
    component: <AssetsToken />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallets/manage',
    name: 'Manage',
    title: 'Wallet Management',
    component: <Manage />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallets/manage/password',
    name: 'ManagePassword',
    title: 'Payment Password',
    component: <ManagePassword />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallets/manage/privatekey',
    name: 'ManagePrivateKey',
    title: 'Private Keys',
    component: (
      <HardwareReceiveOnlyGate>
        <ManagePrivateKey />
      </HardwareReceiveOnlyGate>
    ),
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallets/manage/audit',
    name: 'ManageAudit',
    title: 'Security Audit',
    component: <ManageAudit />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallets/manage/wallet',
    name: 'ManageWallet',
    title: 'Wallet & Coins',
    component: <ManageWallet />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallets/manage/network',
    name: 'ManageNetwork',
    title: 'Networks',
    component: <ManageNetwork />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallets/manage/addressbook',
    name: 'ManageAddressBook',
    title: 'Address Book',
    component: <ManageAddressBook />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/payments/transactions',
    name: 'PaymentTransactions',
    title: 'PaymentTransactions',
    component: <PaymentTransactions />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/payments/invoices',
    name: 'PaymentInvoices',
    title: 'PaymentInvoices',
    component: <PaymentInvoices />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/payments/invoices/[id]',
    name: 'PaymentInvoiceDetails',
    title: 'PaymentInvoiceDetails',
    component: <PaymentInvoiceDetails />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/payments/reporting',
    name: 'Reporting',
    title: 'Reporting',
    component: <Reporting />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/payments/requests',
    name: 'Requests',
    title: 'Requests',
    component: <Requests />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/payments/pullpayments',
    name: 'Pullpayments',
    title: 'Pullpayments',
    component: <Pullpayments />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/payments/payouts',
    name: 'Payouts',
    title: 'Payouts',
    component: <Payouts />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/plugins/shopify',
    name: 'Shopify',
    title: 'Shopify',
    component: <Shopify />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/plugins/pointofsale',
    name: 'Pointofsale',
    title: 'Pointofsale',
    component: <Pointofsale />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/plugins/paybutton',
    name: 'Paybutton',
    title: 'Paybutton',
    component: <Paybutton />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/plugins/crowdfund',
    name: 'Crowdfund',
    title: 'Crowdfund',
    component: <Crowdfund />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/account',
    name: 'Account',
    title: 'Account',
    component: <Account />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/notifications',
    name: 'Notifications',
    title: 'Notifications',
    component: <Notifications />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/stores/create',
    name: 'CreateStore',
    title: 'Create Store',
    component: <CreateStore />,
    enableSidebar: false,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallet/create',
    name: 'CreateWallet',
    title: 'CreateWallet',
    component: <CreateWallet />,
    enableSidebar: false,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallet/import',
    name: 'WalletImport',
    title: 'WalletImport',
    component: <WalletImport />,
    enableSidebar: false,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallet/import/mnemonicphrase',
    name: 'ImportMnemonicPhraseOrPrivateKey',
    title: 'ImportMnemonicPhraseOrPrivateKey',
    component: <ImportMnemonicPhraseOrPrivateKey />,
    enableSidebar: false,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallet/generate',
    name: 'GenerateWallet',
    title: 'GenerateWallet',
    component: <GenerateWallet />,
    enableSidebar: false,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallet/hardware',
    name: 'HardwareWalletConnect',
    title: 'HardwareWalletConnect',
    component: <HardwareWalletConnect />,
    enableSidebar: false,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallet/watch-only',
    name: 'WatchOnlyWalletImport',
    title: 'WatchOnlyWalletImport',
    component: <WatchOnlyWalletImport />,
    enableSidebar: false,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallet/setPassword',
    name: 'SetPassword',
    title: 'SetPassword',
    component: <SetPassword />,
    enableSidebar: false,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallet/phrase/intro',
    name: 'PhraseIntro',
    title: 'PhraseIntro',
    component: <PhraseIntro />,
    enableSidebar: false,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallet/phrase/backup',
    name: 'PhraseBackup',
    title: 'PhraseBackup',
    component: <PhraseBackup />,
    enableSidebar: false,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/wallet/phrase/backup/confirm',
    name: 'PhraseBackupConfirm',
    title: 'PhraseBackupConfirm',
    component: <PhraseBackupConfirm />,
    enableSidebar: false,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/s/[slug]',
    name: 'StorePublic',
    title: 'Store',
    component: <StorePublicPage />,
    enableSidebar: false,
    enableHomeHeader: false,
    enableHomeFooter: false,
    needLogin: false,
  },
  {
    path: '/invoices/[id]',
    name: 'InvoicesDetails',
    title: 'Invoice',
    component: <InvoicesDetails />,
    enableSidebar: false,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: false,
  },
  {
    path: '/pay/[id]',
    name: 'PublicPayButton',
    title: 'Pay',
    component: <PublicPayButton />,
    enableSidebar: false,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: false,
  },
  {
    path: '/pos/[id]',
    name: 'PublicPointOfSale',
    title: 'Point of Sale',
    component: <PublicPointOfSale />,
    enableSidebar: false,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: false,
  },
  {
    path: '/crowdfund/[id]',
    name: 'PublicCrowdfund',
    title: 'Crowdfund',
    component: <PublicCrowdfund />,
    enableSidebar: false,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: false,
  },
  {
    path: '/payment-requests/[id]',
    name: 'PaymentRequestsDetails',
    title: 'Payment request',
    component: <PaymentRequestsDetails />,
    enableSidebar: false,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: false,
  },
  {
    path: '/pull-payments/[id]',
    name: 'PullPaymentsDetails',
    title: 'Pull payment',
    component: <PullPaymentsDetails />,
    enableSidebar: false,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: false,
  },
  {
    path: '/security',
    name: 'SecurityContracts',
    title: 'Contracts',
    component: <ContractsPage />,
    enableSidebar: false,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: false,
  },
  {
    path: '/security/contracts',
    name: 'SecurityContractsList',
    title: 'Contracts',
    component: <ContractsPage />,
    enableSidebar: false,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: false,
  },
  {
    path: '/security/contracts/[id]',
    name: 'SecurityContractDetail',
    title: 'Contract',
    component: <ContractDetailPage />,
    enableSidebar: false,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: false,
  },
  {
    path: '/receipts',
    name: 'EscrowReceiptVerify',
    title: 'Escrow receipt',
    component: <EscrowReceiptPage />,
    enableSidebar: false,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: false,
  },
  {
    path: '/receipts/[id]',
    name: 'EscrowReceipt',
    title: 'Escrow receipt',
    component: <EscrowReceiptPage />,
    enableSidebar: false,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: false,
  },
  {
    path: '/freecoin',
    name: 'FreeCoin',
    title: 'FreeCoin',
    component: <FreeCoin />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/pricing',
    name: 'Pricing',
    title: 'Pricing',
    component: <PricingPage />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/admin/risk',
    name: 'RiskAdmin',
    title: 'Address risk',
    component: <RiskAdmin />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/admin/node-addresses',
    name: 'NodeAddressesAdmin',
    title: 'Node Addresses',
    component: <NodeAddressesAdmin />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
  {
    path: '/admin/support',
    name: 'SupportDesk',
    title: 'Support desk',
    component: <SupportDesk />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: false,
    needLogin: true,
  },
  {
    path: '/admin/ai',
    name: 'AiAdmin',
    title: 'Platform AI',
    component: <AiAdmin />,
    enableSidebar: true,
    enableHomeHeader: true,
    enableHomeFooter: true,
    needLogin: true,
  },
]
