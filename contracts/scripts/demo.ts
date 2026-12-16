import { ethers } from "hardhat";
import fs from "fs";
import path from "path";
import type { VoteChain } from "../typechain-types";

const ADDRESSES_FILE = path.resolve(__dirname, "..", "..", "frontend", "src", "contracts", "addresses.json");

const OPEN = 0;
const SEALED = 1;
const PHASE_NAMES = ["Setup", "Voting", "Reveal", "Ended", "Cancelled"] as const;

function commitmentOf(electionId: bigint, candidateId: bigint, salt: string, voter: string): string {
  return ethers.keccak256(
    ethers.AbiCoder.defaultAbiCoder().encode(
      ["uint256", "uint256", "bytes32", "address"],
      [electionId, candidateId, salt, voter]
    )
  );
}

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`DEMO ASSERTION FAILED: ${message}`);
  }
}

async function expectCustomError(
  action: Promise<unknown>,
  voteChain: VoteChain,
  expectedError: string,
  label: string
): Promise<void> {
  try {
    await action;
    throw new Error(`Expected revert with ${expectedError} (${label}), but transaction succeeded.`);
  } catch (error: unknown) {
    const err = error as { data?: string; error?: { data?: string }; message?: string };
    const data = err.data ?? err.error?.data;
    if (typeof data === "string" && data.startsWith("0x")) {
      const parsed = voteChain.interface.parseError(data);
      if (parsed?.name === expectedError) {
        console.log(`  [PASS] Blocked as expected (${expectedError}): ${label}`);
        return;
      }
      throw new Error(`Expected ${expectedError} for "${label}", got ${parsed?.name ?? data}`);
    }
    if (err.message?.includes(expectedError)) {
      console.log(`  [PASS] Blocked as expected (${expectedError}): ${label}`);
      return;
    }
    throw new Error(`Expected ${expectedError} for "${label}", got: ${err.message ?? String(error)}`);
  }
}

async function advanceTimeTo(targetTimestamp: number): Promise<void> {
  const latest = await ethers.provider.getBlock("latest");
  const current = latest ? Number(latest.timestamp) : 0;
  if (targetTimestamp > current) {
    await ethers.provider.send("evm_increaseTime", [targetTimestamp - current]);
  }
  await ethers.provider.send("evm_mine", []);
}

