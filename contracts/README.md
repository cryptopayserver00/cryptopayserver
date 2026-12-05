# Deposit contracts (CREATE2)

Solidity sources for per-invoice deposit sinks used by CryptoPayServer.

| Contract | Role |
| --- | --- |
| `DepositReceiver.sol` | EIP-1167 clone; holds native/TRC20 until treasury sweeps |
| `DepositFactory.sol` | CREATE2 factory; `predictDeposit` / `deployDeposit(salt)` |

Compiled bytecode for in-app Tron deploy lives at `src/lib/create2/artifacts/deposit.json`.

## Trust model

- **Treasury** is the only address that may `sweepToken` / `sweepNative` and rotate treasury via `setTreasury`.
- Clones call `initialize(treasury)` once; re-init reverts.
- `deployDeposit` is idempotent if code already exists at the predicted address.
- There is **no** on-chain pause or upgrade proxy. Operational pause is in CryptoPayServer escrow settings (`payouts_paused`).
- Off-chain salt is `keccak256(abi.encodePacked(uint256 storeId, uint256 orderId))` — see `src/lib/create2/address.ts`.

## Self-review checklist (before mainnet)

- [ ] Implementation address immutable on factory matches deployed `DepositReceiver`
- [ ] Treasury is a multisig / cold-capable account, not a laptop hot key alone
- [ ] `predictDeposit` on-chain matches CPS preview for a sample `(storeId, orderId)`
- [ ] Sweep only moves tokens to treasury (no arbitrary `to`)
- [ ] Third-party audit slot: record firm / date / report URL here when complete

## External audit

_Pending._ Paste auditor name, scope (Factory + Receiver + deploy scripts), and report link after engagement.
