import { ethers } from "hardhat";
import fs from "fs";
import path from "path";
import type { VoteChain } from "../typechain-types";

/**
 * Local-only demo data.
 *
 * Deliberately does NOT call evm_increaseTime or evm_mine: pushing the node clock ahead of
 * the wall clock makes the browser frontend show wrong countdowns. Both elections simply
 * start 120 seconds from now and you wait for them in real time.
 */
const ADDRESSES_FILE = path.resolve(__dirname, "..", "..", "frontend", "src", "contracts", "addresses.json");

const OPEN = 0;
const SEALED = 1;

const START_DELAY = 120; // seconds
const OPEN_VOTING = 30 * 60; // 30 minutes
const SEALED_VOTING = 15 * 60; // 15 minutes
const SEALED_REVEAL = 15 * 60; // 15 minutes

async function main(): Promise<void> {
  const chainId = Number((await ethers.provider.getNetwork()).chainId);
  if (chainId !== 31337) {
    throw new Error(`seed.ts is local-only. Expected chainId 31337, got ${chainId}. Run it with --network localhost.`);
  }

  if (!fs.existsSync(ADDRESSES_FILE)) {
    throw new Error(`${ADDRESSES_FILE} not found. Run "npm run deploy:local" first.`);
  }

  const book = JSON.parse(fs.readFileSync(ADDRESSES_FILE, "utf8")) as Record<string, { address: string }>;
  const entry = book["31337"];
  if (!entry?.address) {
    throw new Error('No "31337" entry in addresses.json. Run "npm run deploy:local" first.');
  }

  const signers = await ethers.getSigners();
  const admin = signers[0];
  const voters = signers.slice(1, 6).map((s) => s.address); // accounts 1..5

  const voteChain = (await ethers.getContractAt("VoteChain", entry.address, admin)) as unknown as VoteChain;

  const latestBlock = await ethers.provider.getBlock("latest");
  const chainNow = latestBlock ? Number(latestBlock.timestamp) : 0;
  const wallNow = Math.floor(Date.now() / 1000);
  const now = Math.max(chainNow, wallNow);

  const startTime = now + START_DELAY;
  const openEnd = startTime + OPEN_VOTING;
  const sealedEnd = startTime + SEALED_VOTING;
  const sealedRevealEnd = sealedEnd + SEALED_REVEAL;

  console.log(`Contract : ${entry.address}`);
  console.log(`Admin    : ${admin.address}`);
  console.log(`Starts at: ${new Date(startTime * 1000).toLocaleString()} (in ${START_DELAY}s)`);

  // ---- Election 1: Open ---------------------------------------------
  const createOpen = await voteChain.createElection(
    "Student Council President 2026",
    "Direct, publicly visible ballot for the 2026 student council presidency.",
    startTime,
    openEnd,
    0,
    OPEN
  );
  await createOpen.wait();
  const openId = await voteChain.electionCount();

  await (
    await voteChain.addCandidates(
      openId,
      ["Aarav Sharma", "Diya Nair", "Rohan Mehta"],
      ["Final year, Computer Science", "Third year, Economics", "Final year, Mechanical Engineering"]
    )
  ).wait();
  await (await voteChain.registerVoters(openId, voters)).wait();
  console.log(`Election ${openId}: Student Council President 2026 (Open, 3 candidates, ${voters.length} voters)`);

  // ---- Election 2: Sealed -------------------------------------------
  const createSealed = await voteChain.createElection(
    "Faculty Representative",
    "Secret ballot for the faculty representative seat. Choices stay hidden until the reveal phase.",
    startTime,
    sealedEnd,
    sealedRevealEnd,
    SEALED
  );
  await createSealed.wait();
  const sealedId = await voteChain.electionCount();

  await (
    await voteChain.addCandidates(
      sealedId,
      ["Dr. Kavita Rao", "Dr. Imran Khan", "Dr. Leela Menon"],
      ["Department of Physics", "Department of Mathematics", "Department of Computer Science"]
    )
  ).wait();
  await (await voteChain.registerVoters(sealedId, voters)).wait();
  console.log(`Election ${sealedId}: Faculty Representative (Sealed, 3 candidates, ${voters.length} voters)`);

  console.log("");
  console.log("Registered voter accounts:");
  voters.forEach((v, i) => console.log(`  #${i + 1}  ${v}`));
  console.log("");
  console.log("Timeline (local time):");
  console.log(`  Voting opens       : ${new Date(startTime * 1000).toLocaleTimeString()}`);
  console.log(`  Open voting closes : ${new Date(openEnd * 1000).toLocaleTimeString()}`);
  console.log(`  Sealed voting ends : ${new Date(sealedEnd * 1000).toLocaleTimeString()}`);
  console.log(`  Sealed reveal ends : ${new Date(sealedRevealEnd * 1000).toLocaleTimeString()}`);
  console.log("");
  console.log("Seeding done. Import the Hardhat test accounts into MetaMask to vote.");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
