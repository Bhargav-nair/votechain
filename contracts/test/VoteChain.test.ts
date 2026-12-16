import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture, time } from "@nomicfoundation/hardhat-network-helpers";

const OPEN = 0;
const SEALED = 1;

const PHASE_SETUP = 0n;
const PHASE_VOTING = 1n;
const PHASE_REVEAL = 2n;
const PHASE_ENDED = 3n;
const PHASE_CANCELLED = 4n;

const VOTING_LEN = 3600;
const REVEAL_LEN = 3600;
const LEAD = 1000;

const SALT_A = ethers.id("salt-a");
const SALT_B = ethers.id("salt-b");
const SALT_C = ethers.id("salt-c");
const ZERO_BYTES32 = ethers.ZeroHash;

/** Mirrors the contract formula and the frontend helper exactly. */
function commitmentOf(electionId: bigint | number, candidateId: bigint | number, salt: string, voter: string): string {
  return ethers.keccak256(
    ethers.AbiCoder.defaultAbiCoder().encode(
      ["uint256", "uint256", "bytes32", "address"],
      [electionId, candidateId, salt, voter]
    )
  );
}

function repeat(char: string, length: number): string {
  return char.repeat(length);
}

async function deployFixture() {
  const [deployer, creator, voter1, voter2, voter3, outsider] = await ethers.getSigners();
  const factory = await ethers.getContractFactory("VoteChain");
  const voteChain = await factory.deploy();
  await voteChain.waitForDeployment();

  return { voteChain, deployer, creator, voter1, voter2, voter3, outsider };
}

/**
 * Election 1: Open, 3 candidates, voters 1-3 registered.
 * Election 2: Sealed, 3 candidates, voters 1-3 registered.
 * Both still in Setup when the fixture returns.
 */
async function electionsFixture() {
  const base = await deployFixture();
  const { voteChain, voter1, voter2, voter3 } = base;

  const startTime = (await time.latest()) + LEAD;
  const endTime = startTime + VOTING_LEN;
  const revealEndTime = endTime + REVEAL_LEN;

  await voteChain.createElection("Student Council President 2026", "Open ballot", startTime, endTime, 0, OPEN);
  await voteChain.addCandidates(1, ["Alice", "Bob", "Carol"], ["Year 3", "Year 2", "Year 4"]);
  await voteChain.registerVoters(1, [voter1.address, voter2.address, voter3.address]);

  await voteChain.createElection("Faculty Representative", "Sealed ballot", startTime, endTime, revealEndTime, SEALED);
  await voteChain.addCandidates(2, ["Dr Rao", "Dr Khan", "Dr Mehta"], ["Physics", "Maths", "CS"]);
  await voteChain.registerVoters(2, [voter1.address, voter2.address, voter3.address]);

  return { ...base, startTime, endTime, revealEndTime, openId: 1n, sealedId: 2n };
}

