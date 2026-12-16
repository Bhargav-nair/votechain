# VoteChain Frontend

Voter-facing VoteChain app: Next.js (App Router), strict TypeScript, Tailwind CSS, ethers v6 and MetaMask.
Public reads use a read-only JSON-RPC provider, so visitors can browse without a wallet. MetaMask is only
needed to vote.

## Technology

### Frontend

- Next.js 16 App Router
- React 19
- TypeScript strict mode
- Tailwind CSS 4
- ESLint 10 (flat config) and Prettier
- Ethers.js 6
- MetaMask
- No application backend

## Requirements

- Node.js 20.9.0 or newer
- npm
- A running Hardhat node (local) or a Sepolia RPC endpoint
- The Part 1 contracts project (`/contracts`)

## Generated contract files

The repo commits safe placeholders that `contracts/scripts/deploy.ts` overwrites/merges:

- `src/contracts/addresses.json` starts as `{}`
- `src/contracts/VoteChain.json` starts as `{ "abi": [] }`

Until an address for the selected chain AND a non-empty ABI exist, `IS_DEPLOYED` is false and the app
shows `NotDeployedNotice` instead of crashing. Do not paste addresses into the source by hand.

## Local setup

```bash
cd frontend
cp .env.example .env.local
npm install
```

Terminal 1 (local chain):

```bash
cd contracts
npx hardhat node
```

Terminal 2 (deploy; writes ABI and address into this frontend):

```bash
cd contracts
npx hardhat run scripts/deploy.ts --network localhost
```

Terminal 3:

```bash
cd frontend
npm run dev
```

Open http://localhost:3000.

## Sepolia

In `.env.local`:

```
NEXT_PUBLIC_CHAIN_ID=11155111
NEXT_PUBLIC_RPC_URL=https://your-sepolia-rpc-url
```

Deploy Part 1 with its Sepolia network config; the deploy script keeps the local entry and adds Sepolia.

## Verification

### Frontend

```bash
cd frontend
npm install
npm run format:check
npm run lint
npm run typecheck
npm run build
```

The required frontend result is:

- dependency installation completes
- Prettier reports no unformatted files
- ESLint exits with code 0 with zero warnings
- TypeScript exits with code 0
- `next build` exits with code 0
- generated routes include `/admin`, `/audit` and `/about`

## Sealed ballots

The commitment matches the contract:

```
keccak256(abi.encode(uint256 electionId, uint256 candidateId, bytes32 salt, address voter))
```

Before `commitVote` is sent, the app downloads a JSON receipt containing the election id, candidate id,
salt, voter, commitment, chain id and contract address. The salt is never written to browser storage,
so the downloaded file is the only copy. Keep it: votes that are not revealed are not counted.

## Not included here

`/admin`, `/audit` and `/about` (Part 3) and the `/contracts` Hardhat project are not part of this zip.
The navbar links to those routes, which return 404 until they are added.

_Prototype, not a certified election system._
