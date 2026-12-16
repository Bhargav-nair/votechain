# VoteChain: Contracts

Hardhat 2.x (TypeScript) workspace for `VoteChain.sol`, the Solidity contract behind the VoteChain decentralized institutional voting prototype.

Stack: Solidity 0.8.24, OpenZeppelin Contracts v5 (`AccessControl`), ethers v6, `@nomicfoundation/hardhat-toolbox`, solidity-coverage.

> Academic prototype. Not a certified election system. Identity verification happens off-chain; an election admin registers the approved wallet addresses on-chain.

---

## Quick start

```
cd contracts
npm install
cp .env.example .env     # only needed for Sepolia
npm run compile
npm test
```

Local end-to-end run (three terminals):

```
npm run node          # terminal 1: Hardhat node on http://127.0.0.1:8545, chainId 31337
npm run deploy:local  # terminal 2: deploys and writes the two generated files
npm run seed:local    # terminal 2: creates two demo elections, both starting in 120s
cd ../frontend && npm run dev   # terminal 3
```

## Commands

| Command                  | What it does                                                          |
|--------------------------|-----------------------------------------------------------------------|
| `npm run compile`        | Compiles with optimizer on (200 runs) and regenerates TypeChain types |
| `npm test`               | Runs `test/VoteChain.test.ts` on the in-process Hardhat network       |
| `npm run coverage`       | Runs solidity-coverage and writes `coverage/index.html`               |
| `npm run gas`            | Runs the tests with `REPORT_GAS=true` and prints the gas table        |
| `npm run node`           | Starts a local node (chainId 31337) with 20 funded accounts           |
| `npm run deploy:local`   | Deploys to `localhost` and writes the generated frontend files        |
| `npm run seed:local`     | Creates demo elections. Local only; errors on any other chain         |
| `npm run deploy:sepolia` | Deploys to Sepolia, waits 5 confirmations, merges `addresses.json`    |
| `npm run verify:sepolia` | Verifies the Sepolia deployment on Etherscan                          |
| `npm run clean`          | Clears `artifacts` and `cache`                                        |

`npm run seed:local` never calls `evm_increaseTime`. Moving the node clock ahead of the wall clock makes browser countdowns wrong, so the demo elections open in real time, 120 seconds after seeding.

## Generated files (read by the frontend)

`scripts/deploy.ts` writes, creating the folder if missing:

| Path                                    | Shape                                                                                                               |
|-----------------------------------------|------------------------------------------------|
| `frontend/src/contracts/VoteChain.json` | `{ "abi": [ ... ] }`                                                                                                |
| `frontend/src/contracts/addresses.json` | `{ "31337": { "address": "0x...", "deployBlock": 0 }, "11155111": { "address": "0x...", "deployBlock": 1234567 } }` |

`addresses.json` is merged, not overwritten: deploying to Sepolia keeps the local entry and vice versa. `deployBlock` is the receipt block number, so the frontend can start event queries there instead of block 0.

## Environment variables

| Variable               | Used by              | Required          |
|------------------------|----------------------|-------------------|
| `SEPOLIA_RPC_URL`      | `sepolia` network    | Sepolia only      |
| `DEPLOYER_PRIVATE_KEY` | `sepolia` network    | Sepolia only      |
| `ETHERSCAN_API_KEY`    | `verify:sepolia`     | Verification only |
| `REPORT_GAS`           | gas reporter         | No                |
| `CONTRACT_ADDRESS`     | `verify.ts` override | No                |

The `sepolia` network is registered only when `SEPOLIA_RPC_URL` and `DEPLOYER_PRIVATE_KEY` both exist, so local commands work with no `.env` at all.

## Networks

| Network     | chainId  | RPC                     |
|-------------|----------|-------------------------|
| `hardhat`   | 31337    | in-process              |
| `localhost` | 31337    | `http://127.0.0.1:8545` |
| `sepolia`   | 11155111 | `SEPOLIA_RPC_URL`       |

---

## Contract API

### Roles

| Role                  | Holder at deploy | Powers                                             |
|-----------------------|------------------|----------------------------------------------------|
| `DEFAULT_ADMIN_ROLE`  | deployer         | Grants/revokes roles; may administer any election  |
| `ELECTION_ADMIN_ROLE` | deployer         | Creates elections; administers the ones it created |

`ELECTION_ADMIN_ROLE = keccak256("ELECTION_ADMIN_ROLE")`.

### Enums

