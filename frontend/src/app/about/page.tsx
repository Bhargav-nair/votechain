import type { Metadata } from 'next';
import Link from 'next/link';
import {
  Boxes,
  CalendarClock,
  Eye,
  FileCheck2,
  Fingerprint,
  KeyRound,
  Layers,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
  Vote,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { APP_NAME, CHAIN_NAME, PROTOTYPE_NOTICE } from '@/lib/config';

/**
 * This page is a server component so it can export metadata, and buttonClassName lives in a
 * client module. These mirror its primary and secondary variants.
 */
const PRIMARY_LINK =
  'inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-indigo-700 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 focus-visible:outline-none';
const SECONDARY_LINK =
  'inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-900 shadow-sm transition-colors hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 focus-visible:outline-none';

export const metadata: Metadata = {
  title: 'About',
  description:
    'How VoteChain runs an institutional election on-chain: roles, phases, open and sealed ballots, and what it does not protect against.',
};

const STEPS = [
  {
    icon: Users,
    title: '1. Identity is verified off-chain',
    body: 'An election administrator checks institutional identity by whatever means the body already trusts: a student register, a payroll list, a signed roster. Only the resulting wallet addresses ever reach the chain.',
  },
  {
    icon: CalendarClock,
    title: '2. The election is configured in Setup',
    body: 'A title, a description, a voting window and, for a sealed ballot, a reveal window. Candidates and approved wallets are added while the election is still in Setup. Voting needs at least two candidates.',
  },
  {
    icon: Vote,
    title: '3. Registered wallets vote once',
    body: 'Each approved address sends exactly one transaction. In an open ballot it names the candidate directly; in a sealed ballot it sends a commitment hash and reveals the choice after voting closes.',
  },
  {
    icon: FileCheck2,
    title: '4. Results come from the contract',
    body: 'When the phase reaches Ended, getResults returns every candidate total and every tied winner. Anyone can recompute the tally from the event log, and the audit page does exactly that.',
  },
];

const COMPARISON = [
  {
    label: 'How the choice is submitted',
    open: 'vote(electionId, candidateId) names the candidate',
    sealed: 'commitVote(electionId, keccak256(abi.encode(...))) sends only a hash',
  },
  {
    label: 'Visibility during voting',
    open: 'Choice and running tally are public on-chain',
    sealed: 'Only the commitment hash is public; tallies stay at zero',
  },
  {
    label: 'What must happen after voting closes',
    open: 'Nothing. Results are final at endTime',
    sealed: 'Each voter reveals within the reveal window',
  },
  {
    label: 'Ballots that never reveal',
    open: 'Not possible; every vote is counted immediately',
    sealed: 'Never counted. totalCommits can exceed totalVotes',
  },
  {
    label: 'What a voter has to keep',
    open: 'Nothing beyond their wallet',
    sealed: 'The receipt: candidate id and a random 32-byte salt',
  },
  {
    label: 'Coercion resistance',
    open: 'None: every ballot is visible as it is cast',
    sealed: 'Limited: choices stay hidden until the reveal window',
  },
];

const SECURITY = [
  {
    icon: KeyRound,
    title: 'Two roles, enforced by AccessControl',
    body: 'DEFAULT_ADMIN_ROLE can grant and revoke roles and manage any election. ELECTION_ADMIN_ROLE is the one needed to create elections. Management calls pass only for a Default Admin, or for the election creator who still holds ELECTION_ADMIN_ROLE.',
  },
  {
    icon: Lock,
    title: 'Phase locks on every rule change',
    body: 'addCandidates, registerVoters, removeVoter, updateElectionTimes and cancelElection all revert with WrongPhase outside Setup. Voting and committing need the Voting phase; revealing needs Reveal.',
  },
  {
    icon: Fingerprint,
    title: 'One ballot per registered wallet',
    body: 'The contract stores a _hasVoted flag per election and address, so a second vote or a second commitment reverts with AlreadyVoted. Only addresses registered for that specific election can call vote or commitVote.',
  },
  {
    icon: ShieldAlert,
    title: 'Named errors instead of strings',
    body: 'Fifteen custom errors (NotAuthorized, WrongPhase, AlreadyVoted, LimitExceeded, and so on) give the frontend an exact reason to translate, which is why a blocked double vote reads as a sentence rather than a stack trace.',
  },
  {
    icon: FileCheck2,
    title: 'Limits and no unbounded loops',
    body: '20 candidates, 200 addresses per registration, 100/500/64/200 bytes of text, a 5-minute minimum voting window and a 5-minute minimum reveal window. Every string and array is capped before it is stored or looped over.',
  },
  {
    icon: ShieldCheck,
    title: '100 contract tests',
    body: 'The Hardhat suite covers roles, every phase boundary, both ballot modes, all fifteen custom errors, limits, ties and two end-to-end elections. Run npm test in /contracts to reproduce them.',
  },
];

const LIMITATIONS = [
  'Testnet only. VoteChain runs on a local Hardhat chain and on Sepolia; there is no mainnet deployment and no audit.',
  'Every transaction costs gas. On Sepolia that means test ETH from a faucet; on the local chain the Hardhat accounts already hold it.',
  'The administrator verifies identity off-chain. The contract has no idea whether a registered address belongs to one person, and cannot stop one person holding several approved wallets.',
  'Administrators are trusted for the voter roll. The role holder decides who is on it, and a Default Admin can cancel any election.',
  'Not a certified election system. Chain timestamps are miner-influenced within seconds, coercion resistance is out of scope, and no electoral authority has evaluated this code.',
];

const FUTURE = [
  {
    icon: Fingerprint,
    title: 'Semaphore for zero-knowledge anonymity',
    body: 'Membership proofs let a registered member vote without revealing which member they are, so the choice is never linked to a wallet. This is the change that would make the sealed ballot genuinely anonymous rather than pseudonymous.',
  },
  {
    icon: Sparkles,
    title: 'Gasless meta-transactions',
    body: 'An EIP-2771 trusted forwarder would let the institution pay for voting, removing the "you need test ETH to vote" step that currently sits between a voter and their ballot.',
  },
  {
    icon: Layers,
    title: 'Merkle-root allowlists',
    body: 'Committing a single Merkle root per election instead of hundreds of addresses would make large rolls cheap to register and let voters prove eligibility with a proof rather than a stored mapping.',
  },
  {
    icon: ShieldCheck,
    title: 'Multi-signature administration',
    body: 'Handing DEFAULT_ADMIN_ROLE to a multisig, or a timelock, would remove the single-key trust assumption on cancellation, role grants and the voter roll.',
  },
];

const STACK = [
  ['Contracts', 'Solidity 0.8.24, Hardhat 2, OpenZeppelin Contracts 5 (AccessControl), ethers v6'],
  ['Tests', 'Hardhat + Mocha + Chai, TypeChain bindings, solidity-coverage'],
  ['Frontend', 'Next.js 16 App Router, React 19, TypeScript strict, Tailwind CSS 4, ethers v6'],
  ['UI', 'lucide-react icons, WCAG AA contrast, keyboard-first dialogs'],
  ['Wallet', 'MetaMask through window.ethereum (EIP-1193), chainId 31337 or 11155111'],
  [
    'Backend',
    'None. Every read goes to a JSON-RPC endpoint and every write is signed in the wallet',
  ],
];

export default function AboutPage() {
  return (
    <div className="flex flex-col gap-10">
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="indigo" icon={<ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />}>
            Academic prototype
          </Badge>
          <Badge tone="slate">{CHAIN_NAME}</Badge>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
          How {APP_NAME} works
        </h1>
        <p className="max-w-3xl text-slate-600">
          {APP_NAME} is a voting system for student councils, faculty bodies and co-operatives where
          the rules of the election live in a smart contract rather than in a database. The contract
          decides who may vote, when, and how many times. This page explains what that buys you, and
          what it does not.
        </p>
      </header>

      <section aria-labelledby="how-heading" className="flex flex-col gap-4">
        <h2 id="how-heading" className="text-lg font-semibold text-slate-900">
          How it works
        </h2>
        <ol className="grid gap-4 sm:grid-cols-2">
          {STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <li key={step.title}>
                <Card className="h-full">
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <h3 className="text-base font-semibold text-slate-900">{step.title}</h3>
                      <p className="mt-1 text-sm text-slate-600">{step.body}</p>
                    </div>
                  </div>
                </Card>
              </li>
            );
          })}
        </ol>
      </section>

      <section aria-labelledby="modes-heading" className="flex flex-col gap-4">
        <h2 id="modes-heading" className="text-lg font-semibold text-slate-900">
          Open versus sealed ballots
        </h2>
        <Card padded={false}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <caption className="sr-only">
                Behaviour of open ballots compared with sealed ballots
              </caption>
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th scope="col" className="px-4 py-3 font-medium text-slate-700" />
                  <th scope="col" className="px-4 py-3 font-medium text-slate-700">
                    <span className="inline-flex items-center gap-1.5">
                      <Eye className="h-4 w-4 text-slate-500" aria-hidden="true" />
                      Open ballot
                    </span>
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium text-slate-700">
                    <span className="inline-flex items-center gap-1.5">
                      <Lock className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                      Sealed ballot
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {COMPARISON.map((row) => (
                  <tr key={row.label} className="align-top">
                    <th scope="row" className="px-4 py-3 font-medium text-slate-900">
                      {row.label}
                    </th>
                    <td className="px-4 py-3 text-slate-600">{row.open}</td>
                    <td className="px-4 py-3 text-slate-600">{row.sealed}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <p className="text-sm text-slate-600">
          A sealed ballot hides the choice during voting, not afterwards. Once a voter reveals, that
          vote is permanently linked on-chain to the wallet that cast it.
        </p>
      </section>

      <section aria-labelledby="privacy-heading" className="flex flex-col gap-4">
        <h2 id="privacy-heading" className="text-lg font-semibold text-slate-900">
          Privacy model
        </h2>
        <Card>
          <div className="flex flex-col gap-4 text-sm text-slate-700">
            <p>
              <span className="font-medium text-slate-900">Pseudonymous, not anonymous.</span> A
              wallet address is a stable identifier. Anyone who can connect an address to a person,
              through a donation, a public post or an institutional roster, can follow that person
              through every election on this contract.
            </p>
            <p>
              <span className="font-medium text-slate-900">Open ballots are public by design.</span>{' '}
              The VoteCast event names both the voter and the candidate, and running tallies are
              readable while voting is open. Use an open ballot only where transparency is the
              point.
            </p>
            <p>
              <span className="font-medium text-slate-900">
                Sealed ballots hide the link, not the voter.
              </span>{' '}
              During voting only a commitment hash is stored. At reveal, the transaction publishes
              the choice and ties it to the revealing wallet. The contract cannot tell whether the
              person behind that wallet was pressured.
            </p>
            <p>
              <span className="font-medium text-slate-900">
                Identity data never leaves the institution.
              </span>{' '}
              Names, student numbers and documents are checked off-chain by the administrator. The
              chain stores addresses, candidate names and the optional candidate details line, and
              nothing else.
            </p>
          </div>
        </Card>
      </section>

      <section aria-labelledby="security-heading" className="flex flex-col gap-4">
        <h2 id="security-heading" className="text-lg font-semibold text-slate-900">
          Security measures
        </h2>
        <ul className="grid gap-4 sm:grid-cols-2">
          {SECURITY.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.title}>
                <Card className="h-full">
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <h3 className="text-base font-semibold text-slate-900">{item.title}</h3>
                      <p className="mt-1 text-sm text-slate-600">{item.body}</p>
                    </div>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="limits-heading" className="flex flex-col gap-4">
        <h2 id="limits-heading" className="text-lg font-semibold text-slate-900">
          Limitations
        </h2>
        <Card className="border-amber-200 bg-amber-50/50">
          <ul className="flex flex-col gap-3 text-sm text-amber-900">
            {LIMITATIONS.map((limitation) => (
              <li key={limitation} className="flex items-start gap-2">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{limitation}</span>
              </li>
            ))}
          </ul>
        </Card>
      </section>

      <section aria-labelledby="future-heading" className="flex flex-col gap-4">
        <h2 id="future-heading" className="text-lg font-semibold text-slate-900">
          Future work
        </h2>
        <ul className="grid gap-4 sm:grid-cols-2">
          {FUTURE.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.title}>
                <Card className="h-full">
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <h3 className="text-base font-semibold text-slate-900">{item.title}</h3>
                      <p className="mt-1 text-sm text-slate-600">{item.body}</p>
                    </div>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="stack-heading" className="flex flex-col gap-4">
        <h2 id="stack-heading" className="text-lg font-semibold text-slate-900">
          Tech stack
        </h2>
        <Card padded={false}>
          <dl className="divide-y divide-slate-100">
            {STACK.map(([label, value]) => (
              <div key={label} className="grid gap-1 px-4 py-3 sm:grid-cols-[160px_minmax(0,1fr)]">
                <dt className="inline-flex items-center gap-2 text-sm font-medium text-slate-900">
                  <Boxes className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  {label}
                </dt>
                <dd className="text-sm text-slate-600">{value}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </section>

      <section className="flex flex-col gap-3 border-t border-slate-200 pt-6 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-slate-600">{PROTOTYPE_NOTICE}.</p>
        <div className="flex flex-wrap gap-3">
          <Link href="/" className={SECONDARY_LINK}>
            Browse elections
          </Link>
          <Link href="/audit" className={PRIMARY_LINK}>
            Open the audit trail
          </Link>
        </div>
      </section>
    </div>
  );
}
