# VoteChain

Decentralized and secure institutional voting. Votes are blockchain transactions, and a Solidity
contract enforces the rules of the election: candidates, voting periods, authorized voters only,
and exactly one ballot per registered wallet per election.

Built for student councils, faculty bodies and co-operatives, where an institution already knows
who its members are. The administrator verifies identity off-chain and registers the approved
wallet addresses; the contract then decides everything else in public.

> **Academic prototype.** VoteChain is not a certified election system. It runs on a local Hardhat
> chain and on the Sepolia testnet only. Read [Limitations](#limitations) before drawing any
> conclusion from it.

## Contents

- [Features](#features)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Prerequisites](#prerequisites)
- [Run it locally](#run-it-locally)
- [Try the flows](#try-the-flows)
- [Troubleshooting](#troubleshooting)
- [Deploy to Sepolia](#deploy-to-sepolia)
- [Contract reference](#contract-reference)
- [Security and privacy model](#security-and-privacy-model)
- [Testing](#testing)
- [Limitations](#limitations)
- [Future work](#future-work)

## Features

**Two ballot modes.**

- **Open**: `vote(electionId, candidateId)` names the candidate directly. Choices and running
  tallies are public on-chain for the whole voting window. Maximum transparency, no ballot
  secrecy.
- **Sealed**: commit-reveal. During voting the voter sends only
  `keccak256(abi.encode(electionId, candidateId, salt, voter))`, so no tally moves and no choice
  is readable. After voting closes each voter reveals their ballot with the candidate id and salt
  from their downloaded receipt. Ballots that are never revealed are never counted.

**Rules the contract enforces, not the frontend.**

- `ELECTION_ADMIN_ROLE` to create an election; the creator or a `DEFAULT_ADMIN_ROLE` holder to
  manage it.
- Candidate lists, voter rolls and schedules can only change while the election is in `Setup`.
  Once voting opens the election is frozen.
- One ballot per registered address per election, tracked per election rather than globally.
- A minimum voting window and reveal window, byte limits on every string, and a hard cap of 20
  candidates and 200 addresses per registration call.
- Fifteen named custom errors (`NotAuthorized`, `WrongPhase`, `AlreadyVoted`, `NotRegistered`,
  `InvalidCommitment`, …) so the UI can explain a rejected transaction in a sentence.

**A frontend you can audit without a wallet.** Elections, candidates, live tallies, final results
and the full event log are readable by anyone over a plain JSON-RPC endpoint. MetaMask is only
needed to sign.

**Admin tooling.**

- A five-step create wizard with byte counters, a timezone-aware schedule, CSV voter import, and
  a review step that counts the transactions before you sign any of them.
- Per-election management: add candidates up to the remaining slots, paste or upload voters in
  batches of 200, search and remove addresses from the roll, reschedule, and cancel with a typed
  confirmation.
- A public audit page with an event feed, filters, pagination, and a "check a voter" lookup.

## Architecture

```mermaid
flowchart TB
    subgraph Browser["Browser"]
        UI["Next.js 16 App Router<br/>React 19 · Tailwind 4"]
        Read["Read hooks<br/>useElections · useElection · useCandidates<br/>useResults · useVoterStatus · useActivity"]
        Write["Write path<br/>useTransaction · wizard sequencer"]
        Wallet["MetaMask<br/>window.ethereum"]
    end

    subgraph Chain["EVM chain · Hardhat 31337 or Sepolia 11155111"]
        Contract["VoteChain.sol<br/>AccessControl · phases · voter roll<br/>open votes · commit-reveal"]
        Logs[("Event log<br/>9 event types")]
    end

    subgraph Build["contracts/ Hardhat project"]
        Deploy["scripts/deploy.ts"]
        Seed["scripts/seed.ts"]
        Tests["test/VoteChain.test.ts<br/>100 tests"]
        Artifacts["artifacts/VoteChain.json"]
    end

    UI --> Read
    UI --> Write
    Read -- "JsonRpcProvider (read-only)" --> Contract
    Read -- "eth_getLogs, 5 000-block windows" --> Logs
    Write --> Wallet
    Wallet -- "signed transactions" --> Contract
    Contract --> Logs

    Tests --> Contract
    Deploy --> Contract
    Deploy -- "writes abi + addresses" --> Generated["frontend/src/contracts/<br/>VoteChain.json · addresses.json"]
    Generated --> UI
    Seed -- "demo elections" --> Contract
```

Request flow for a vote: the page reads `getVoterStatus` and `getPhase` over the read-only provider,
the voter signs `vote` or `commitVote` in MetaMask, the wallet broadcasts it, the UI waits for one
confirmation, and every polled hook refreshes on the next tick. Nothing is trusted locally: the
contract re-checks the phase, the roll and the one-ballot rule on-chain.

## Tech stack

| Layer | Choice |
| --- | --- |
| Contracts | Solidity 0.8.24, Hardhat 2, OpenZeppelin Contracts 5 (`AccessControl`) |
| Contract tests | Hardhat + Mocha + Chai, TypeChain (ethers v6), solidity-coverage |
| Chain access | ethers v6: `JsonRpcProvider` for reads, `BrowserProvider` for signing |
| Frontend | Next.js 16 App Router, React 19, TypeScript strict, Tailwind CSS 4 |
| Wallet | MetaMask via `window.ethereum` (EIP-1193) |
| Backend | None. No database, no API routes, no server-side secrets |

## Prerequisites

- **Node.js LTS** (the frontend requires Node 20.9 or newer; Node 22 LTS is a good choice) and npm.
- **MetaMask** browser extension.
- Git is optional; nothing here needs it.

Check the versions:

```bash
node --version   # v20.9.0 or newer
npm --version
```

## Run it locally

The repository has two projects side by side:

```
votechain/
├── contracts/     Hardhat project (contract, tests, deploy + seed scripts)
├── frontend/      Next.js app
└── README.md
```

You will use **three terminals**. Terminal 1 runs the chain, terminal 2 deploys and seeds,
terminal 3 runs the app.

### 1. Install the contract dependencies

```bash
cd contracts
npm install
```

### 2. Start the local chain (terminal 1)

```bash
npm run node
```

This runs `npx hardhat node` on `http://127.0.0.1:8545` with chainId `31337` and prints twenty
funded test accounts. **Leave it running.** Every block and every election lives only in that
process, so restarting it wipes the chain.

### 3. Deploy and seed (terminal 2)

```bash
cd contracts
npm run deploy:local    # writes the ABI and address into ../frontend/src/contracts/
npm run seed:local      # two demo elections, 3 candidates each, voters = accounts 1..5
```

`deploy.ts` writes `frontend/src/contracts/VoteChain.json` (`{ "abi": [...] }`) and merges the new
address into `frontend/src/contracts/addresses.json`, keeping other chains intact:

```json
{ "31337": { "address": "0x…", "deployBlock": 8 } }
```

The seed script deliberately does **not** move the chain clock. Both demo elections open 120
seconds after seeding, one runs 30 minutes (Open), the other 15 minutes (Sealed) with a 15-minute
reveal window. Wait for the countdown rather than expecting a live election immediately.

### 4. Import the Hardhat accounts into MetaMask

`npx hardhat node` prints a mnemonic and twenty private keys. The demo data expects:

| Account | Role | Address |
| --- | --- | --- |
| 0 | Deployer: `DEFAULT_ADMIN_ROLE` + `ELECTION_ADMIN_ROLE` | `0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266` |
| 1–5 | Registered voters in both demo elections | `0x70997970…dc79C8` … `0x9965507D…1B0A4dc` |

Their private keys are printed by `npm run node`, in order. For reference, account 0 is:

```
0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
```

> **Warning.** These keys are public, derived from the standard Hardhat mnemonic
> `test test test test test test test test test test test junk`. They are for local development
> only. **Never send real funds to these addresses and never use them on mainnet or on Sepolia
> with anything you care about.** Anyone who knows the mnemonic controls them.

In MetaMask: **account menu → Add account or hardware wallet → Import account**, paste the key,
repeat for accounts 1 to 5. Give them names like `Admin`, `Voter 1`, …, `Voter 5`; you will switch
between them constantly.

### 5. Add the local network to MetaMask

**Settings → Networks → Add a network → Add a network manually**:

| Field | Value |
| --- | --- |
| Network name | `Hardhat Local` |
| RPC URL | `http://127.0.0.1:8545` |
| Chain ID | `31337` |
| Currency symbol | `ETH` |
| Block explorer | leave empty |

The app also offers **Switch to Hardhat Local** in the amber banner, which calls
`wallet_switchEthereumChain` and adds the chain for you if MetaMask does not know it yet.

### 6. Install and start the frontend (terminal 3)

```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

Open <http://localhost:3000>.

`frontend/.env.example` already points at the local chain:

```bash
NEXT_PUBLIC_CHAIN_ID=31337
NEXT_PUBLIC_RPC_URL=http://127.0.0.1:8545
```

`NEXT_PUBLIC_CHAIN_ID` also selects which entry of `src/contracts/addresses.json` the app reads, so
leave it as it is until you move to Sepolia; see [Deploy to Sepolia](#deploy-to-sepolia).

### 7. Run the checks (optional)

```bash
cd contracts  && npm test          # 100 contract tests
cd frontend   && npm run lint      # ESLint, zero warnings allowed
cd frontend   && npm run build     # production build + type check
```

## Try the flows

**Create an election.** Connect MetaMask as account 0, open **Admin → Create election**, and fill
in the five steps. The wizard signs `createElection`, then `addCandidates`, then one
`registerVoters` per 200 addresses. It reads the new election id from the `ElectionCreated` event in
the receipt, never from `electionCount`, so a concurrent creation cannot redirect it to the wrong
election. If a step fails, the earlier ones are not re-sent.

**Vote (Open).** Switch to account 1, open the open election while it is in `Voting`, pick a
candidate and confirm. Vote once more with the same wallet: the contract reverts with
`AlreadyVoted` and the UI shows "This wallet has already voted in this election."

**Send a voting link.** Each election has a dedicated ballot page at `/elections/[id]/vote`, linked
from the election page as **Voting page** and copyable as a link from that page. The link is a
shortcut, not a credential: it opens the ballot without the surrounding detail, and the contract
still accepts a vote only from a wallet on the approved voter list. Anyone else who opens the link
sees "Not on the voter list" and cannot vote.

**Vote (Sealed).** Switch to account 2 in the sealed election, choose a candidate and commit. The
panel writes a receipt to `localStorage` **and** offers it as a download — keep that file. When the
phase changes to `Reveal`, either the stored receipt or the downloaded file can be uploaded to
reveal, and only then does the tally move.

**Check eligibility.** Switch to account 6 or 7 (not on the roll): the election page shows
**Not registered** and the voting controls stay disabled.

**Browse without a wallet.** Open a private window with MetaMask absent or locked. Elections,
results and the audit page all work; only signing is unavailable.

## Troubleshooting

**Nonce errors after restarting the Hardhat node.** A restarted chain forgets the transactions
MetaMask still remembers, so every new transaction is queued behind a nonce that no longer exists.
In MetaMask open **Settings → Advanced → Clear activity tab data** for the affected account, then
retry. Re-deploy afterwards, because the old contract address is gone:

```bash
cd contracts && npm run deploy:local && npm run seed:local
```

**"VoteChain is not deployed on this network yet".** `frontend/src/contracts/addresses.json` has no
entry for the chain you are reading from, or the ABI is empty. Re-run the deploy step; the app reads
these two generated files at build time.

**Wrong network banner.** MetaMask is on a chain other than 31337 (or the Sepolia id you
configured). Browsing still works, transactions do not. Use the banner button or switch the network
in MetaMask.

**`npm run seed:local` fails.** It is local-only and refuses any chain other than `31337`. It also
requires `addresses.json` to already contain a `31337` entry, so run `npm run deploy:local` first.

**Port 8545 or 3000 already in use.** Stop the process holding the port, or start the frontend on
another port (`npm run dev -- -p 3001`).

**Nothing loads and the console shows a network error.** The frontend reads from
`NEXT_PUBLIC_RPC_URL`; check that `npm run node` is still running and that the URL matches.

**A transaction hangs at "Pending confirmation".** On a local chain this usually means the node was
restarted mid-flight. Clear the account activity as above and retry.

## Deploy to Sepolia

Sepolia is the public testnet the frontend is wired for (chainId `11155111`). Everything below is
free except your time.

1. **Get test ETH.** Copy the deploying account's address and request Sepolia ETH from a faucet
   (for example `https://sepoliafaucet.com` or the Alchemy Sepolia faucet). One deploy plus a
   couple of elections costs well under 0.01 ETH.

2. **Configure the contract project.** Copy `contracts/.env.example` to `contracts/.env` and fill in
   three values:

   ```bash
   SEPOLIA_RPC_URL=https://eth-sepolia.g.alchemy.com/v2/your-api-key
   DEPLOYER_PRIVATE_KEY=0x…       # a fresh testnet-only key, never a key that holds value
   ETHERSCAN_API_KEY=your-etherscan-api-key
   ```

   Hardhat only registers the `sepolia` network when both the RPC URL and the private key are
   present, so local commands keep working without a `.env`.

3. **Deploy.**

   ```bash
   cd contracts
   npm run deploy:sepolia
   ```

   The script waits for five confirmations and merges the address into
   `frontend/src/contracts/addresses.json` under the `11155111` key, next to the local entry:

   ```json
   {
     "31337":    { "address": "0x…", "deployBlock": 8 },
     "11155111": { "address": "0x…", "deployBlock": 6543210 }
   }
   ```

4. **Verify on Etherscan.**

   ```bash
   npm run verify:sepolia
   ```

   The script picks the address from `CONTRACT_ADDRESS` or from `addresses.json` for the active
   chain, and treats "already verified" as success.

5. **Point the frontend at Sepolia.** In `frontend/.env.local`:

   ```bash
   NEXT_PUBLIC_CHAIN_ID=11155111
   NEXT_PUBLIC_RPC_URL=YOUR_SEPOLIA_RPC_URL
   ```

   `NEXT_PUBLIC_RPC_URL` overrides the built-in public Sepolia fallback. `NEXT_PUBLIC_CHAIN_ID`
   controls which entry of `addresses.json` the app reads. Restart `npm run dev` afterwards: `NEXT_PUBLIC_*`
   values are inlined at build time.

6. **Vote on Sepolia.** Add the Sepolia network in MetaMask, fund the voter accounts from a faucet,
   and register their addresses through the admin UI as usual.

## Contract reference

`contracts/contracts/VoteChain.sol`, contract `VoteChain`, `pragma solidity ^0.8.24`, inherits
`AccessControl`.

**Roles.** `DEFAULT_ADMIN_ROLE` (the deployer, can grant roles and manage any election) and
`ELECTION_ADMIN_ROLE = keccak256("ELECTION_ADMIN_ROLE")` (the deployer also receives it; required
to create elections).

**Write functions**

| Function | Who / when | Notes |
| --- | --- | --- |
| `createElection(title, description, startTime, endTime, revealEndTime, ballotMode)` | `ELECTION_ADMIN_ROLE` | Open ballots must pass `revealEndTime = 0`. Returns the new id through the `ElectionCreated` event. |
| `addCandidates(electionId, names[], infos[])` | Creator or Default Admin, `Setup` | Appends up to the 20-candidate cap; ids are sequential from 1. |
| `registerVoters(electionId, voters[])` | Creator or Default Admin, `Setup` | Up to 200 addresses per call. Duplicates are skipped silently: no event, no count change. |
| `removeVoter(electionId, voter)` | Creator or Default Admin, `Setup` | Reverts `NotRegistered` if the address is not on the roll. |
| `updateElectionTimes(electionId, startTime, endTime, revealEndTime)` | Creator or Default Admin, `Setup` | Same validation as creation. |
| `cancelElection(electionId)` | Creator or Default Admin, `Setup` | Permanent. The phase becomes `Cancelled`, results stay unavailable. |
| `vote(electionId, candidateId)` | Registered voter, `Voting`, Open | Updates the tally immediately and emits `VoteCast` with the choice. |
| `commitVote(electionId, commitment)` | Registered voter, `Voting`, Sealed | Stores the hash only; `totalCommits` increments, the tally does not. |
| `revealVote(electionId, candidateId, salt)` | Registered voter, `Reveal`, Sealed | Recomputes the commitment; counts the ballot on success. |

**View functions**

| Function | Returns |
| --- | --- |
| `electionCount()` | Number of elections. Valid ids are `1…count`. |
| `getElection(electionId)` | The full `Election` struct. Reverts `InvalidElection` when unknown. |
| `getCandidates(electionId)` | `Candidate[]` ordered by id. Live counts for Open elections. |
| `getPhase(electionId)` | `Setup`, `Voting`, `Reveal`, `Ended` or `Cancelled`, from `block.timestamp`. |
| `isVoterRegistered(electionId, voter)` | Whether the address is on that election's roll. |
| `getVoterStatus(electionId, voter)` | `(registered, voted, revealed)`; `voted` means voted (Open) or committed (Sealed). |
| `getResults(electionId)` | `(candidateIds, voteCounts, winnerIds)`; all ties are returned. `Ended` only. |

**Events.** `ElectionCreated`, `CandidateAdded`, `VoterRegistered`, `VoterRemoved`,
`ElectionUpdated`, `ElectionCancelled`, `VoteCast`, `VoteCommitted`, `VoteRevealed`. `electionId`
is the first indexed topic on every one, which is what the audit page's election filter uses.

**Commitment formula**, identical in the contract and the frontend:

```solidity
commitment = keccak256(abi.encode(uint256 electionId, uint256 candidateId, bytes32 salt, address voter))
```

```ts
ethers.keccak256(
  ethers.AbiCoder.defaultAbiCoder().encode(
    ['uint256', 'uint256', 'bytes32', 'address'],
    [electionId, candidateId, salt, voter],
  ),
);
```

Binding the voter address stops a commitment being replayed by another account; binding the
election id stops cross-election replay.

**Limits.** 20 candidates per election, 200 addresses per `registerVoters` call, 100 bytes for a
title, 500 for a description, 64 for a candidate name, 200 for candidate details, a minimum voting
window of 300 seconds and a minimum reveal window of 300 seconds. Every violation reverts with
`LimitExceeded` or `InvalidTimes`.

## Security and privacy model

**What the contract guarantees**

- Only an address on the roll of that specific election can vote or commit, checked from storage
  rather than from anything the client claims.
- Exactly one ballot per address per election (`_hasVoted`), and at most one reveal (`_hasRevealed`).
- Voting needs at least two candidates (`ElectionNotReady`), so an election cannot start with a
  predetermined single option.
- Every rule change is phase-locked: outside `Setup`, `addCandidates`, `registerVoters`,
  `removeVoter`, `updateElectionTimes` and `cancelElection` all revert with `WrongPhase`.
- Management is limited to the election creator or a `DEFAULT_ADMIN_ROLE` holder.
- No payable functions, no external calls, no delegatecall, no `tx.origin`, and no loop over
  unbounded user input: every array and string is capped before it is stored or iterated.

**What it does not guarantee**

- **Pseudonymity, not anonymity.** An address is a stable identifier. Sealed mode hides the choice
  until the reveal, but a revealed ballot is permanently linked to the revealing wallet, and anyone
  who can map a wallet to a person can follow that person through every election.
- **Administrator trust.** The role holder decides who is on the roll. They cannot vote on someone
  else's behalf or alter a ballot, but they can enrol the wrong people, and a Default Admin can
  cancel any election.
- **No coercion resistance.** A voter can prove how they voted after the reveal, and can be
  pressured before it. Institutional elections that need this property need a different design.
- **Miner-influenced time.** Phase transitions come from `block.timestamp`, which a block producer
  can nudge within seconds.
- **One person, several wallets.** The contract has no notion of a person. Identity deduplication
  is the off-chain administrator's job.

**Frontend hygiene.** No secrets are shipped: `NEXT_PUBLIC_*` values are a chain id and public RPC
URLs only, and every write is signed in MetaMask. Transaction failures are decoded from the
contract's custom errors rather than shown as raw RPC output.

## Testing

Full testing documentation — what was tested, how, observed issues and fixes, and what
was deliberately not verified — lives in [TESTING.md](TESTING.md).

```bash
cd contracts
npm test              # 100 passing
npm run coverage      # solidity-coverage report in contracts/coverage/
npm run gas           # gas table per function
```

The suite (`contracts/test/VoteChain.test.ts`) covers, with 100 tests:

- deployment and role wiring, including that a non-admin cannot create elections;
- `createElection`: limits, `InvalidTimes` for every schedule rule, Open versus Sealed reveal
  handling;
- `addCandidates`: sequential ids, events, the 20-candidate cap, byte limits, `EmptyInput`;
- `registerVoters`: batching, silent duplicate skipping, the zero address, the 200-address cap,
  and self-registration being impossible for outsiders;
- `removeVoter`, `updateElectionTimes` and `cancelElection`, all phase-locked;
- Open voting: double votes, unregistered wallets, invalid candidate ids, wrong phase, wrong mode,
  `ElectionNotReady`;
- Sealed commit and reveal: correct counting, wrong salt, wrong candidate, replay by another
  account, double reveal, early reveal, unrevealed ballots never counted;
- `getResults`: single winner, two-way and three-way ties, nobody voted, no candidates, and
  `ResultsNotAvailable` outside `Ended`;
- two end-to-end elections run from `Setup` to results, kept independent.

Frontend checks:

```bash
cd frontend
npm run lint          # eslint --max-warnings=0
npm run build         # production build, which also type-checks
npm run typecheck     # tsc --noEmit
```

## Limitations

- **Testnet only.** Local Hardhat chain and Sepolia. No mainnet deployment, no third-party audit.
- **Gas.** Every action is a transaction: creating an election, adding candidates, registering
  voters, voting, revealing. On Sepolia that means test ETH from a faucet.
- **Identity is off-chain.** The administrator verifies who a wallet belongs to, and the contract
  trusts that decision completely.
- **Administrator trust.** The voter roll and the power to cancel rest with the admin role.
- **Sealed mode needs a receipt.** Lose the salt and the ballot can never be revealed, so it is
  never counted. The UI stores the receipt in `localStorage` and offers a download for this reason.
- **Not a certified election system.** It exists to demonstrate an approach, not to run a binding
  ballot.

## Future work

- **Semaphore zero-knowledge anonymity.** Membership proofs would let a registered member vote
  without revealing which member they are, closing the pseudonymity gap that commit-reveal leaves
  open.
- **Gasless meta-transactions.** An EIP-2771 forwarder would let the institution sponsor voting, so
  a voter never needs test ETH.
- **Merkle-root allowlists.** Store one root per election instead of hundreds of mapping entries,
  and let voters prove eligibility with a proof.
- **Multi-signature administration.** Move `DEFAULT_ADMIN_ROLE` to a multisig or timelock to remove
  the single-key trust assumption.
- **Encrypted ballots with threshold decryption.** Keep every ballot sealed until a quorum of
  key-holders releases the tally, instead of relying on voters to reveal voluntarily.

## Repository map

| Path | What it is |
| --- | --- |
| `contracts/contracts/VoteChain.sol` | The contract. |
| `contracts/test/VoteChain.test.ts` | The 100-test suite. |
| `contracts/scripts/deploy.ts` | Deploys and writes the generated frontend files. |
| `contracts/scripts/seed.ts` | Local demo elections (chainId 31337 only). |
| `contracts/scripts/verify.ts` | Etherscan verification. |
| `contracts/README.md` | Contract-level notes. |
| `frontend/src/app/` | Routes: elections, the voter's ballot page (`/elections/[id]/vote`), results, audit, about, and the admin area. |
| `frontend/src/components/` | UI primitives, election, admin and audit components. |
| `frontend/src/hooks/` | Polled read hooks, transaction hooks, activity feed, voter roll. |
| `frontend/src/lib/` | Config, formatting, schedule rules, voter import, web3 helpers. |
| `frontend/src/contracts/` | Generated: `VoteChain.json` (ABI) and `addresses.json`. Never edited by hand. |
| `frontend/README.md` | Frontend-level notes. |