`BallotMode { Open = 0, Sealed = 1 }` · `Phase { Setup = 0, Voting = 1, Reveal = 2, Ended = 3, Cancelled = 4 }`

Phase is derived from `block.timestamp`: Cancelled if cancelled, Setup before `startTime`, Voting before `endTime`, Reveal before `revealEndTime` (Sealed only), otherwise Ended.

### Write functions

| Function                                                                            | Who                      | Phase  | Notes                                                                   |
|----------------|--------------------------|--------|----|
| `createElection(title, description, startTime, endTime, revealEndTime, ballotMode)` | `ELECTION_ADMIN_ROLE`    | n/a    | Returns the new id (ids start at 1). Open must pass `revealEndTime = 0` |
| `addCandidates(electionId, names[], infos[])`                                       | creator or default admin | Setup  | Ids continue across calls, max 20 per election                          |
| `registerVoters(electionId, voters[])`                                              | creator or default admin | Setup  | Max 200 per call, duplicates skipped silently                           |
| `removeVoter(electionId, voter)`                                                    | creator or default admin | Setup  | Reverts `NotRegistered` if not on the roll                              |
| `updateElectionTimes(electionId, startTime, endTime, revealEndTime)`                | creator or default admin | Setup  | Same time rules as creation                                             |
| `cancelElection(electionId)`                                                        | creator or default admin | Setup  | Permanent                                                               |
| `vote(electionId, candidateId)`                                                     | registered voter         | Voting | Open mode only, one per wallet                                          |
| `commitVote(electionId, commitment)`                                                | registered voter         | Voting | Sealed only, non-zero commitment                                        |
| `revealVote(electionId, candidateId, salt)`                                         | committer                | Reveal | Sealed only, counts the ballot                                          |

Both `vote` and `commitVote` require at least 2 candidates (`ElectionNotReady`).

### View functions

| Function                                                             | Returns                                                                           |
|----------------------------------------------------------------------|--------------|
| `electionCount()`                                                    | Number of elections; valid ids are `1..electionCount()`                           |
| `getElection(id)`                                                    | Full `Election` struct                                                            |
| `getCandidates(id)`                                                  | `Candidate[]`, ordered by id                                                      |
| `getPhase(id)`                                                       | Current `Phase`                                                                   |
| `isVoterRegistered(id, voter)`                                       | `bool`                                                                            |
| `getVoterStatus(id, voter)`                                          | `(registered, voted, revealed)`; `voted` means voted (Open) or committed (Sealed) |
| `getResults(id)`                                                     | `(candidateIds[], voteCounts[], winnerIds[])`, Ended phase only                   |
| `hasRole`, `getRoleAdmin`, `grantRole`, `revokeRole`, `renounceRole` | OpenZeppelin `AccessControl`                                                      |

`getResults` returns every candidate tied at the top in `winnerIds`, and an empty `winnerIds` when no vote was counted.

### Events

| Event                                                                                        | Indexed                     |
|-------------------------|-----------------------------|
| `ElectionCreated(electionId, creator, title, ballotMode, startTime, endTime, revealEndTime)` | `electionId`, `creator`     |
| `CandidateAdded(electionId, candidateId, name)`                                              | `electionId`, `candidateId` |
| `VoterRegistered(electionId, voter)`                                                         | both                        |
| `VoterRemoved(electionId, voter)`                                                            | both                        |
| `ElectionUpdated(electionId, startTime, endTime, revealEndTime)`                             | `electionId`                |
| `ElectionCancelled(electionId)`                                                              | `electionId`                |
| `VoteCast(electionId, voter, candidateId)`                                                   | all three                   |
| `VoteCommitted(electionId, voter, commitment)`                                               | `electionId`, `voter`       |
| `VoteRevealed(electionId, voter, candidateId)`                                               | all three                   |

### Errors

| Error                 | Raised when                                                                       |
|-----------------------|--------------|
| `NotAuthorized`       | Caller lacks `ELECTION_ADMIN_ROLE`, or is neither creator nor default admin       |
| `InvalidElection`     | `electionId` is 0 or greater than `electionCount()`                               |
| `WrongPhase`          | Action does not belong to the current phase (includes Cancelled)                  |
| `NotRegistered`       | Address is not on the roll, or the zero address was supplied                      |
| `AlreadyVoted`        | Wallet already voted (Open) or already committed (Sealed)                         |
| `InvalidCandidate`    | Candidate id is 0 or above `candidateCount`                                       |
| `InvalidTimes`        | Start in the past, window under 300s, Open with a reveal time, Sealed without one |
| `InvalidCommitment`   | Zero commitment, or the reveal does not match the stored hash                     |
| `AlreadyRevealed`     | Ballot already revealed                                                           |
| `NotCommitted`        | Nothing was committed by this wallet                                              |
| `ElectionNotReady`    | Fewer than 2 candidates                                                           |
| `LimitExceeded`       | A size cap was passed (see below)                                                 |
| `ResultsNotAvailable` | `getResults` called before the phase is Ended                                     |
| `WrongBallotMode`     | `vote` on Sealed, or `commitVote`/`revealVote` on Open                            |
| `EmptyInput`          | Empty string, empty array, or mismatched array lengths                            |

