# Heir ($HEIR)

Wills on **Elysium mainnet** (chain 99901). A will holds HYPE and tokens (Montra coins or any other) for the heirs you
name, each with a share. You check in now and then. If you ever stop, and a full check-in period passes, your heirs can
claim their shares. Until then the will is entirely yours: add to it, take from it, change heirs or close it any time.

| Folder | What's in it |
|---|---|
| `contracts/` | Foundry: `Heir`, `HeirFeeVault`, tests (incl. a fuzz test and a fork test on $ROOM), deploy and verify scripts |
| `web/` | Next.js site: make a will (heirs as 0x… or name.ely), your wills with one-click check-in, wills left to you, each will's page (add, take out, heirs, period, close, claim), any wallet's wills, docs |
| `brand/` | Token image, X profile picture and banner |

## The contract

- **Make.** `create(heirs, shares, period, label)` (payable: HYPE to put in now): 1 to 10 heirs, shares in basis
  points adding up to 10000, a check-in period of 7 days to 2 years, and an optional public name (40 bytes). The owner
  can't name themselves.
- **Check in.** `checkIn(ids)` resets the countdown on each will. Every other owner action also counts as a check-in:
  `deposit(id)` (payable), `depositToken(id, token, amount)` (approve first; counts what arrived; up to 20 tokens),
  `withdraw(id, asset, amount)` (HYPE is `address(0)`), `setHeirs`, `setPeriod`, `setLabel`, and `close(id)`, which
  sends everything back and ends the will.
- **Due.** Once `lastSeen + period` has passed, the will is due. The owner can still check in and keep full control
  until an heir claims.
- **Claim.** `claim(id, assets)`: an heir claims their share of each listed asset. The first claim opens the will and
  freezes what it holds; after that the owner can't change anything. Each heir claims each asset once, and the last to
  claim an asset gets what's left of it, so no rounding dust stays behind. Claiming assets separately means one token
  that can't move doesn't block the rest.
- **Fees.** `feeBps` (1% at launch, capped at 3%) is fixed per will when it's made and taken only from HYPE paid to
  heirs; it goes to the fee vault. Making a will, deposits, check-ins, withdrawals, closing and tokens are never charged.
- **Reading.** `getWill(s)`, `willCount`, `willsOf`, `heirOf`, `isDue`, `dueAt`, `dueTo` (what an heir would get per
  asset after the fee), `shareOf`, `claimed`; events `Created`, `HeirsSet`, `PeriodSet`, `LabelSet`, `CheckedIn`,
  `Deposited`, `Withdrawn`, `Closed`, `Opened`, `Claimed`.
- **Owner:** can change only the fee for wills made later. It can't touch what any will holds.

## Tests

```bash
cd contracts && npm install && forge test        # 9 tests incl. a fuzz test: any split, any order of claims, everything adds up
ELYSIUM_RPC_URL=https://rpc.elysium.kinetiq.xyz forge test --match-contract HeirFork -vv   # real $ROOM
cd ../web && npm install && npm run typecheck && npm run build
```

On the fork, a will held 2 HYPE and 10M $ROOM for two heirs at 60/40 with a 90-day period. The owner checked in at day
60; 90 days later the heirs claimed 6M and 4M $ROOM and 1.188 and 0.792 HYPE, the vault got 1% of the HYPE, and the
contract was left empty.

The site was also tested end to end on a fork with browser wallets:
- the owner made a will (two heirs at 60/40, 30 days, 2 HYPE), added 10M $ROOM (approve, then add), took 0.5 HYPE out
  and checked in;
- an heir saw it under Left to you with their share and no claim button yet; 31 days later they claimed (opening the
  will) and got 6M $ROOM and 0.891 HYPE; the second heir claimed the rest, leaving the contract empty, and the owner's
  page showed the will as opened and locked;
- the owner made a second will and closed it, getting everything back;
- no page errors, and no horizontal overflow on a phone.

## Launch runbook

1. **Deploy** from a fresh wallet: `forge script script/Deploy.s.sol --rpc-url https://rpc.elysium.kinetiq.xyz --broadcast --account <keystore>`.
   Optional env: `OWNER`, `TREASURY`, `FEE_BPS`.
2. **Verify**: `OWNER=0x… ./script/verify.sh <vault> <heir>`.
3. **Fill in `web/src/config/site.ts`** (`heir`, `feeVault`, `deployBlock`) and put the site on Vercel (root `web`).
4. **Before launching $HEIR**: `python3 tools/launch-check.py bots` from the Flip repo; afterwards its `report` command.
5. **After $HEIR launches**: set `addresses.token`.
