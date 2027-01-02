# CREATE2 deposit contracts — audit scope

## In scope

| Artifact | Path | Notes |
| --- | --- | --- |
| `DepositReceiver.sol` | `contracts/deposit/DepositReceiver.sol` | EIP-1167 clone; `initialize`, `sweepToken`, `sweepNative` |
| `DepositFactory.sol` | `contracts/deposit/DepositFactory.sol` | Tron CREATE2 factory; `predictDeposit`, `deployDeposit`, `setTreasury`; prefix **`0x41`** |
| `DepositFactoryEvm.sol` | `contracts/deposit/DepositFactoryEvm.sol` | EVM CREATE2 factory; same interface; prefix **`0xff`** |
| Bundled Tron bytecode | `src/lib/create2/artifacts/deposit.json` | Must match compiled Tron sources |
| Bundled EVM bytecode | `src/lib/create2/artifacts/deposit-evm.json` | Must match compiled EVM sources |
| Public source copies | `public/contracts/deposit/` | Must stay identical to `contracts/deposit/` |
| Off-chain salt / predict | `src/lib/create2/address.ts` | `keccak256(storeId, orderId)`; Tron prefix **`0x41`** (TIP-26); EVM prefix **`0xff`** |

## Out of scope (application / ops)

- CryptoPayServer escrow state machine, payouts, webhooks, API auth
- Tron Account Permission multisig UX (treasury signing)
- EVM Safe contracts (vendor-audited; CPS calls a merchant Safe)
- Energy / bandwidth funding, Blockscan indexing
- Third-party tokens (USDT TRC20 / ERC20 behavior)

## Trust assumptions

1. **Treasury** is the sole sweeper and the only caller allowed to `setTreasury`.
2. Salt uniqueness is enforced off-chain (`deposit_salt` unique + globally unique `order_id`).
3. There is **no** on-chain pause, timelock, or upgrade proxy — emergency stop is application `payouts_paused`.
4. Counterfactual deposits (pay before `deployDeposit`) are intentional.

## Known invariants for auditors

- `predictDeposit(salt)` address must equal `create2` result (Tron: init hash with `0x41` prefix; EVM: `0xff`).
- `deployDeposit` reverts on address mismatch; idempotent when code already present.
- `sweepToken(token, 0)` sweeps full balance to treasury only; empty balance reverts (`bad amount`).
- Clones cannot be re-initialized.

## Suggested test vectors (Nile / EVM testnet)

1. Predict `(storeId, orderId)` off-chain vs `factory.predictDeposit(salt)` vs explorer address after `deployDeposit`.
2. Pay USDT to counterfactual address → deploy → sweep → treasury balance increases.
3. Second `deployDeposit` same salt is no-op / success without moving funds twice.
4. Non-treasury caller cannot sweep.
5. Multisig Account Permission on treasury can sign `deployDeposit` / `sweepToken` (CPS proposal flow or raw multiSign).

## Deliverables expected from auditor

- Written report (PDF) with severity ratings
- Confirmation of TIP-26 / `0x41` handling on Tron and EIP-1014 / `0xff` handling on EVM
- Confirmation that bundled bytecode hashes match the reviewed sources
- Any recommended mitigations (pause, sweep `to` allowlist, etc.) if accepted into roadmap

## Status

_Pending engagement._ Record firm, date, report URL, and bytecode hashes in `contracts/README.md` and `src/lib/contracts/catalog.ts` when complete. The public page `/security/contracts` reads the catalog.