### Limits

| Limit                               | Value       |
|-------------------------------------|-------------|
| Candidates per election             | 20          |
| Addresses per `registerVoters` call | 200         |
| Title                               | 100 bytes   |
| Description                         | 500 bytes   |
| Candidate name                      | 64 bytes    |
| Candidate info                      | 200 bytes   |
| Minimum voting window               | 300 seconds |
| Minimum reveal window (Sealed)      | 300 seconds |

---

## Sealed ballots (commit-reveal)

```
commitment = keccak256(abi.encode(uint256 electionId, uint256 candidateId, bytes32 salt, address voter))
```

Frontend (must match byte for byte):

```
ethers.keccak256(
  ethers.AbiCoder.defaultAbiCoder().encode(
    ["uint256", "uint256", "bytes32", "address"],
    [electionId, candidateId, salt, voter]
  )
);
```

The voter address is part of the hash, so a commitment cannot be replayed from another wallet, and the election id is part of it, so it cannot be replayed into another election. The salt must be kept by the voter until the reveal window. The frontend downloads it as a receipt file and does not store it in the browser. A lost salt means a lost ballot, because `totalCommits` counts the commitment but only revealed ballots reach `totalVotes`.

## Privacy model

Open mode is transparent, not secret: candidate `voteCount` is readable on-chain at any moment and `VoteCast` publishes the voter/candidate pair. Only Sealed mode hides choices during voting, and even then every revealed ballot becomes public once the reveal window opens. The voter roll is public in both modes.

## Gas notes

Measured with `npm run gas` on the in-process Hardhat network, optimizer on, 200 runs. Treat the numbers as indicative; string lengths and array sizes move them.

| Operation              | Approximate gas | Driver                                          |
|------------------------|-----------------|-------------------------------------------------|
| Deployment             | ~2.0-2.4M       | AccessControl plus storage layout               |
| `createElection`       | ~230-330k       | Two dynamic strings, 10 storage slots           |
| `addCandidates` (3)    | ~250-350k       | Two strings and two slots per candidate         |
| `registerVoters` (5)   | ~130-170k       | One cold `SSTORE` and one event per new address |
| `registerVoters` (200) | ~4.5-5.0M       | Stays under the 30M block limit by design       |
| `removeVoter`          | ~30-40k         | One `SSTORE` back to false plus one event       |
| `vote`                 | ~75-95k         | Two warm/cold `SSTORE`s plus a 3-topic event    |
| `commitVote`           | ~95-115k        | Stores the 32-byte commitment                   |
| `revealVote`           | ~75-95k         | One `keccak256` plus two `SSTORE`s              |
| `cancelElection`       | ~30-35k         | One `SSTORE`                                    |

Cost control choices: batch registration amortises the per-transaction base cost; the 200-cap keeps a batch inside one block; `getResults` is a `view`, so the two-pass winner scan is free for callers; no array is ever iterated in a state-changing voting function.

## Security notes

- Checks-effects-interactions in every state-changing function.
- No `payable`, no external calls, no `delegatecall`, no `tx.origin`, no assembly.
- Reentrancy is structurally impossible: the contract never calls out.
- All batch inputs are capped, so no unbounded loop can be forced by a caller.
- Custom errors instead of revert strings, which cuts both deploy and revert gas.
- Known trust assumptions: admins control the voter roll, `block.timestamp` can be nudged a few seconds by validators, and nothing here resists voter coercion.

## Test suite

`test/VoteChain.test.ts` uses `loadFixture` and `time.increaseTo` and covers roles, time validation in both modes, Setup-only restrictions, every limit, the Open happy path and its failures, the Sealed commit-reveal path and its failures, unrevealed ballots, cancellation, results availability, single winner, ties and zero-vote elections. Every error path is asserted with `revertedWithCustomError` and every event with `.withArgs(...)`.
