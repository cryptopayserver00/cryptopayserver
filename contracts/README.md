# Deposit contracts (CREATE2)

Solidity sources for per-invoice deposit sinks used by CryptoPayServer.

| Contract | Role |
| --- | --- |
| `DepositReceiver.sol` | EIP-1167 clone; holds native/TRC20 until treasury sweeps |
| `DepositFactory.sol` | Tron CREATE2 factory (`0x41`); `predictDeposit` / `deployDeposit(salt)` |
| `DepositFactoryEvm.sol` | EVM CREATE2 factory (`0xff`); same interface |

Compiled bytecode for in-app deploy lives at `src/lib/create2/artifacts/deposit.json` (Tron) and `deposit-evm.json` (EVM). Do not deploy the Tron `0x41` factory on EVM, or the EVM `0xff` factory on Tron.

Public copies of the Solidity sources are served from `public/contracts/deposit/` and shown at `/security/contracts`. After editing `contracts/deposit/`, copy the same files into `public/contracts/deposit/`.

## Tron CREATE2 prefix (critical)

TVM CREATE2 uses prefix **`0x41`** (TIP-26). Ethereum uses **`0xff`** (EIP-1014).

`DepositFactory.predictDeposit` and off-chain `predictCreate2DepositAddress` (when `chainId=TRON`) both use **`0x41`**. Using the Ethereum `0xff` formula causes `deployDeposit` to revert with **`address mismatch`** after a successful `create2` to a different address.

Recompile after contract changes:

```bash
solc --optimize --optimize-runs 200 --bin --abi \
  -o /tmp/cps-solc-out --overwrite \
  contracts/deposit/DepositReceiver.sol contracts/deposit/DepositFactory.sol
# then refresh src/lib/create2/artifacts/deposit.json (see repo scripts / prior compile step)
```

After upgrading bytecode, **force-redeploy** Factory + Receiver on Nile/mainnet (Escrow settings → Preview deploy → check Force redeploy). Old `0xff`-predicted invoice addresses cannot be swept by the new factory.

## Trust model

- **Treasury** is the only address that may `sweepToken` / `sweepNative` and rotate treasury via `setTreasury`.
- Clones call `initialize(treasury)` once; re-init reverts.
- `deployDeposit` is idempotent if code already exists at the predicted address.
- There is **no** on-chain pause or upgrade proxy. Operational pause is in CryptoPayServer escrow settings (`payouts_paused`).
- Off-chain salt is `keccak256(abi.encodePacked(uint256 storeId, uint256 orderId))` — see `src/lib/create2/address.ts`.

## Self-review checklist (before mainnet)

- [ ] Implementation address immutable on factory matches deployed `DepositReceiver`
- [ ] Treasury is a multisig / cold-capable account, not a laptop hot key alone
- [ ] `predictDeposit` on-chain matches CPS preview for a sample `(storeId, orderId)` **and** a Nile `deployDeposit` smoke test succeeds
- [ ] Sweep only moves tokens to treasury (no arbitrary `to`)
- [ ] Third-party audit slot: record firm / date / report URL / bytecode hash here and in `src/lib/contracts/catalog.ts` when complete

## External audit

See **[AUDIT_SCOPE.md](./AUDIT_SCOPE.md)** for in/out of scope, invariants, and test vectors.

The public catalog at `/security/contracts` shows the current badge. A **Third-party audited** badge appears only when firm, date, report URL, and bytecode hash are recorded and the hash matches the bundled build.

_Pending engagement._ Record here when complete:

| Field | Value |
| --- | --- |
| Firm | |
| Date | |
| Report URL | |
| Scope commit / bytecode hash | |
| Catalog file | `src/lib/contracts/catalog.ts` |
