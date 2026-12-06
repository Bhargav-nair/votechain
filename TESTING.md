# Testing documentation

Testing documentation for the VoteChain prototype, as required by the project synopsis:
what was tested, how, the issues observed along the way, and what was deliberately not
verified. The [README](README.md) carries the testing commands and a summary; this
document is the full record.

## How it was tested

Four layers, in order:

1. **Contract unit tests** — `contracts/test/VoteChain.test.ts`, run with Hardhat against
   an in-process chain. Every rule the contract enforces has a test, including the
   invalid paths (wrong phase, unregistered wallet, double vote, bad salt, and so on).
2. **Static checks** — `npm run lint` (`eslint . --max-warnings=0`), `tsc --noEmit` and a
   production `next build` for the frontend; `npm run gas` for a per-function gas table.
3. **Live walkthroughs** — the running app (Hardhat chain + `next dev`) exercised in a
   real browser with seeded elections, page by page, without a wallet extension
   installed, so every wallet gate, notice and empty state was seen in its real state.
4. **Edge-case pass** — bad URLs, non-numeric ids, unknown election ids, pasted garbage
   into every input that accepts text, filters at narrow viewport widths.

## Contract test results

- **100 tests passing, 0 failing.**
- **100 % statement, branch, function and line coverage**
  (`contracts/coverage/`, generated with `npm run coverage` and the `.solcover.js` config).

What the suite covers:

- deployment and role wiring, including that a non-admin cannot create elections;
- `createElection`: limits, `InvalidTimes` for every schedule rule, Open versus Sealed
  reveal handling;
- `addCandidates`: sequential ids, events, the 20-candidate cap, byte limits,
  `EmptyInput`;
- `registerVoters`: batching, silent duplicate skipping, the zero address, the
  200-address cap, self-registration impossible for outsiders;
- `removeVoter`, `updateElectionTimes` and `cancelElection`, all phase-locked;
- Open voting: double votes, unregistered wallets, invalid candidate ids, wrong phase,
  wrong ballot mode, `ElectionNotReady`;
- Sealed commit and reveal: correct counting, wrong salt, wrong candidate, replay by
  another account, double reveal, early reveal, unrevealed ballots never counted;
- `getResults`: single winner, two-way and three-way ties, nobody voted, no candidates,
  `ResultsNotAvailable` outside `Ended`;
- two end-to-end elections run from `Setup` to results, kept independent of each other.

## Acceptance checks (prototype behaviour)

| # | Check | Result | How it was verified |
| - | ----- | ------ | ------------------- |
| 1 | Contract tests pass and coverage targets are met | Pass | 100 tests, 100 % on all four coverage metrics, re-run after every change |
| 2 | Open election end to end; double vote blocked with a friendly message; results after the end | Pass (contract side verified live) | The create → add candidates → register voters sequence and the `AlreadyVoted` revert were exercised against a live chain and decoded by the frontend error layer. The MetaMask-signed click-through itself is listed under "not verified" below |
| 3 | Sealed flow, including reveal from a downloaded receipt | Pass | Full sealed election in the test suite (commit, reveal, wrong-salt rejection); receipt download and upload-and-reveal panels are part of the UI |
| 4 | Unregistered wallet sees it is not eligible and cannot vote | Pass | The ballot controls are disabled with a "Not registered" status strip, and the contract reverts with `NotRegistered` as the backstop |
| 5 | Wrong network banner, no-MetaMask notice, instant account switching | Pass | Verified live on every guarded page; the wallet store subscribes to MetaMask's account and chain events |
| 6 | A visitor without a wallet can browse elections, results and audit | Pass | Verified live: home, election detail, results gating, audit feed, filters and the voter lookup all render and function with no wallet present |
| 7 | Admin controls lock after Setup | Pass | The manage page renders the overview plus a lock notice once voting starts; the contract rejects the same calls with `WrongPhase` regardless of the UI |
| 8 | Sepolia deployment steps documented | Pass | README's "Deploy to Sepolia" section: faucet, `.env` values, deploy, verify, and switching the frontend's chain id and RPC. Not executed (needs faucet ETH) — see "not verified" |

## Observed issues and fixes

Issues found during the edge-case and UI passes, and what was changed:

| # | Issue observed | Fix | Verified after the fix |
| - | -------------- | --- | ---------------------- |
| 1 | The admin area showed "MetaMask is required **to vote**" and stacked two wallet notices | The shared notice now takes an audience (vote/admin); the admin and voter guards show a single notice | Live: /admin and /elections/1/vote each show exactly one notice with the right wording |
| 2 | Election page stacked "Your status · Not connected" on top of the MetaMask notice | The page shows one or the other, and hides the notice on Ended/Cancelled elections | Live |
| 3 | During the Reveal phase of a sealed election, an unconnected visitor saw candidate rows with no explanation | Added a "Voting has closed. Sealed ballots are being revealed…" note | Live on /elections/2 |
| 4 | Disabled candidate rows still had hover styling, so they looked clickable without a wallet | Hover styling only applies when enabled; rows render dimmed and inert | Live: rows do nothing when clicked |
| 5 | The audit "18 of 18" counter wrapped vertically into three lines at narrow widths | `whitespace-nowrap` on the counter | Live at every filter state |
| 6 | The home page's "Browse elections" button often did not scroll (Next `Link` with a bare hash) | Replaced with a native hash anchor | Live: the page lands on the Elections heading |
| 7 | The voting-link box displayed the relative path while copying the absolute URL, and a blocked clipboard failed silently | The box shows the full absolute URL (browser-only value read through `useSyncExternalStore`); a blocked copy raises a toast containing the URL | Live: full URL visible |
| 8 | Home stats skeletons had no `aria-busy` | Added | Static checks pass |
| 9 | The sticky navbar was translucent, so audit rows showed through it while scrolling | Solid background | Live |

Environment-level issues found and resolved during testing:

- **Env-variable naming seam.** The frontend `.env.example` shipped names
  (`NEXT_PUBLIC_DEFAULT_CHAIN_ID`) that the config layer did not read
  (`NEXT_PUBLIC_CHAIN_ID`), so copying the example "worked" by accident of defaults.
  Both env files and every README passage now use the names the code actually reads.
- **File-watcher exhaustion (EMFILE).** On the test machine, `next dev` (Turbopack and
  webpack) and the Hardhat node crashed with `EMFILE: too many open files`. Workarounds
  used for testing: the chain with `CHOKIDAR_USEPOLLING=1`, and the frontend as
  `npm run build && npm run start`, or webpack dev with `WATCHPACK_POLLING=1`. A restart
  clears the watcher exhaustion.

## Not verified, and why

- **MetaMask-signed click-through.** The test browser has no wallet extension, so no
  human has clicked Connect → sign → confirm in MetaMask inside this prototype. What is
  verified: the contract reverts (covered by tests and live chain probes), the frontend
  decodes those reverts into plain sentences, and every no-wallet / wrong-network state
  renders correctly. What is not: the extension's own prompts and post-signature UI
  transitions.
- **Sepolia deployment.** The steps are documented but were not executed: they need
  faucet ETH and a funded deployer. Everything up to the point of spending ETH was
  checked locally against the same deploy script.
- **Hover-only styling.** The test tool cannot hover; the "no hover on disabled rows"
  check rests on the code path plus the click test showing nothing happens.

## Known limitations

See the README's [Limitations](README.md#limitations) section: testnet only, gas in
test ETH, off-chain identity verification, administrator trust, sealed-mode receipt
dependence, and not a certified election system.