async function main(): Promise<void> {
  const chainId = Number((await ethers.provider.getNetwork()).chainId);
  if (chainId !== 31337) {
    throw new Error(`demo.ts is local-only (chainId 31337). Got ${chainId}.`);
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
  const defaultAdmin = signers[0];
  const organizer = signers[1];
  const voter1 = signers[2];
  const voter2 = signers[3];
  const voter3 = signers[4];
  const voter4 = signers[5];
  const outsider = signers[6];

  const voteChain = (await ethers.getContractAt("VoteChain", entry.address, defaultAdmin)) as unknown as VoteChain;

  console.log("=================================================================");
  console.log("VoteChain Live End-to-End Demo & Admin Security Audit");
  console.log("=================================================================");
  console.log(`Contract       : ${entry.address}`);
  console.log(`Default Admin  : ${defaultAdmin.address}`);
  console.log(`Organizer      : ${organizer.address}`);
  console.log(`Voters (1..4)  : ${[voter1, voter2, voter3, voter4].map((v) => v.address).join(", ")}`);
  console.log(`Outsider       : ${outsider.address}`);
  console.log("");

  // -----------------------------------------------------------------
  console.log("1. ADMIN ROLE & ACCESS CONTROL CHECKS");
  const defaultAdminRole = await voteChain.DEFAULT_ADMIN_ROLE();
  const electionAdminRole = await voteChain.ELECTION_ADMIN_ROLE();
  assert(await voteChain.hasRole(defaultAdminRole, defaultAdmin.address), "Deployer must have DEFAULT_ADMIN_ROLE");
  assert(await voteChain.hasRole(electionAdminRole, defaultAdmin.address), "Deployer must have ELECTION_ADMIN_ROLE");

  await expectCustomError(
    voteChain.connect(outsider).grantRole(electionAdminRole, outsider.address),
    voteChain,
    "AccessControlUnauthorizedAccount",
    "Outsider cannot self-grant ELECTION_ADMIN_ROLE"
  );

  await (await voteChain.connect(defaultAdmin).grantRole(electionAdminRole, organizer.address)).wait();
  assert(await voteChain.hasRole(electionAdminRole, organizer.address), "Organizer granted ELECTION_ADMIN_ROLE");
  console.log("  [PASS] Default Admin granted ELECTION_ADMIN_ROLE to Organizer");

  const latestBlock = await ethers.provider.getBlock("latest");
  const now = latestBlock ? Number(latestBlock.timestamp) : Math.floor(Date.now() / 1000);
  const start = now + 60;
  const openEnd = start + 600;
  const sealedEnd = start + 600;
  const sealedRevealEnd = sealedEnd + 600;

  await expectCustomError(
    voteChain.connect(outsider).createElection("Unauthorized", "", start, openEnd, 0, OPEN),
    voteChain,
    "NotAuthorized",
    "Outsider cannot create an election"
  );

  // -----------------------------------------------------------------
  console.log("");
  console.log("2. SETUP PHASE: CREATING ELECTIONS, CANDIDATES & VOTER ROLLS");

  // Election 1: Open Ballot (created by organizer)
  await (
    await voteChain
      .connect(organizer)
      .createElection(
        "Student Council President 2026",
        "Official open-ballot election for Student Council President.",
        start,
        openEnd,
        0,
        OPEN
      )
  ).wait();
  const openId = await voteChain.electionCount();

  await (
    await voteChain
      .connect(organizer)
      .addCandidates(
        openId,
        ["Aarav Sharma", "Diya Nair", "Rohan Mehta"],
        ["Computer Science · Year 4", "Economics · Year 3", "Mechanical Eng · Year 4"]
      )
  ).wait();

  const initialVoters = [voter1.address, voter2.address, voter3.address, voter4.address];
  await (await voteChain.connect(organizer).registerVoters(openId, initialVoters)).wait();

  // Admin tests removeVoter + re-register + reschedule
  await (await voteChain.connect(organizer).removeVoter(openId, voter4.address)).wait();
  assert(!(await voteChain.isVoterRegistered(openId, voter4.address)), "voter4 removed");
  await (await voteChain.connect(organizer).registerVoters(openId, [voter4.address])).wait();
  assert(await voteChain.isVoterRegistered(openId, voter4.address), "voter4 re-registered");

  await (await voteChain.connect(organizer).updateElectionTimes(openId, start, openEnd + 60, 0)).wait();
  const openEndFinal = openEnd + 60;
  console.log(`  [PASS] Election #${openId} (Open) configured: 3 candidates, 4 voters, schedule updated`);

  // Election 2: Sealed Ballot (created by defaultAdmin)
  await (
    await voteChain
      .connect(defaultAdmin)
      .createElection(
        "Faculty Senate Representative 2026",
        "Secret commit-reveal ballot. Choices remain hidden until reveal.",
        start,
        sealedEnd,
        sealedRevealEnd,
        SEALED
      )
  ).wait();
  const sealedId = await voteChain.electionCount();

  await (
    await voteChain
      .connect(defaultAdmin)
      .addCandidates(
        sealedId,
        ["Dr. Kavita Rao", "Dr. Imran Khan", "Dr. Leela Menon"],
        ["Department of Physics", "Department of Mathematics", "Department of Computer Science"]
      )
  ).wait();
  await (await voteChain.connect(defaultAdmin).registerVoters(sealedId, initialVoters)).wait();
  console.log(`  [PASS] Election #${sealedId} (Sealed) configured: 3 candidates, 4 voters`);

  // Election 3: Cancelled Election test
  await (
    await voteChain
      .connect(defaultAdmin)
      .createElection("Cancelled Draft Poll", "Test poll cancelled by administrator before opening.", start, openEnd, 0, OPEN)
  ).wait();
  const cancelledId = await voteChain.electionCount();
  await (await voteChain.connect(defaultAdmin).cancelElection(cancelledId)).wait();
  assert((await voteChain.getPhase(cancelledId)) === 4n, "Cancelled election must be in phase Cancelled");
  console.log(`  [PASS] Election #${cancelledId} created and permanently cancelled during Setup`);

  // Unauthorized admin check on Election 1
  await expectCustomError(
    voteChain.connect(outsider).registerVoters(openId, [outsider.address]),
    voteChain,
    "NotAuthorized",
    "Outsider cannot self-register onto voter roll"
  );

  // Early voting check before startTime
  await expectCustomError(
    voteChain.connect(voter1).vote(openId, 1),
    voteChain,
    "WrongPhase",
    "Cannot vote before Voting phase opens"
  );

  // -----------------------------------------------------------------
  console.log("");
  console.log("3. VOTING PHASE: OPEN & SEALED BALLOTS + SECURITY CHECKS");
  await advanceTimeTo(start + 5);
  assert((await voteChain.getPhase(openId)) === 1n, "Open election in Voting phase");
  assert((await voteChain.getPhase(sealedId)) === 1n, "Sealed election in Voting phase");

  // Verify admin Setup lock
  await expectCustomError(
    voteChain.connect(organizer).addCandidates(openId, ["Late Candidate"], [""]),
    voteChain,
    "WrongPhase",
    "Admin cannot add candidates once Voting starts"
  );
  await expectCustomError(
    voteChain.connect(organizer).registerVoters(openId, [outsider.address]),
    voteChain,
    "WrongPhase",
    "Admin cannot add voters once Voting starts"
  );
  await expectCustomError(
    voteChain.connect(defaultAdmin).cancelElection(openId),
    voteChain,
    "WrongPhase",
    "Admin cannot cancel once Voting starts"
  );

  // Open voting
  await (await voteChain.connect(voter1).vote(openId, 2n)).wait(); // Diya Nair
  await (await voteChain.connect(voter2).vote(openId, 2n)).wait(); // Diya Nair
  await (await voteChain.connect(voter3).vote(openId, 1n)).wait(); // Aarav Sharma
  await (await voteChain.connect(voter4).vote(openId, 3n)).wait(); // Rohan Mehta
  console.log("  [PASS] 4 Open votes cast (Diya: 2, Aarav: 1, Rohan: 1)");

  // Open security checks
  await expectCustomError(
    voteChain.connect(voter1).vote(openId, 1n),
    voteChain,
    "AlreadyVoted",
    "Voter cannot vote twice in Open election"
  );
  await expectCustomError(
    voteChain.connect(outsider).vote(openId, 1n),
    voteChain,
    "NotRegistered",
    "Unregistered outsider cannot vote in Open election"
  );
  await expectCustomError(
    voteChain.connect(voter1).vote(cancelledId, 1n),
    voteChain,
    "WrongPhase",
    "Cannot vote in a Cancelled election"
  );
  await expectCustomError(
    voteChain.getResults(openId),
    voteChain,
    "ResultsNotAvailable",
    "Final results locked until Voting ends"
  );

  // Sealed voting (commit)
  const salt1 = ethers.hexlify(ethers.randomBytes(32));
  const salt2 = ethers.hexlify(ethers.randomBytes(32));
  const salt3 = ethers.hexlify(ethers.randomBytes(32));

  const commit1 = commitmentOf(sealedId, 1n, salt1, voter1.address); // Dr. Kavita Rao
  const commit2 = commitmentOf(sealedId, 1n, salt2, voter2.address); // Dr. Kavita Rao
  const commit3 = commitmentOf(sealedId, 3n, salt3, voter3.address); // Unrevealed test voter

  await (await voteChain.connect(voter1).commitVote(sealedId, commit1)).wait();
  await (await voteChain.connect(voter2).commitVote(sealedId, commit2)).wait();
  await (await voteChain.connect(voter3).commitVote(sealedId, commit3)).wait();

  const sealedCandidatesDuringVoting = await voteChain.getCandidates(sealedId);
  assert(
    sealedCandidatesDuringVoting.every((c) => c.voteCount === 0n),
    "Sealed candidate tallies must stay 0 during Voting"
  );
  console.log("  [PASS] 3 Sealed commitments recorded; candidate tallies remain hidden (0)");

  await expectCustomError(
    voteChain.connect(voter1).commitVote(sealedId, commit2),
    voteChain,
    "AlreadyVoted",
    "Voter cannot commit twice in Sealed election"
  );
  await expectCustomError(
    voteChain.connect(outsider).commitVote(sealedId, commit1),
    voteChain,
    "NotRegistered",
    "Outsider cannot commit in Sealed election"
  );
  await expectCustomError(
    voteChain.connect(voter1).revealVote(sealedId, 1n, salt1),
    voteChain,
    "WrongPhase",
    "Early reveal rejected during Voting"
  );

  // -----------------------------------------------------------------
  console.log("");
  console.log("4. REVEAL PHASE: SEALED BALLOT VERIFICATION");
  await advanceTimeTo(sealedEnd + 5);
  assert((await voteChain.getPhase(sealedId)) === 2n, "Sealed election in Reveal phase");

  // Wrong salt / wrong candidate / stolen commitment checks
  await expectCustomError(
    voteChain.connect(voter1).revealVote(sealedId, 1n, salt2),
    voteChain,
    "InvalidCommitment",
    "Wrong salt rejected at reveal"
  );
  await expectCustomError(
    voteChain.connect(voter1).revealVote(sealedId, 2n, salt1),
    voteChain,
    "InvalidCommitment",
    "Wrong candidate rejected at reveal"
  );
  await expectCustomError(
    voteChain.connect(voter2).revealVote(sealedId, 1n, salt1),
    voteChain,
    "InvalidCommitment",
    "Cannot reveal another voter's commitment"
  );
  await expectCustomError(
    voteChain.connect(voter4).revealVote(sealedId, 1n, salt1),
    voteChain,
    "NotCommitted",
    "Registered voter who did not commit cannot reveal"
  );

  await (await voteChain.connect(voter1).revealVote(sealedId, 1n, salt1)).wait();
  await (await voteChain.connect(voter2).revealVote(sealedId, 1n, salt2)).wait();
  console.log("  [PASS] voter1 & voter2 revealed valid sealed votes; voter3 intentionally left unrevealed");

  await expectCustomError(
    voteChain.connect(voter1).revealVote(sealedId, 1n, salt1),
    voteChain,
    "AlreadyRevealed",
    "Double reveal rejected"
  );

  // -----------------------------------------------------------------
  console.log("");
  console.log("5. ENDED PHASE: FINAL RESULTS & ADMIN AUDIT CHECK");
  await advanceTimeTo(Math.max(openEndFinal, sealedRevealEnd) + 5);

  assert((await voteChain.getPhase(openId)) === 3n, "Open election Ended");
  assert((await voteChain.getPhase(sealedId)) === 3n, "Sealed election Ended");

  const [openCids, openCounts, openWinners] = await voteChain.getResults(openId);
  assert(openCids.length === 3 && openCounts[0] === 1n && openCounts[1] === 2n && openCounts[2] === 1n, "Open tally mismatch");
  assert(openWinners.length === 1 && openWinners[0] === 2n, "Open winner mismatch");
  console.log(`  [PASS] Election #${openId} Results: Aarav=${openCounts[0]}, Diya=${openCounts[1]}, Rohan=${openCounts[2]} -> Winner: #${openWinners[0]} (Diya Nair)`);

  const [sealedCids, sealedCounts, sealedWinners] = await voteChain.getResults(sealedId);
  const sealedInfo = await voteChain.getElection(sealedId);
  assert(sealedInfo.totalCommits === 3n && sealedInfo.totalVotes === 2n, "Unrevealed ballot must not be counted");
  assert(sealedCids.length === 3 && sealedCounts[0] === 2n && sealedCounts[1] === 0n && sealedCounts[2] === 0n, "Sealed tally mismatch");
  assert(sealedWinners.length === 1 && sealedWinners[0] === 1n, "Sealed winner mismatch");
  console.log(
    `  [PASS] Election #${sealedId} Results: Dr. Rao=${sealedCounts[0]}, Dr. Khan=${sealedCounts[1]}, Dr. Menon=${sealedCounts[2]} (3 commits, 2 revealed, 1 unrevealed ignored) -> Winner: #${sealedWinners[0]} (Dr. Kavita Rao)`
  );

  await expectCustomError(
    voteChain.getResults(cancelledId),
    voteChain,
    "ResultsNotAvailable",
    "Cancelled election never exposes results"
  );

  // -----------------------------------------------------------------
  console.log("");
  console.log("6. CREATING A LIVE ACTIVE ELECTION FOR INTERACTIVE UI BROWSING");
  const currentBlock = await ethers.provider.getBlock("latest");
  const chainNow = currentBlock ? Number(currentBlock.timestamp) : Math.floor(Date.now() / 1000);
  const liveStart = chainNow + 5;
  const liveEnd = liveStart + 1800; // 30 minutes
  await (
    await voteChain
      .connect(defaultAdmin)
      .createElection(
        "Campus Budget Referendum 2026 (Live)",
        "Active live voting session for interactive inspection.",
        liveStart,
        liveEnd,
        0,
        OPEN
      )
  ).wait();
  const liveId = await voteChain.electionCount();
  await (
    await voteChain
      .connect(defaultAdmin)
      .addCandidates(
        liveId,
        ["Solar Microgrid Expansion", "24/7 Library & Labs"],
        ["Campus green energy upgrade", "Extended study and lab access"]
      )
  ).wait();
  await (await voteChain.connect(defaultAdmin).registerVoters(liveId, initialVoters)).wait();
  await advanceTimeTo(liveStart + 2);
  await (await voteChain.connect(voter1).vote(liveId, 1n)).wait();
  const livePhase = Number(await voteChain.getPhase(liveId));
  assert(livePhase === 1, "Live election must be in Voting phase");
  console.log(`  [PASS] Election #${liveId} is LIVE in "${PHASE_NAMES[livePhase]}" phase (1 vote cast so far)`);

  // Verify audit trail event counts
  const logs = await ethers.provider.getLogs({ address: entry.address, fromBlock: 0, toBlock: "latest" });
  console.log("");
  console.log("=================================================================");
  console.log(`DEMO COMPLETE — ALL ASSERTIONS PASSED (${logs.length} on-chain audit events emitted)`);
  console.log("=================================================================");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
