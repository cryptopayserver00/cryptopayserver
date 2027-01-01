# Optional native USDC invoice help

For a self-hosted checkout, set `NEXT_PUBLIC_INVOICE_USDC_FUNDING=bitpont` before
`yarn build` or pass it as a Docker build argument. Leave it empty to keep the
default checkout. Changing this option requires rebuilding the app.

On unpaid mainnet Base or Avalanche invoices for the exact native USDC
contract, a customer connected on the invoice network can explicitly check
the invoice and their own wallet balance. Only a verified USDC shortfall
exposes fixed Bitpont preview links; a positive native balance is additionally
required for the native-to-USDC swap choice. The short check expires within
15 seconds and is cleared by new invoice, account, network or tab state.

- Base: review an ETH-to-USDC swap or an Arbitrum-to-Base USDC bridge preview.
- Avalanche: review an AVAX-to-USDC swap or a Base-to-Avalanche USDC bridge
  preview.

Both networks also offer bridge previews from Solana (USDC) and BNB Smart
Chain (Binance-Peg USDC).

The bridge links are indicative previews, not guarantees of executable
routes. Check fresh availability, the minimum received, gas and fees. Users
can choose any funding provider. The balance check uses the wallet network's
read-only RPC; the funding links carry no invoice details or wallet address.
Bitpont and network fees can apply. Fund the payer's own wallet (never send
a swap or bridge directly to the invoice address), reserve gas and wait for
arrival. Check pending payments, return to recheck the balance and invoice,
then pay separately. No funding action or payment is automatically submitted
or retried.
