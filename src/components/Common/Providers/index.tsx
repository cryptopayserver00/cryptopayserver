import { ReactNode } from 'react'
import SecretPromptDialog from '@/components/Dialog/SecretPromptDialog'
import ThemeSync from '../ThemeSync'
import ErrorBoundary from '../ErrorBoundary'
import Web3Provider from './Web3Provider'

const Providers = ({ children, cookies }: { children: ReactNode; cookies: string | null }) => {
  return (
    <ErrorBoundary>
      <ThemeSync />
      <Web3Provider cookies={cookies}>
        {children}
        <SecretPromptDialog />
      </Web3Provider>
    </ErrorBoundary>
  )
}

export default Providers