describe("VoteChain", () => {
  // -------------------------------------------------------------------
  describe("Deployment and roles", () => {
    it("grants DEFAULT_ADMIN_ROLE and ELECTION_ADMIN_ROLE to the deployer", async () => {
      const { voteChain, deployer } = await loadFixture(deployFixture);
      const defaultAdmin = await voteChain.DEFAULT_ADMIN_ROLE();
      const electionAdmin = await voteChain.ELECTION_ADMIN_ROLE();

      expect(await voteChain.hasRole(defaultAdmin, deployer.address)).to.equal(true);
      expect(await voteChain.hasRole(electionAdmin, deployer.address)).to.equal(true);
    });

    it("exposes ELECTION_ADMIN_ROLE as keccak256 of its name", async () => {
      const { voteChain } = await loadFixture(deployFixture);
      expect(await voteChain.ELECTION_ADMIN_ROLE()).to.equal(ethers.id("ELECTION_ADMIN_ROLE"));
    });

    it("starts with zero elections", async () => {
      const { voteChain } = await loadFixture(deployFixture);
      expect(await voteChain.electionCount()).to.equal(0n);
    });

    it("does not grant roles to other accounts", async () => {
      const { voteChain, outsider } = await loadFixture(deployFixture);
      expect(await voteChain.hasRole(await voteChain.ELECTION_ADMIN_ROLE(), outsider.address)).to.equal(false);
    });

    it("rejects createElection from an account without ELECTION_ADMIN_ROLE", async () => {
      const { voteChain, outsider } = await loadFixture(deployFixture);
      const startTime = (await time.latest()) + LEAD;

      await expect(
        voteChain.connect(outsider).createElection("T", "D", startTime, startTime + VOTING_LEN, 0, OPEN)
      ).to.be.revertedWithCustomError(voteChain, "NotAuthorized");
    });

    it("lets the default admin grant ELECTION_ADMIN_ROLE to a new organiser", async () => {
      const { voteChain, deployer, creator } = await loadFixture(deployFixture);
      const role = await voteChain.ELECTION_ADMIN_ROLE();

      await voteChain.connect(deployer).grantRole(role, creator.address);
      const startTime = (await time.latest()) + LEAD;

      await expect(voteChain.connect(creator).createElection("T", "D", startTime, startTime + VOTING_LEN, 0, OPEN))
        .to.emit(voteChain, "ElectionCreated")
        .withArgs(1n, creator.address, "T", OPEN, startTime, startTime + VOTING_LEN, 0n);
    });

    it("blocks an organiser again after the role is revoked", async () => {
      const { voteChain, deployer, creator } = await loadFixture(deployFixture);
      const role = await voteChain.ELECTION_ADMIN_ROLE();

      await voteChain.connect(deployer).grantRole(role, creator.address);
      await voteChain.connect(deployer).revokeRole(role, creator.address);
      const startTime = (await time.latest()) + LEAD;

      await expect(
        voteChain.connect(creator).createElection("T", "D", startTime, startTime + VOTING_LEN, 0, OPEN)
      ).to.be.revertedWithCustomError(voteChain, "NotAuthorized");
    });

    it("stops a revoked organiser from managing an election they already created", async () => {
      const { voteChain, deployer, creator } = await loadFixture(deployFixture);
      const role = await voteChain.ELECTION_ADMIN_ROLE();

      await voteChain.connect(deployer).grantRole(role, creator.address);
      const startTime = (await time.latest()) + LEAD;
      await voteChain.connect(creator).createElection("T", "D", startTime, startTime + VOTING_LEN, 0, OPEN);

      // While the role is held, the creator can manage the election.
      await expect(voteChain.connect(creator).addCandidates(1, ["A"], [""])).not.to.be.reverted;

      await voteChain.connect(deployer).revokeRole(role, creator.address);

      // After revocation the creator address alone is no longer enough.
      await expect(voteChain.connect(creator).addCandidates(1, ["B"], [""])).to.be.revertedWithCustomError(
        voteChain,
        "NotAuthorized"
      );

      // A default admin keeps access.
      await expect(voteChain.connect(deployer).addCandidates(1, ["B"], [""])).not.to.be.reverted;

      // Re-granting the role restores the creator's access.
      await voteChain.connect(deployer).grantRole(role, creator.address);
      await expect(voteChain.connect(creator).addCandidates(1, ["C"], [""])).not.to.be.reverted;
    });
  });

  // -------------------------------------------------------------------
  describe("Invalid election ids", () => {
    it("reverts InvalidElection on every read for id 0 and for an unknown id", async () => {
      const { voteChain, voter1 } = await loadFixture(electionsFixture);

      await expect(voteChain.getElection(0)).to.be.revertedWithCustomError(voteChain, "InvalidElection");
      await expect(voteChain.getElection(3)).to.be.revertedWithCustomError(voteChain, "InvalidElection");
      await expect(voteChain.getCandidates(0)).to.be.revertedWithCustomError(voteChain, "InvalidElection");
      await expect(voteChain.getPhase(99)).to.be.revertedWithCustomError(voteChain, "InvalidElection");
      await expect(voteChain.isVoterRegistered(0, voter1.address)).to.be.revertedWithCustomError(
        voteChain,
        "InvalidElection"
      );
      await expect(voteChain.getVoterStatus(7, voter1.address)).to.be.revertedWithCustomError(
        voteChain,
        "InvalidElection"
      );
      await expect(voteChain.getResults(0)).to.be.revertedWithCustomError(voteChain, "InvalidElection");
    });

    it("reverts InvalidElection on every write for an unknown id", async () => {
      const { voteChain, voter1 } = await loadFixture(electionsFixture);
      const startTime = (await time.latest()) + LEAD;

      await expect(voteChain.addCandidates(5, ["X"], ["Y"])).to.be.revertedWithCustomError(
        voteChain,
        "InvalidElection"
      );
      await expect(voteChain.registerVoters(5, [voter1.address])).to.be.revertedWithCustomError(
        voteChain,
        "InvalidElection"
      );
      await expect(voteChain.removeVoter(5, voter1.address)).to.be.revertedWithCustomError(
        voteChain,
        "InvalidElection"
      );
      await expect(
        voteChain.updateElectionTimes(0, startTime, startTime + VOTING_LEN, 0)
      ).to.be.revertedWithCustomError(voteChain, "InvalidElection");
      await expect(voteChain.cancelElection(5)).to.be.revertedWithCustomError(voteChain, "InvalidElection");
      await expect(voteChain.vote(5, 1)).to.be.revertedWithCustomError(voteChain, "InvalidElection");
      await expect(voteChain.commitVote(5, SALT_A)).to.be.revertedWithCustomError(voteChain, "InvalidElection");
      await expect(voteChain.revealVote(5, 1, SALT_A)).to.be.revertedWithCustomError(voteChain, "InvalidElection");
    });
  });

  // -------------------------------------------------------------------
  describe("createElection", () => {
    it("emits ElectionCreated with exact args and stores the record", async () => {
      const { voteChain, deployer } = await loadFixture(deployFixture);
      const startTime = (await time.latest()) + LEAD;
      const endTime = startTime + VOTING_LEN;

      await expect(voteChain.createElection("Council 2026", "Annual poll", startTime, endTime, 0, OPEN))
        .to.emit(voteChain, "ElectionCreated")
        .withArgs(1n, deployer.address, "Council 2026", OPEN, startTime, endTime, 0n);

      const e = await voteChain.getElection(1);
      expect(e.id).to.equal(1n);
      expect(e.title).to.equal("Council 2026");
      expect(e.description).to.equal("Annual poll");
      expect(e.startTime).to.equal(startTime);
      expect(e.endTime).to.equal(endTime);
      expect(e.revealEndTime).to.equal(0n);
      expect(e.ballotMode).to.equal(BigInt(OPEN));
      expect(e.creator).to.equal(deployer.address);
      expect(e.cancelled).to.equal(false);
      expect(e.candidateCount).to.equal(0n);
      expect(e.registeredVoterCount).to.equal(0n);
      expect(e.totalVotes).to.equal(0n);
      expect(e.totalCommits).to.equal(0n);
      expect(await voteChain.electionCount()).to.equal(1n);
    });

    it("creates a Sealed election with a reveal window", async () => {
      const { voteChain, deployer } = await loadFixture(deployFixture);
      const startTime = (await time.latest()) + LEAD;
      const endTime = startTime + VOTING_LEN;
      const revealEndTime = endTime + REVEAL_LEN;

      await expect(voteChain.createElection("Faculty", "", startTime, endTime, revealEndTime, SEALED))
        .to.emit(voteChain, "ElectionCreated")
        .withArgs(1n, deployer.address, "Faculty", SEALED, startTime, endTime, revealEndTime);

      const e = await voteChain.getElection(1);
      expect(e.ballotMode).to.equal(BigInt(SEALED));
      expect(e.revealEndTime).to.equal(revealEndTime);
    });

    it("numbers elections from 1 upwards", async () => {
      const { voteChain } = await loadFixture(deployFixture);
      const startTime = (await time.latest()) + LEAD;

      await voteChain.createElection("A", "", startTime, startTime + VOTING_LEN, 0, OPEN);
      await voteChain.createElection("B", "", startTime, startTime + VOTING_LEN, 0, OPEN);

      expect(await voteChain.electionCount()).to.equal(2n);
      expect((await voteChain.getElection(2)).title).to.equal("B");
    });

    it("accepts the exact byte limits for title and description", async () => {
      const { voteChain } = await loadFixture(deployFixture);
      const startTime = (await time.latest()) + LEAD;

      await voteChain.createElection(repeat("t", 100), repeat("d", 500), startTime, startTime + 300, 0, OPEN);
      expect(await voteChain.electionCount()).to.equal(1n);
    });

    it("reverts EmptyInput on an empty title", async () => {
      const { voteChain } = await loadFixture(deployFixture);
      const startTime = (await time.latest()) + LEAD;

      await expect(
        voteChain.createElection("", "D", startTime, startTime + VOTING_LEN, 0, OPEN)
      ).to.be.revertedWithCustomError(voteChain, "EmptyInput");
    });

    it("reverts LimitExceeded on a 101-byte title", async () => {
      const { voteChain } = await loadFixture(deployFixture);
      const startTime = (await time.latest()) + LEAD;

      await expect(
        voteChain.createElection(repeat("t", 101), "D", startTime, startTime + VOTING_LEN, 0, OPEN)
      ).to.be.revertedWithCustomError(voteChain, "LimitExceeded");
    });

    it("reverts LimitExceeded on a 501-byte description", async () => {
      const { voteChain } = await loadFixture(deployFixture);
      const startTime = (await time.latest()) + LEAD;

      await expect(
        voteChain.createElection("T", repeat("d", 501), startTime, startTime + VOTING_LEN, 0, OPEN)
      ).to.be.revertedWithCustomError(voteChain, "LimitExceeded");
    });

    it("reverts InvalidTimes when startTime is in the past or now", async () => {
      const { voteChain } = await loadFixture(deployFixture);
      const now = await time.latest();

      await expect(voteChain.createElection("T", "", now - 10, now + VOTING_LEN, 0, OPEN)).to.be.revertedWithCustomError(
        voteChain,
        "InvalidTimes"
      );
    });

    it("reverts InvalidTimes when the voting window is shorter than 300 seconds", async () => {
      const { voteChain } = await loadFixture(deployFixture);
      const startTime = (await time.latest()) + LEAD;

      await expect(
        voteChain.createElection("T", "", startTime, startTime + 299, 0, OPEN)
      ).to.be.revertedWithCustomError(voteChain, "InvalidTimes");
    });

    it("accepts a voting window of exactly 300 seconds", async () => {
      const { voteChain } = await loadFixture(deployFixture);
      const startTime = (await time.latest()) + LEAD;

      await voteChain.createElection("T", "", startTime, startTime + 300, 0, OPEN);
      expect((await voteChain.getElection(1)).endTime).to.equal(startTime + 300);
    });

    it("reverts InvalidTimes when an Open election passes a non-zero revealEndTime", async () => {
      const { voteChain } = await loadFixture(deployFixture);
      const startTime = (await time.latest()) + LEAD;
      const endTime = startTime + VOTING_LEN;

      await expect(
        voteChain.createElection("T", "", startTime, endTime, endTime + REVEAL_LEN, OPEN)
      ).to.be.revertedWithCustomError(voteChain, "InvalidTimes");
    });

    it("reverts InvalidTimes when a Sealed reveal window is shorter than 300 seconds", async () => {
      const { voteChain } = await loadFixture(deployFixture);
      const startTime = (await time.latest()) + LEAD;
      const endTime = startTime + VOTING_LEN;

      await expect(
        voteChain.createElection("T", "", startTime, endTime, endTime + 299, SEALED)
      ).to.be.revertedWithCustomError(voteChain, "InvalidTimes");
    });

    it("accepts a Sealed reveal window of exactly 300 seconds", async () => {
      const { voteChain } = await loadFixture(deployFixture);
      const startTime = (await time.latest()) + LEAD;
      const endTime = startTime + VOTING_LEN;

      await voteChain.createElection("T", "", startTime, endTime, endTime + 300, SEALED);
      expect((await voteChain.getElection(1)).revealEndTime).to.equal(endTime + 300);
    });
  });

  // -------------------------------------------------------------------
  describe("addCandidates", () => {
    it("emits CandidateAdded per candidate and numbers ids from 1", async () => {
      const { voteChain } = await loadFixture(deployFixture);
      const startTime = (await time.latest()) + LEAD;
      await voteChain.createElection("T", "", startTime, startTime + VOTING_LEN, 0, OPEN);

      await expect(voteChain.addCandidates(1, ["Alice", "Bob"], ["Year 3", "Year 2"]))
        .to.emit(voteChain, "CandidateAdded")
        .withArgs(1n, 1n, "Alice")
        .and.to.emit(voteChain, "CandidateAdded")
        .withArgs(1n, 2n, "Bob");

      const candidates = await voteChain.getCandidates(1);
      expect(candidates.length).to.equal(2);
      expect(candidates[0].id).to.equal(1n);
      expect(candidates[0].name).to.equal("Alice");
      expect(candidates[0].info).to.equal("Year 3");
      expect(candidates[0].voteCount).to.equal(0n);
      expect(candidates[1].id).to.equal(2n);
      expect((await voteChain.getElection(1)).candidateCount).to.equal(2n);
    });

    it("continues ids across several calls", async () => {
      const { voteChain } = await loadFixture(electionsFixture);

      await expect(voteChain.addCandidates(1, ["Dave"], ["Year 1"]))
        .to.emit(voteChain, "CandidateAdded")
        .withArgs(1n, 4n, "Dave");

      expect((await voteChain.getElection(1)).candidateCount).to.equal(4n);
    });

    it("lets a global admin who is not the creator add candidates", async () => {
      const { voteChain, deployer, creator } = await loadFixture(deployFixture);
      await voteChain.grantRole(await voteChain.ELECTION_ADMIN_ROLE(), creator.address);
      const startTime = (await time.latest()) + LEAD;
      await voteChain.connect(creator).createElection("T", "", startTime, startTime + VOTING_LEN, 0, OPEN);

      await expect(voteChain.connect(deployer).addCandidates(1, ["Alice"], ["info"]))
        .to.emit(voteChain, "CandidateAdded")
        .withArgs(1n, 1n, "Alice");
    });

    it("reverts NotAuthorized for anybody else", async () => {
      const { voteChain, outsider } = await loadFixture(electionsFixture);

      await expect(
        voteChain.connect(outsider).addCandidates(1, ["Mallory"], ["x"])
      ).to.be.revertedWithCustomError(voteChain, "NotAuthorized");
    });

    it("reverts EmptyInput on empty arrays", async () => {
      const { voteChain } = await loadFixture(electionsFixture);

      await expect(voteChain.addCandidates(1, [], [])).to.be.revertedWithCustomError(voteChain, "EmptyInput");
    });

    it("reverts EmptyInput on mismatched array lengths", async () => {
      const { voteChain } = await loadFixture(electionsFixture);

      await expect(voteChain.addCandidates(1, ["A", "B"], ["only one"])).to.be.revertedWithCustomError(
        voteChain,
        "EmptyInput"
      );
    });

    it("reverts EmptyInput on an empty candidate name", async () => {
      const { voteChain } = await loadFixture(electionsFixture);

      await expect(voteChain.addCandidates(1, ["A", ""], ["x", "y"])).to.be.revertedWithCustomError(
        voteChain,
        "EmptyInput"
      );
    });

    it("reverts LimitExceeded on a 65-byte name", async () => {
      const { voteChain } = await loadFixture(electionsFixture);

      await expect(voteChain.addCandidates(1, [repeat("n", 65)], ["x"])).to.be.revertedWithCustomError(
        voteChain,
        "LimitExceeded"
      );
    });

    it("reverts LimitExceeded on a 201-byte info", async () => {
      const { voteChain } = await loadFixture(electionsFixture);

      await expect(voteChain.addCandidates(1, ["Ann"], [repeat("i", 201)])).to.be.revertedWithCustomError(
        voteChain,
        "LimitExceeded"
      );
    });

    it("accepts the exact name and info byte limits", async () => {
      const { voteChain } = await loadFixture(electionsFixture);

      await voteChain.addCandidates(1, [repeat("n", 64)], [repeat("i", 200)]);
      expect((await voteChain.getElection(1)).candidateCount).to.equal(4n);
    });

    it("reverts LimitExceeded past 20 candidates, in one call and cumulatively", async () => {
      const { voteChain } = await loadFixture(deployFixture);
      const startTime = (await time.latest()) + LEAD;
      await voteChain.createElection("T", "", startTime, startTime + VOTING_LEN, 0, OPEN);

      const names21 = Array.from({ length: 21 }, (_, i) => `C${i + 1}`);
      const infos21 = names21.map(() => "x");
      await expect(voteChain.addCandidates(1, names21, infos21)).to.be.revertedWithCustomError(
        voteChain,
        "LimitExceeded"
      );

      await voteChain.addCandidates(1, names21.slice(0, 20), infos21.slice(0, 20));
      expect((await voteChain.getElection(1)).candidateCount).to.equal(20n);

      await expect(voteChain.addCandidates(1, ["One more"], ["x"])).to.be.revertedWithCustomError(
        voteChain,
        "LimitExceeded"
      );
    });
  });

  // -------------------------------------------------------------------
  describe("registerVoters", () => {
    it("emits VoterRegistered per new address and counts them", async () => {
      const { voteChain, voter1, voter2 } = await loadFixture(deployFixture);
      const startTime = (await time.latest()) + LEAD;
      await voteChain.createElection("T", "", startTime, startTime + VOTING_LEN, 0, OPEN);

      await expect(voteChain.registerVoters(1, [voter1.address, voter2.address]))
        .to.emit(voteChain, "VoterRegistered")
        .withArgs(1n, voter1.address)
        .and.to.emit(voteChain, "VoterRegistered")
        .withArgs(1n, voter2.address);

      expect((await voteChain.getElection(1)).registeredVoterCount).to.equal(2n);
      expect(await voteChain.isVoterRegistered(1, voter1.address)).to.equal(true);
      expect(await voteChain.isVoterRegistered(1, voter2.address)).to.equal(true);
    });

    it("skips duplicates silently: no event, no count change", async () => {
      const { voteChain, voter1, voter2, voter3 } = await loadFixture(electionsFixture);

      await expect(voteChain.registerVoters(1, [voter1.address, voter2.address, voter3.address])).to.not.emit(
        voteChain,
        "VoterRegistered"
      );

      expect((await voteChain.getElection(1)).registeredVoterCount).to.equal(3n);
    });

    it("counts only the new addresses in a mixed batch", async () => {
      const { voteChain, voter1, outsider } = await loadFixture(electionsFixture);

      await expect(voteChain.registerVoters(1, [voter1.address, outsider.address]))
        .to.emit(voteChain, "VoterRegistered")
        .withArgs(1n, outsider.address);

      expect((await voteChain.getElection(1)).registeredVoterCount).to.equal(4n);
    });

    it("ignores duplicates inside a single batch", async () => {
      const { voteChain, outsider } = await loadFixture(electionsFixture);

      await voteChain.registerVoters(1, [outsider.address, outsider.address, outsider.address]);

      expect((await voteChain.getElection(1)).registeredVoterCount).to.equal(4n);
    });

    it("reverts NotRegistered on the zero address", async () => {
      const { voteChain, outsider } = await loadFixture(electionsFixture);

      await expect(
        voteChain.registerVoters(1, [outsider.address, ethers.ZeroAddress])
      ).to.be.revertedWithCustomError(voteChain, "NotRegistered");
    });

    it("reverts EmptyInput on an empty array", async () => {
      const { voteChain } = await loadFixture(electionsFixture);

      await expect(voteChain.registerVoters(1, [])).to.be.revertedWithCustomError(voteChain, "EmptyInput");
    });

    it("accepts exactly 200 addresses and reverts LimitExceeded at 201", async () => {
      const { voteChain } = await loadFixture(electionsFixture);
      const batch200 = fakeAddresses(200, 1);
      const batch201 = fakeAddresses(201, 1000);

      await voteChain.registerVoters(1, batch200);
      expect((await voteChain.getElection(1)).registeredVoterCount).to.equal(203n);

      await expect(voteChain.registerVoters(1, batch201)).to.be.revertedWithCustomError(voteChain, "LimitExceeded");
    });

    it("reverts NotAuthorized for anybody but the creator or a global admin", async () => {
      const { voteChain, outsider } = await loadFixture(electionsFixture);

      await expect(voteChain.connect(outsider).registerVoters(1, [outsider.address])).to.be.revertedWithCustomError(
        voteChain,
        "NotAuthorized"
      );
    });
  });

  // -------------------------------------------------------------------
  describe("removeVoter", () => {
    it("emits VoterRemoved, clears the flag and lowers the count", async () => {
      const { voteChain, voter1 } = await loadFixture(electionsFixture);

      await expect(voteChain.removeVoter(1, voter1.address))
        .to.emit(voteChain, "VoterRemoved")
        .withArgs(1n, voter1.address);

      expect(await voteChain.isVoterRegistered(1, voter1.address)).to.equal(false);
      expect((await voteChain.getElection(1)).registeredVoterCount).to.equal(2n);
    });

    it("reverts NotRegistered for an address that is not on the roll", async () => {
      const { voteChain, outsider } = await loadFixture(electionsFixture);

      await expect(voteChain.removeVoter(1, outsider.address)).to.be.revertedWithCustomError(
        voteChain,
        "NotRegistered"
      );
    });

    it("reverts NotRegistered when the same address is removed twice", async () => {
      const { voteChain, voter1 } = await loadFixture(electionsFixture);

      await voteChain.removeVoter(1, voter1.address);
      await expect(voteChain.removeVoter(1, voter1.address)).to.be.revertedWithCustomError(
        voteChain,
        "NotRegistered"
      );
    });

    it("reverts NotRegistered on the zero address", async () => {
      const { voteChain } = await loadFixture(electionsFixture);

      await expect(voteChain.removeVoter(1, ethers.ZeroAddress)).to.be.revertedWithCustomError(
        voteChain,
        "NotRegistered"
      );
    });

    it("reverts NotAuthorized for an outsider", async () => {
      const { voteChain, outsider, voter1 } = await loadFixture(electionsFixture);

      await expect(voteChain.connect(outsider).removeVoter(1, voter1.address)).to.be.revertedWithCustomError(
        voteChain,
        "NotAuthorized"
      );
    });

    it("blocks a removed voter from voting", async () => {
      const { voteChain, voter1, startTime } = await loadFixture(electionsFixture);

      await voteChain.removeVoter(1, voter1.address);
      await time.increaseTo(startTime + 1);

      await expect(voteChain.connect(voter1).vote(1, 1)).to.be.revertedWithCustomError(voteChain, "NotRegistered");
    });
  });

  // -------------------------------------------------------------------
  describe("updateElectionTimes", () => {
    it("emits ElectionUpdated and stores the new schedule (Open)", async () => {
      const { voteChain } = await loadFixture(electionsFixture);
      const newStart = (await time.latest()) + 2 * LEAD;
      const newEnd = newStart + VOTING_LEN;

      await expect(voteChain.updateElectionTimes(1, newStart, newEnd, 0))
        .to.emit(voteChain, "ElectionUpdated")
        .withArgs(1n, newStart, newEnd, 0n);

      const e = await voteChain.getElection(1);
      expect(e.startTime).to.equal(newStart);
      expect(e.endTime).to.equal(newEnd);
      expect(e.revealEndTime).to.equal(0n);
    });

    it("emits ElectionUpdated and stores the new schedule (Sealed)", async () => {
      const { voteChain } = await loadFixture(electionsFixture);
      const newStart = (await time.latest()) + 2 * LEAD;
      const newEnd = newStart + VOTING_LEN;
      const newReveal = newEnd + REVEAL_LEN;

      await expect(voteChain.updateElectionTimes(2, newStart, newEnd, newReveal))
        .to.emit(voteChain, "ElectionUpdated")
        .withArgs(2n, newStart, newEnd, newReveal);

      expect((await voteChain.getElection(2)).revealEndTime).to.equal(newReveal);
    });

    it("reverts InvalidTimes on a past start time", async () => {
      const { voteChain } = await loadFixture(electionsFixture);
      const now = await time.latest();

      await expect(voteChain.updateElectionTimes(1, now - 1, now + VOTING_LEN, 0)).to.be.revertedWithCustomError(
        voteChain,
        "InvalidTimes"
      );
    });

    it("reverts InvalidTimes on a voting window below 300 seconds", async () => {
      const { voteChain } = await loadFixture(electionsFixture);
      const newStart = (await time.latest()) + 2 * LEAD;

      await expect(voteChain.updateElectionTimes(1, newStart, newStart + 299, 0)).to.be.revertedWithCustomError(
        voteChain,
        "InvalidTimes"
      );
    });

    it("reverts InvalidTimes when an Open election is given a reveal window", async () => {
      const { voteChain } = await loadFixture(electionsFixture);
      const newStart = (await time.latest()) + 2 * LEAD;
      const newEnd = newStart + VOTING_LEN;

      await expect(
        voteChain.updateElectionTimes(1, newStart, newEnd, newEnd + REVEAL_LEN)
      ).to.be.revertedWithCustomError(voteChain, "InvalidTimes");
    });

    it("reverts InvalidTimes when a Sealed election loses its reveal window", async () => {
      const { voteChain } = await loadFixture(electionsFixture);
      const newStart = (await time.latest()) + 2 * LEAD;
      const newEnd = newStart + VOTING_LEN;

      await expect(voteChain.updateElectionTimes(2, newStart, newEnd, 0)).to.be.revertedWithCustomError(
        voteChain,
        "InvalidTimes"
      );
      await expect(voteChain.updateElectionTimes(2, newStart, newEnd, newEnd + 299)).to.be.revertedWithCustomError(
        voteChain,
        "InvalidTimes"
      );
    });

    it("reverts NotAuthorized for an outsider", async () => {
      const { voteChain, outsider } = await loadFixture(electionsFixture);
      const newStart = (await time.latest()) + 2 * LEAD;

      await expect(
        voteChain.connect(outsider).updateElectionTimes(1, newStart, newStart + VOTING_LEN, 0)
      ).to.be.revertedWithCustomError(voteChain, "NotAuthorized");
    });
  });

  // -------------------------------------------------------------------
  describe("cancelElection", () => {
    it("emits ElectionCancelled and moves the phase to Cancelled", async () => {
      const { voteChain } = await loadFixture(electionsFixture);

      await expect(voteChain.cancelElection(1)).to.emit(voteChain, "ElectionCancelled").withArgs(1n);

      expect(await voteChain.getPhase(1)).to.equal(PHASE_CANCELLED);
      expect((await voteChain.getElection(1)).cancelled).to.equal(true);
    });

    it("keeps the phase Cancelled after the start time passes and blocks voting", async () => {
      const { voteChain, voter1, startTime } = await loadFixture(electionsFixture);

      await voteChain.cancelElection(1);
      await time.increaseTo(startTime + 1);

      expect(await voteChain.getPhase(1)).to.equal(PHASE_CANCELLED);
      await expect(voteChain.connect(voter1).vote(1, 1)).to.be.revertedWithCustomError(voteChain, "WrongPhase");
    });

    it("blocks commitments on a cancelled Sealed election", async () => {
      const { voteChain, voter1, startTime, sealedId } = await loadFixture(electionsFixture);

      await voteChain.cancelElection(sealedId);
      await time.increaseTo(startTime + 1);

      const commitment = commitmentOf(sealedId, 1, SALT_A, voter1.address);
      await expect(voteChain.connect(voter1).commitVote(sealedId, commitment)).to.be.revertedWithCustomError(
        voteChain,
        "WrongPhase"
      );
    });

    it("keeps results unavailable forever on a cancelled election", async () => {
      const { voteChain, endTime } = await loadFixture(electionsFixture);

      await voteChain.cancelElection(1);
      await time.increaseTo(endTime + 1);

      await expect(voteChain.getResults(1)).to.be.revertedWithCustomError(voteChain, "ResultsNotAvailable");
    });

    it("reverts WrongPhase when cancelled twice", async () => {
      const { voteChain } = await loadFixture(electionsFixture);

      await voteChain.cancelElection(1);
      await expect(voteChain.cancelElection(1)).to.be.revertedWithCustomError(voteChain, "WrongPhase");
    });

    it("reverts NotAuthorized for an outsider", async () => {
      const { voteChain, outsider } = await loadFixture(electionsFixture);

      await expect(voteChain.connect(outsider).cancelElection(1)).to.be.revertedWithCustomError(
        voteChain,
        "NotAuthorized"
      );
    });
  });

  // -------------------------------------------------------------------
  describe("Setup-only restrictions", () => {
    it("blocks every admin action once voting has started", async () => {
      const { voteChain, voter1, outsider, startTime } = await loadFixture(electionsFixture);
      await time.increaseTo(startTime + 1);

      const newStart = (await time.latest()) + 10 * LEAD;

      await expect(voteChain.addCandidates(1, ["Late"], ["x"])).to.be.revertedWithCustomError(
        voteChain,
        "WrongPhase"
      );
      await expect(voteChain.registerVoters(1, [outsider.address])).to.be.revertedWithCustomError(
        voteChain,
        "WrongPhase"
      );
      await expect(voteChain.removeVoter(1, voter1.address)).to.be.revertedWithCustomError(voteChain, "WrongPhase");
      await expect(
        voteChain.updateElectionTimes(1, newStart, newStart + VOTING_LEN, 0)
      ).to.be.revertedWithCustomError(voteChain, "WrongPhase");
      await expect(voteChain.cancelElection(1)).to.be.revertedWithCustomError(voteChain, "WrongPhase");
    });

    it("blocks every admin action once the election has ended", async () => {
      const { voteChain, endTime, revealEndTime } = await loadFixture(electionsFixture);
      await time.increaseTo(revealEndTime + 1);
      expect(endTime).to.be.lessThan(revealEndTime);

      await expect(voteChain.addCandidates(1, ["Late"], ["x"])).to.be.revertedWithCustomError(
        voteChain,
        "WrongPhase"
      );
      await expect(voteChain.cancelElection(2)).to.be.revertedWithCustomError(voteChain, "WrongPhase");
    });
  });

  // -------------------------------------------------------------------
  describe("getPhase", () => {
    it("walks Setup -> Voting -> Ended for an Open election", async () => {
      const { voteChain, startTime, endTime } = await loadFixture(electionsFixture);

      expect(await voteChain.getPhase(1)).to.equal(PHASE_SETUP);

      await time.increaseTo(startTime + 1);
      expect(await voteChain.getPhase(1)).to.equal(PHASE_VOTING);

      await time.increaseTo(endTime + 1);
      expect(await voteChain.getPhase(1)).to.equal(PHASE_ENDED);
    });

    it("walks Setup -> Voting -> Reveal -> Ended for a Sealed election", async () => {
      const { voteChain, startTime, endTime, revealEndTime } = await loadFixture(electionsFixture);

      expect(await voteChain.getPhase(2)).to.equal(PHASE_SETUP);

      await time.increaseTo(startTime + 1);
      expect(await voteChain.getPhase(2)).to.equal(PHASE_VOTING);

      await time.increaseTo(endTime + 1);
      expect(await voteChain.getPhase(2)).to.equal(PHASE_REVEAL);

      await time.increaseTo(revealEndTime + 1);
      expect(await voteChain.getPhase(2)).to.equal(PHASE_ENDED);
    });
  });

  // -------------------------------------------------------------------
  describe("Open voting", () => {
    it("records a vote, emits VoteCast and updates every counter", async () => {
      const { voteChain, voter1, startTime } = await loadFixture(electionsFixture);
      await time.increaseTo(startTime + 1);

      await expect(voteChain.connect(voter1).vote(1, 2))
        .to.emit(voteChain, "VoteCast")
        .withArgs(1n, voter1.address, 2n);

      const candidates = await voteChain.getCandidates(1);
      expect(candidates[1].voteCount).to.equal(1n);
      expect(candidates[0].voteCount).to.equal(0n);

      const e = await voteChain.getElection(1);
      expect(e.totalVotes).to.equal(1n);
      expect(e.totalCommits).to.equal(0n);

      const status = await voteChain.getVoterStatus(1, voter1.address);
      expect(status.registered).to.equal(true);
      expect(status.voted).to.equal(true);
      expect(status.revealed).to.equal(false);
    });

    it("keeps Open tallies readable while voting is still open", async () => {
      const { voteChain, voter1, voter2, startTime } = await loadFixture(electionsFixture);
      await time.increaseTo(startTime + 1);

      await voteChain.connect(voter1).vote(1, 1);
      await voteChain.connect(voter2).vote(1, 1);

      expect(await voteChain.getPhase(1)).to.equal(PHASE_VOTING);
      expect((await voteChain.getCandidates(1))[0].voteCount).to.equal(2n);
    });

    it("reverts AlreadyVoted on a second vote", async () => {
      const { voteChain, voter1, startTime } = await loadFixture(electionsFixture);
      await time.increaseTo(startTime + 1);

      await voteChain.connect(voter1).vote(1, 1);
      await expect(voteChain.connect(voter1).vote(1, 2)).to.be.revertedWithCustomError(voteChain, "AlreadyVoted");
    });

    it("reverts NotRegistered for an address outside the roll", async () => {
      const { voteChain, outsider, startTime } = await loadFixture(electionsFixture);
      await time.increaseTo(startTime + 1);

      await expect(voteChain.connect(outsider).vote(1, 1)).to.be.revertedWithCustomError(voteChain, "NotRegistered");
    });

    it("reverts InvalidCandidate for id 0 and for an id above the candidate count", async () => {
      const { voteChain, voter1, startTime } = await loadFixture(electionsFixture);
      await time.increaseTo(startTime + 1);

      await expect(voteChain.connect(voter1).vote(1, 0)).to.be.revertedWithCustomError(voteChain, "InvalidCandidate");
      await expect(voteChain.connect(voter1).vote(1, 4)).to.be.revertedWithCustomError(voteChain, "InvalidCandidate");
    });

    it("reverts WrongPhase before the start time", async () => {
      const { voteChain, voter1 } = await loadFixture(electionsFixture);

      await expect(voteChain.connect(voter1).vote(1, 1)).to.be.revertedWithCustomError(voteChain, "WrongPhase");
    });

    it("reverts WrongPhase after the end time", async () => {
      const { voteChain, voter1, endTime } = await loadFixture(electionsFixture);
      await time.increaseTo(endTime + 1);

      await expect(voteChain.connect(voter1).vote(1, 1)).to.be.revertedWithCustomError(voteChain, "WrongPhase");
    });

    it("reverts WrongBallotMode when used on a Sealed election", async () => {
      const { voteChain, voter1, startTime } = await loadFixture(electionsFixture);
      await time.increaseTo(startTime + 1);

      await expect(voteChain.connect(voter1).vote(2, 1)).to.be.revertedWithCustomError(voteChain, "WrongBallotMode");
    });

    it("reverts ElectionNotReady with fewer than two candidates", async () => {
      const { voteChain, voter1 } = await loadFixture(deployFixture);
      const startTime = (await time.latest()) + LEAD;
      await voteChain.createElection("Solo", "", startTime, startTime + VOTING_LEN, 0, OPEN);
      await voteChain.registerVoters(1, [voter1.address]);
      await time.increaseTo(startTime + 1);

      await expect(voteChain.connect(voter1).vote(1, 1)).to.be.revertedWithCustomError(voteChain, "ElectionNotReady");

      await expect(voteChain.getResults(1)).to.be.revertedWithCustomError(voteChain, "ResultsNotAvailable");
    });

    it("reverts ElectionNotReady with exactly one candidate", async () => {
      const { voteChain, voter1 } = await loadFixture(deployFixture);
      const startTime = (await time.latest()) + LEAD;
      await voteChain.createElection("Solo", "", startTime, startTime + VOTING_LEN, 0, OPEN);
      await voteChain.addCandidates(1, ["Only"], ["x"]);
      await voteChain.registerVoters(1, [voter1.address]);
      await time.increaseTo(startTime + 1);

      await expect(voteChain.connect(voter1).vote(1, 1)).to.be.revertedWithCustomError(voteChain, "ElectionNotReady");
    });
  });

  // -------------------------------------------------------------------
  describe("Sealed voting: commit", () => {
    it("stores a commitment, emits VoteCommitted and hides the tally", async () => {
      const { voteChain, voter1, startTime, sealedId } = await loadFixture(electionsFixture);
      await time.increaseTo(startTime + 1);

      const commitment = commitmentOf(sealedId, 2, SALT_A, voter1.address);

      await expect(voteChain.connect(voter1).commitVote(sealedId, commitment))
        .to.emit(voteChain, "VoteCommitted")
        .withArgs(sealedId, voter1.address, commitment);

      const e = await voteChain.getElection(sealedId);
      expect(e.totalCommits).to.equal(1n);
      expect(e.totalVotes).to.equal(0n);

      const candidates = await voteChain.getCandidates(sealedId);
      expect(candidates[0].voteCount).to.equal(0n);
      expect(candidates[1].voteCount).to.equal(0n);

      const status = await voteChain.getVoterStatus(sealedId, voter1.address);
      expect(status.voted).to.equal(true);
      expect(status.revealed).to.equal(false);
    });

    it("reverts AlreadyVoted on a second commitment", async () => {
      const { voteChain, voter1, startTime, sealedId } = await loadFixture(electionsFixture);
      await time.increaseTo(startTime + 1);

      await voteChain.connect(voter1).commitVote(sealedId, commitmentOf(sealedId, 1, SALT_A, voter1.address));
      await expect(
        voteChain.connect(voter1).commitVote(sealedId, commitmentOf(sealedId, 2, SALT_B, voter1.address))
      ).to.be.revertedWithCustomError(voteChain, "AlreadyVoted");
    });

    it("reverts InvalidCommitment on a zero commitment", async () => {
      const { voteChain, voter1, startTime, sealedId } = await loadFixture(electionsFixture);
      await time.increaseTo(startTime + 1);

      await expect(voteChain.connect(voter1).commitVote(sealedId, ZERO_BYTES32)).to.be.revertedWithCustomError(
        voteChain,
        "InvalidCommitment"
      );
    });

    it("reverts NotRegistered for an outsider", async () => {
      const { voteChain, outsider, startTime, sealedId } = await loadFixture(electionsFixture);
      await time.increaseTo(startTime + 1);

      await expect(
        voteChain.connect(outsider).commitVote(sealedId, commitmentOf(sealedId, 1, SALT_A, outsider.address))
      ).to.be.revertedWithCustomError(voteChain, "NotRegistered");
    });

    it("reverts WrongBallotMode on an Open election", async () => {
      const { voteChain, voter1, startTime, openId } = await loadFixture(electionsFixture);
      await time.increaseTo(startTime + 1);

      await expect(
        voteChain.connect(voter1).commitVote(openId, commitmentOf(openId, 1, SALT_A, voter1.address))
      ).to.be.revertedWithCustomError(voteChain, "WrongBallotMode");
    });

    it("reverts WrongPhase before voting opens and after voting closes", async () => {
      const { voteChain, voter1, endTime, sealedId } = await loadFixture(electionsFixture);
      const commitment = commitmentOf(sealedId, 1, SALT_A, voter1.address);

      await expect(voteChain.connect(voter1).commitVote(sealedId, commitment)).to.be.revertedWithCustomError(
        voteChain,
        "WrongPhase"
      );

      await time.increaseTo(endTime + 1);
      await expect(voteChain.connect(voter1).commitVote(sealedId, commitment)).to.be.revertedWithCustomError(
        voteChain,
        "WrongPhase"
      );
    });

    it("reverts ElectionNotReady with fewer than two candidates", async () => {
      const { voteChain, voter1 } = await loadFixture(deployFixture);
      const startTime = (await time.latest()) + LEAD;
      const endTime = startTime + VOTING_LEN;
      await voteChain.createElection("Sealed solo", "", startTime, endTime, endTime + REVEAL_LEN, SEALED);
      await voteChain.addCandidates(1, ["Only"], ["x"]);
      await voteChain.registerVoters(1, [voter1.address]);
      await time.increaseTo(startTime + 1);

      await expect(
        voteChain.connect(voter1).commitVote(1, commitmentOf(1, 1, SALT_A, voter1.address))
      ).to.be.revertedWithCustomError(voteChain, "ElectionNotReady");
    });
  });

  // -------------------------------------------------------------------
  describe("Sealed voting: reveal", () => {
    async function sealedCommittedFixture() {
      const base = await loadFixture(electionsFixture);
      const { voteChain, voter1, voter2, voter3, startTime, sealedId } = base;
      await time.increaseTo(startTime + 1);

      await voteChain.connect(voter1).commitVote(sealedId, commitmentOf(sealedId, 1, SALT_A, voter1.address));
      await voteChain.connect(voter2).commitVote(sealedId, commitmentOf(sealedId, 1, SALT_B, voter2.address));
      await voteChain.connect(voter3).commitVote(sealedId, commitmentOf(sealedId, 2, SALT_C, voter3.address));

      return base;
    }

    it("counts a revealed ballot and emits VoteRevealed", async () => {
      const { voteChain, voter1, endTime, sealedId } = await sealedCommittedFixture();
      await time.increaseTo(endTime + 1);

      await expect(voteChain.connect(voter1).revealVote(sealedId, 1, SALT_A))
        .to.emit(voteChain, "VoteRevealed")
        .withArgs(sealedId, voter1.address, 1n);

      const e = await voteChain.getElection(sealedId);
      expect(e.totalCommits).to.equal(3n);
      expect(e.totalVotes).to.equal(1n);
      expect((await voteChain.getCandidates(sealedId))[0].voteCount).to.equal(1n);

      const status = await voteChain.getVoterStatus(sealedId, voter1.address);
      expect(status.voted).to.equal(true);
      expect(status.revealed).to.equal(true);
    });

    it("reverts WrongPhase while voting is still open (early reveal)", async () => {
      const { voteChain, voter1, sealedId } = await sealedCommittedFixture();

      await expect(voteChain.connect(voter1).revealVote(sealedId, 1, SALT_A)).to.be.revertedWithCustomError(
        voteChain,
        "WrongPhase"
      );
    });

    it("reverts WrongPhase after the reveal window closes", async () => {
      const { voteChain, voter1, revealEndTime, sealedId } = await sealedCommittedFixture();
      await time.increaseTo(revealEndTime + 1);

      await expect(voteChain.connect(voter1).revealVote(sealedId, 1, SALT_A)).to.be.revertedWithCustomError(
        voteChain,
        "WrongPhase"
      );
    });

    it("reverts NotCommitted for a registered voter who never committed", async () => {
      const { voteChain, deployer, endTime, sealedId } = await sealedCommittedFixture();
      await time.increaseTo(endTime + 1);

      await expect(voteChain.connect(deployer).revealVote(sealedId, 1, SALT_A)).to.be.revertedWithCustomError(
        voteChain,
        "NotCommitted"
      );
    });

    it("reverts InvalidCommitment on a wrong salt", async () => {
      const { voteChain, voter1, endTime, sealedId } = await sealedCommittedFixture();
      await time.increaseTo(endTime + 1);

      await expect(voteChain.connect(voter1).revealVote(sealedId, 1, SALT_B)).to.be.revertedWithCustomError(
        voteChain,
        "InvalidCommitment"
      );
    });

    it("reverts InvalidCommitment on a wrong candidate", async () => {
      const { voteChain, voter1, endTime, sealedId } = await sealedCommittedFixture();
      await time.increaseTo(endTime + 1);

      await expect(voteChain.connect(voter1).revealVote(sealedId, 3, SALT_A)).to.be.revertedWithCustomError(
        voteChain,
        "InvalidCommitment"
      );
    });

    it("reverts InvalidCommitment when a voter tries to reveal someone else's commitment", async () => {
      const { voteChain, voter2, endTime, sealedId } = await sealedCommittedFixture();
      await time.increaseTo(endTime + 1);

      // voter1's exact (candidate, salt) pair, submitted by voter2: the hash binds msg.sender.
      await expect(voteChain.connect(voter2).revealVote(sealedId, 1, SALT_A)).to.be.revertedWithCustomError(
        voteChain,
        "InvalidCommitment"
      );
    });

    it("reverts AlreadyRevealed on a second reveal", async () => {
      const { voteChain, voter1, endTime, sealedId } = await sealedCommittedFixture();
      await time.increaseTo(endTime + 1);

      await voteChain.connect(voter1).revealVote(sealedId, 1, SALT_A);
      await expect(voteChain.connect(voter1).revealVote(sealedId, 1, SALT_A)).to.be.revertedWithCustomError(
        voteChain,
        "AlreadyRevealed"
      );
    });

    it("reverts InvalidCandidate for id 0 and for an id above the candidate count", async () => {
      const { voteChain, voter1, endTime, sealedId } = await sealedCommittedFixture();
      await time.increaseTo(endTime + 1);

      await expect(voteChain.connect(voter1).revealVote(sealedId, 0, SALT_A)).to.be.revertedWithCustomError(
        voteChain,
        "InvalidCandidate"
      );
      await expect(voteChain.connect(voter1).revealVote(sealedId, 4, SALT_A)).to.be.revertedWithCustomError(
        voteChain,
        "InvalidCandidate"
      );
    });

    it("reverts WrongBallotMode on an Open election", async () => {
      const { voteChain, voter1, endTime, openId } = await sealedCommittedFixture();
      await time.increaseTo(endTime + 1);

      await expect(voteChain.connect(voter1).revealVote(openId, 1, SALT_A)).to.be.revertedWithCustomError(
        voteChain,
        "WrongBallotMode"
      );
    });

    it("never counts an unrevealed ballot", async () => {
      const { voteChain, voter1, voter2, endTime, revealEndTime, sealedId } = await sealedCommittedFixture();
      await time.increaseTo(endTime + 1);

      await voteChain.connect(voter1).revealVote(sealedId, 1, SALT_A);
      await voteChain.connect(voter2).revealVote(sealedId, 1, SALT_B);
      // voter3 never reveals.

      await time.increaseTo(revealEndTime + 1);

      const e = await voteChain.getElection(sealedId);
      expect(e.totalCommits).to.equal(3n);
      expect(e.totalVotes).to.equal(2n);

      const [ids, counts, winners] = await voteChain.getResults(sealedId);
      expect(ids).to.deep.equal([1n, 2n, 3n]);
      expect(counts).to.deep.equal([2n, 0n, 0n]);
      expect(winners).to.deep.equal([1n]);
    });
  });

  // -------------------------------------------------------------------
  describe("getResults", () => {
    it("reverts ResultsNotAvailable during Setup, Voting and Reveal", async () => {
      const { voteChain, startTime, endTime, sealedId } = await loadFixture(electionsFixture);

      await expect(voteChain.getResults(sealedId)).to.be.revertedWithCustomError(voteChain, "ResultsNotAvailable");

      await time.increaseTo(startTime + 1);
      await expect(voteChain.getResults(sealedId)).to.be.revertedWithCustomError(voteChain, "ResultsNotAvailable");

      await time.increaseTo(endTime + 1);
      expect(await voteChain.getPhase(sealedId)).to.equal(PHASE_REVEAL);
      await expect(voteChain.getResults(sealedId)).to.be.revertedWithCustomError(voteChain, "ResultsNotAvailable");
    });

    it("returns a single winner with correct counts", async () => {
      const { voteChain, voter1, voter2, voter3, startTime, endTime } = await loadFixture(electionsFixture);
      await time.increaseTo(startTime + 1);

      await voteChain.connect(voter1).vote(1, 2);
      await voteChain.connect(voter2).vote(1, 2);
      await voteChain.connect(voter3).vote(1, 3);

      await time.increaseTo(endTime + 1);

      const [ids, counts, winners] = await voteChain.getResults(1);
      expect(ids).to.deep.equal([1n, 2n, 3n]);
      expect(counts).to.deep.equal([0n, 2n, 1n]);
      expect(winners).to.deep.equal([2n]);
      expect((await voteChain.getElection(1)).totalVotes).to.equal(3n);
    });

    it("returns every tied candidate as a winner", async () => {
      const { voteChain, voter1, voter2, voter3, startTime, endTime } = await loadFixture(electionsFixture);
      await time.increaseTo(startTime + 1);

      await voteChain.connect(voter1).vote(1, 1);
      await voteChain.connect(voter2).vote(1, 2);
      await voteChain.connect(voter3).vote(1, 3);

      await time.increaseTo(endTime + 1);

      const [, counts, winners] = await voteChain.getResults(1);
      expect(counts).to.deep.equal([1n, 1n, 1n]);
      expect(winners).to.deep.equal([1n, 2n, 3n]);
    });

    it("handles a two-way tie with a trailing candidate", async () => {
      const { voteChain, voter1, voter2, startTime, endTime } = await loadFixture(electionsFixture);
      await time.increaseTo(startTime + 1);

      await voteChain.connect(voter1).vote(1, 1);
      await voteChain.connect(voter2).vote(1, 3);

      await time.increaseTo(endTime + 1);

      const [, counts, winners] = await voteChain.getResults(1);
      expect(counts).to.deep.equal([1n, 0n, 1n]);
      expect(winners).to.deep.equal([1n, 3n]);
    });

    it("returns an empty winner list when nobody voted", async () => {
      const { voteChain, endTime } = await loadFixture(electionsFixture);
      await time.increaseTo(endTime + 1);

      const [ids, counts, winners] = await voteChain.getResults(1);
      expect(ids).to.deep.equal([1n, 2n, 3n]);
      expect(counts).to.deep.equal([0n, 0n, 0n]);
      expect(winners.length).to.equal(0);
    });

    it("returns empty arrays for an election that never got candidates", async () => {
      const { voteChain } = await loadFixture(deployFixture);
      const startTime = (await time.latest()) + LEAD;
      const endTime = startTime + VOTING_LEN;
      await voteChain.createElection("Empty", "", startTime, endTime, 0, OPEN);
      await time.increaseTo(endTime + 1);

      const [ids, counts, winners] = await voteChain.getResults(1);
      expect(ids.length).to.equal(0);
      expect(counts.length).to.equal(0);
      expect(winners.length).to.equal(0);
    });
  });

  // -------------------------------------------------------------------
  describe("End-to-end", () => {
    it("runs a full Sealed election from Setup to results", async () => {
      const { voteChain, voter1, voter2, voter3, startTime, endTime, revealEndTime, sealedId } =
        await loadFixture(electionsFixture);

      expect(await voteChain.getPhase(sealedId)).to.equal(PHASE_SETUP);
      await time.increaseTo(startTime + 1);

      await voteChain.connect(voter1).commitVote(sealedId, commitmentOf(sealedId, 3, SALT_A, voter1.address));
      await voteChain.connect(voter2).commitVote(sealedId, commitmentOf(sealedId, 3, SALT_B, voter2.address));
      await voteChain.connect(voter3).commitVote(sealedId, commitmentOf(sealedId, 1, SALT_C, voter3.address));

      expect((await voteChain.getCandidates(sealedId)).map((c) => c.voteCount)).to.deep.equal([0n, 0n, 0n]);

      await time.increaseTo(endTime + 1);
      await voteChain.connect(voter1).revealVote(sealedId, 3, SALT_A);
      await voteChain.connect(voter2).revealVote(sealedId, 3, SALT_B);
      await voteChain.connect(voter3).revealVote(sealedId, 1, SALT_C);

      await time.increaseTo(revealEndTime + 1);

      const [ids, counts, winners] = await voteChain.getResults(sealedId);
      expect(ids).to.deep.equal([1n, 2n, 3n]);
      expect(counts).to.deep.equal([1n, 0n, 2n]);
      expect(winners).to.deep.equal([3n]);
      expect((await voteChain.getElection(sealedId)).totalVotes).to.equal(3n);
    });

    it("keeps two elections independent", async () => {
      const { voteChain, voter1, startTime, endTime, openId, sealedId } = await loadFixture(electionsFixture);
      await time.increaseTo(startTime + 1);

      await voteChain.connect(voter1).vote(openId, 1);
      await voteChain.connect(voter1).commitVote(sealedId, commitmentOf(sealedId, 2, SALT_A, voter1.address));

      expect((await voteChain.getVoterStatus(openId, voter1.address)).voted).to.equal(true);
      expect((await voteChain.getVoterStatus(sealedId, voter1.address)).voted).to.equal(true);

      await time.increaseTo(endTime + 1);
      const [, openCounts] = await voteChain.getResults(openId);
      expect(openCounts).to.deep.equal([1n, 0n, 0n]);
    });
  });

  // -------------------------------------------------------------------
  describe("Security and edge cases", () => {
    it("reverts InvalidTimes instead of arithmetic overflow on extreme uint256 timestamps", async () => {
      const { voteChain } = await loadFixture(deployFixture);
      const max = ethers.MaxUint256;

      await expect(voteChain.createElection("Overflow", "", max, max, 0, OPEN)).to.be.revertedWithCustomError(
        voteChain,
        "InvalidTimes"
      );

      const startTime = (await time.latest()) + LEAD;
      await expect(
        voteChain.createElection("EndBeforeStart", "", startTime, startTime - 1, 0, OPEN)
      ).to.be.revertedWithCustomError(voteChain, "InvalidTimes");

      await expect(
        voteChain.createElection("Overflow Sealed", "", startTime, max, max, SEALED)
      ).to.be.revertedWithCustomError(voteChain, "InvalidTimes");

      await expect(
        voteChain.createElection("RevealBeforeEnd", "", startTime, startTime + VOTING_LEN, startTime, SEALED)
      ).to.be.revertedWithCustomError(voteChain, "InvalidTimes");
    });

    it("rejects cross-election commitment replay in Sealed mode", async () => {
      const { voteChain, voter1, voter2, voter3 } = await loadFixture(deployFixture);
      const startTime = (await time.latest()) + LEAD;
      const endTime = startTime + VOTING_LEN;
      const revealEndTime = endTime + REVEAL_LEN;

      await voteChain.createElection("Sealed A", "", startTime, endTime, revealEndTime, SEALED);
      await voteChain.addCandidates(1, ["A", "B"], ["", ""]);
      await voteChain.registerVoters(1, [voter1.address, voter2.address]);

      await voteChain.createElection("Sealed B", "", startTime, endTime, revealEndTime, SEALED);
      await voteChain.addCandidates(2, ["X", "Y"], ["", ""]);
      await voteChain.registerVoters(2, [voter1.address, voter3.address]);

      await time.increaseTo(startTime + 1);

      // Commitment created for election 1 is submitted to election 2.
      const commitmentFor1 = commitmentOf(1, 1, SALT_A, voter1.address);
      await voteChain.connect(voter1).commitVote(2, commitmentFor1);

      await time.increaseTo(endTime + 1);
      await expect(voteChain.connect(voter1).revealVote(2, 1, SALT_A)).to.be.revertedWithCustomError(
        voteChain,
        "InvalidCommitment"
      );
    });

    it("allows re-registering a voter removed during Setup and lets them vote", async () => {
      const { voteChain, voter1, startTime, openId } = await loadFixture(electionsFixture);

      await voteChain.removeVoter(openId, voter1.address);
      expect(await voteChain.isVoterRegistered(openId, voter1.address)).to.equal(false);

      await voteChain.registerVoters(openId, [voter1.address]);
      expect(await voteChain.isVoterRegistered(openId, voter1.address)).to.equal(true);

      await time.increaseTo(startTime + 1);
      await expect(voteChain.connect(voter1).vote(openId, 1)).to.emit(voteChain, "VoteCast");
    });

    it("prevents outsiders from granting themselves admin roles or sending ETH", async () => {
      const { voteChain, outsider } = await loadFixture(deployFixture);
      const adminRole = await voteChain.ELECTION_ADMIN_ROLE();

      await expect(voteChain.connect(outsider).grantRole(adminRole, outsider.address)).to.be.revertedWithCustomError(
        voteChain,
        "AccessControlUnauthorizedAccount"
      );

      await expect(
        outsider.sendTransaction({ to: await voteChain.getAddress(), value: ethers.parseEther("1") })
      ).to.be.reverted;
    });
  });
});

/** Deterministic non-zero addresses for batch-size tests. */
function fakeAddresses(count: number, offset: number): string[] {
  return Array.from({ length: count }, (_, i) =>
    ethers.getAddress("0x" + (i + offset).toString(16).padStart(40, "0"))
  );
}
