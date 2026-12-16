// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

/**
 * @title VoteChain
 * @author VoteChain project (academic prototype)
 * @notice Decentralized institutional voting for student councils, faculty bodies and
 *         co-operatives. The contract enforces election rules on-chain: candidate
 *         registration, voting windows, authorized-voter lists and one vote per
 *         registered wallet per election.
 *
 * @dev Two ballot modes:
 *      - Open   : the voter calls {vote} directly. The choice and the running tallies are
 *                 PUBLIC AND READABLE ON-CHAIN AT ALL TIMES. Anybody can read candidate
 *                 voteCount through {getCandidates} while voting is still open, and the
 *                 VoteCast event exposes the voter/candidate pair. Open mode gives
 *                 transparency, not ballot secrecy.
 *      - Sealed : commit-reveal. During the voting window the voter submits only
 *                 keccak256(abi.encode(electionId, candidateId, salt, voter)). Nothing about
 *                 the choice is stored on-chain until the reveal window, so tallies stay
 *                 hidden while voting is open. Only Sealed mode hides choices during voting;
 *                 after the reveal window every revealed ballot is public as well.
 *
 *      Identity verification happens OFF-CHAIN. An election admin checks institutional
 *      identity and then registers the approved wallet addresses with {registerVoters}.
 *
 *      Security notes: checks-effects-interactions everywhere, no payable functions, no
 *      external calls, no delegatecall, no tx.origin, no loops over unbounded user input
 *      (every batch is explicitly capped).
 *
 *      This is an academic prototype. It is NOT a certified election system: chain
 *      timestamps are miner-influenced within seconds, admins are trusted for the voter
 *      roll, and coercion resistance is out of scope.
 */
contract VoteChain is AccessControl {
    // ---------------------------------------------------------------------
    // Roles
    // ---------------------------------------------------------------------

    /// @notice Role allowed to create elections. The deployer receives it at construction.
    bytes32 public constant ELECTION_ADMIN_ROLE = keccak256("ELECTION_ADMIN_ROLE");

    // ---------------------------------------------------------------------
    // Limits (hard caps, enforced with LimitExceeded)
    // ---------------------------------------------------------------------

    /// @notice Maximum candidates per election.
    uint256 public constant MAX_CANDIDATES = 20;
    /// @notice Maximum addresses accepted in a single {registerVoters} call.
    uint256 public constant MAX_VOTERS_PER_CALL = 200;
    /// @notice Maximum title length in bytes.
    uint256 public constant MAX_TITLE_BYTES = 100;
    /// @notice Maximum description length in bytes.
    uint256 public constant MAX_DESCRIPTION_BYTES = 500;
    /// @notice Maximum candidate name length in bytes.
    uint256 public constant MAX_CANDIDATE_NAME_BYTES = 64;
    /// @notice Maximum candidate info length in bytes.
    uint256 public constant MAX_CANDIDATE_INFO_BYTES = 200;
    /// @notice Minimum voting window in seconds.
    uint256 public constant MIN_VOTING_WINDOW = 300;
    /// @notice Minimum reveal window in seconds (Sealed mode only).
    uint256 public constant MIN_REVEAL_WINDOW = 300;
    /// @notice Candidates required before any ballot can be cast or committed.
    uint256 public constant MIN_CANDIDATES_TO_VOTE = 2;

    // ---------------------------------------------------------------------
    // Types
    // ---------------------------------------------------------------------

    /// @notice Ballot mode. Open = direct public vote, Sealed = commit-reveal.
    enum BallotMode {
        Open,
        Sealed
    }

    /// @notice Lifecycle phase derived from block.timestamp and the cancelled flag.
    enum Phase {
        Setup,
        Voting,
        Reveal,
        Ended,
        Cancelled
    }

    /// @notice Full election record returned by {getElection}.
    struct Election {
        uint256 id;
        string title;
        string description;
        uint256 startTime;
        uint256 endTime;
        uint256 revealEndTime;
        BallotMode ballotMode;
        address creator;
        bool cancelled;
        uint256 candidateCount;
        uint256 registeredVoterCount;
        uint256 totalVotes;
        uint256 totalCommits;
    }

    /// @notice A candidate inside one election. Ids start at 1.
    struct Candidate {
        uint256 id;
        string name;
        string info;
        uint256 voteCount;
    }

    // ---------------------------------------------------------------------
    // Storage
    // ---------------------------------------------------------------------

    /// @dev Number of elections created so far. Election ids are 1..._electionCount.
    uint256 private _electionCount;

    /// @dev electionId => election record.
    mapping(uint256 => Election) private _elections;

    /// @dev electionId => candidate list (array index i holds candidate id i + 1).
    mapping(uint256 => Candidate[]) private _candidates;

    /// @dev electionId => voter => registered on the roll.
    mapping(uint256 => mapping(address => bool)) private _registered;

    /// @dev electionId => voter => has voted (Open) or committed (Sealed).
    mapping(uint256 => mapping(address => bool)) private _hasVoted;

    /// @dev electionId => voter => has revealed (Sealed only).
    mapping(uint256 => mapping(address => bool)) private _hasRevealed;

    /// @dev electionId => voter => commitment hash (Sealed only).
    mapping(uint256 => mapping(address => bytes32)) private _commitments;

    // ---------------------------------------------------------------------
    // Events
    // ---------------------------------------------------------------------

    /// @notice Emitted once per created election.
    event ElectionCreated(
        uint256 indexed electionId,
        address indexed creator,
        string title,
        uint8 ballotMode,
        uint256 startTime,
        uint256 endTime,
        uint256 revealEndTime
    );

    /// @notice Emitted once per added candidate.
    event CandidateAdded(uint256 indexed electionId, uint256 indexed candidateId, string name);

    /// @notice Emitted the first time an address is added to an election roll.
    event VoterRegistered(uint256 indexed electionId, address indexed voter);

    /// @notice Emitted when an address is removed from an election roll.
    event VoterRemoved(uint256 indexed electionId, address indexed voter);

    /// @notice Emitted when the schedule of an election changes.
    event ElectionUpdated(uint256 indexed electionId, uint256 startTime, uint256 endTime, uint256 revealEndTime);

    /// @notice Emitted when an election is cancelled. Cancellation is permanent.
    event ElectionCancelled(uint256 indexed electionId);

    /// @notice Emitted on a direct Open-mode vote. Reveals the voter/candidate pair by design.
    event VoteCast(uint256 indexed electionId, address indexed voter, uint256 indexed candidateId);

    /// @notice Emitted on a Sealed-mode commitment. Reveals nothing about the choice.
    event VoteCommitted(uint256 indexed electionId, address indexed voter, bytes32 commitment);

    /// @notice Emitted when a Sealed-mode ballot is revealed and counted.
    event VoteRevealed(uint256 indexed electionId, address indexed voter, uint256 indexed candidateId);

    // ---------------------------------------------------------------------
    // Errors
    // ---------------------------------------------------------------------

    /// @notice Caller lacks the required role or is not the election creator.
    error NotAuthorized();
    /// @notice Election id is 0 or greater than {electionCount}.
    error InvalidElection();
    /// @notice The election is not in the phase this action requires.
    error WrongPhase();
    /// @notice Address is not on the election roll (or is the zero address).
    error NotRegistered();
    /// @notice The voter already voted (Open) or already committed (Sealed).
    error AlreadyVoted();
    /// @notice Candidate id is 0 or greater than the election candidate count.
    error InvalidCandidate();
    /// @notice Schedule violates the start/end/reveal rules.
    error InvalidTimes();
    /// @notice Commitment is zero, or the reveal does not hash to the stored commitment.
    error InvalidCommitment();
    /// @notice The voter already revealed this ballot.
    error AlreadyRevealed();
    /// @notice No commitment was stored for this voter.
    error NotCommitted();
    /// @notice The election has fewer than {MIN_CANDIDATES_TO_VOTE} candidates.
    error ElectionNotReady();
    /// @notice A size limit was exceeded.
    error LimitExceeded();
    /// @notice Results are only available once the election has Ended.
    error ResultsNotAvailable();
    /// @notice The action does not exist in this ballot mode.
    error WrongBallotMode();
    /// @notice Empty string, empty array or mismatched array lengths.
    error EmptyInput();

    // ---------------------------------------------------------------------
    // Constructor
    // ---------------------------------------------------------------------

    /**
     * @notice Deploys VoteChain and grants the deployer both DEFAULT_ADMIN_ROLE and
     *         ELECTION_ADMIN_ROLE.
     */
    constructor() {
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(ELECTION_ADMIN_ROLE, msg.sender);
    }

    // ---------------------------------------------------------------------
    // Modifiers
    // ---------------------------------------------------------------------

    /// @dev Reverts {InvalidElection} when the id does not exist.
    modifier validElection(uint256 electionId) {
        if (electionId == 0 || electionId > _electionCount) revert InvalidElection();
        _;
    }

    /// @dev Reverts {NotAuthorized} unless the caller created the election or is a global admin.
    modifier onlyCreatorOrAdmin(uint256 electionId) {
        if (!hasRole(DEFAULT_ADMIN_ROLE, msg.sender)) {
            if (msg.sender != _elections[electionId].creator || !hasRole(ELECTION_ADMIN_ROLE, msg.sender)) {
                revert NotAuthorized();
            }
        }
        _;
    }

    /// @dev Reverts {WrongPhase} unless the election is still in Setup.
    modifier onlySetup(uint256 electionId) {
        if (getPhase(electionId) != Phase.Setup) revert WrongPhase();
        _;
    }

    // ---------------------------------------------------------------------
    // Admin: election lifecycle
    // ---------------------------------------------------------------------

    /**
     * @notice Creates a new election. Caller must hold ELECTION_ADMIN_ROLE.
     * @dev Open elections must pass revealEndTime = 0; Sealed elections need a reveal window
     *      of at least {MIN_REVEAL_WINDOW} seconds after endTime.
     * @param title Ballot title, 1..{MAX_TITLE_BYTES} bytes.
     * @param description Free text, up to {MAX_DESCRIPTION_BYTES} bytes (may be empty).
     * @param startTime Unix time when voting opens. Must be in the future.
     * @param endTime Unix time when voting closes. Must be >= startTime + {MIN_VOTING_WINDOW}.
     * @param revealEndTime Unix time when the reveal window closes (Sealed), or 0 (Open).
     * @param ballotMode Open or Sealed.
     * @return electionId The id of the new election (ids start at 1).
     */
    function createElection(
        string calldata title,
        string calldata description,
        uint256 startTime,
        uint256 endTime,
        uint256 revealEndTime,
        BallotMode ballotMode
    ) external returns (uint256 electionId) {
        if (!hasRole(ELECTION_ADMIN_ROLE, msg.sender)) revert NotAuthorized();

        uint256 titleLength = bytes(title).length;
        if (titleLength == 0) revert EmptyInput();
        if (titleLength > MAX_TITLE_BYTES) revert LimitExceeded();
        if (bytes(description).length > MAX_DESCRIPTION_BYTES) revert LimitExceeded();

        _validateTimes(startTime, endTime, revealEndTime, ballotMode);

        electionId = ++_electionCount;

        Election storage e = _elections[electionId];
        e.id = electionId;
        e.title = title;
        e.description = description;
        e.startTime = startTime;
        e.endTime = endTime;
        e.revealEndTime = revealEndTime;
        e.ballotMode = ballotMode;
        e.creator = msg.sender;

        emit ElectionCreated(electionId, msg.sender, title, uint8(ballotMode), startTime, endTime, revealEndTime);
    }

    /**
     * @notice Appends candidates to an election during Setup.
     * @dev Candidate ids are assigned sequentially starting at 1 and never reused.
     * @param electionId Target election.
     * @param names Candidate names, 1..{MAX_CANDIDATE_NAME_BYTES} bytes each.
     * @param infos Candidate info strings, up to {MAX_CANDIDATE_INFO_BYTES} bytes each.
     */
    function addCandidates(uint256 electionId, string[] calldata names, string[] calldata infos)
        external
        validElection(electionId)
        onlyCreatorOrAdmin(electionId)
        onlySetup(electionId)
    {
        uint256 count = names.length;
        if (count == 0 || count != infos.length) revert EmptyInput();

        Election storage e = _elections[electionId];
        uint256 startId = e.candidateCount;
        if (startId + count > MAX_CANDIDATES) revert LimitExceeded();

        for (uint256 i = 0; i < count; ++i) {
            uint256 nameLength = bytes(names[i]).length;
            if (nameLength == 0) revert EmptyInput();
            if (nameLength > MAX_CANDIDATE_NAME_BYTES) revert LimitExceeded();
            if (bytes(infos[i]).length > MAX_CANDIDATE_INFO_BYTES) revert LimitExceeded();

            uint256 candidateId = startId + i + 1;
            _candidates[electionId].push(Candidate({id: candidateId, name: names[i], info: infos[i], voteCount: 0}));

            emit CandidateAdded(electionId, candidateId, names[i]);
        }

        e.candidateCount = startId + count;
    }

    /**
     * @notice Adds verified wallet addresses to the election roll during Setup.
     * @dev Addresses already on the roll are skipped silently: no event, no count change.
     *      The zero address is rejected with {NotRegistered}.
     * @param electionId Target election.
     * @param voters Up to {MAX_VOTERS_PER_CALL} addresses.
     */
    function registerVoters(uint256 electionId, address[] calldata voters)
        external
        validElection(electionId)
        onlyCreatorOrAdmin(electionId)
        onlySetup(electionId)
    {
        uint256 count = voters.length;
        if (count == 0) revert EmptyInput();
        if (count > MAX_VOTERS_PER_CALL) revert LimitExceeded();

        uint256 added;
        for (uint256 i = 0; i < count; ++i) {
            address voter = voters[i];
            if (voter == address(0)) revert NotRegistered();
            if (_registered[electionId][voter]) continue;

            _registered[electionId][voter] = true;
            ++added;

            emit VoterRegistered(electionId, voter);
        }

        if (added > 0) {
            _elections[electionId].registeredVoterCount += added;
        }
    }

    /**
     * @notice Removes one address from the election roll during Setup.
     * @param electionId Target election.
     * @param voter Address to remove. Must currently be registered.
     */
    function removeVoter(uint256 electionId, address voter)
        external
        validElection(electionId)
        onlyCreatorOrAdmin(electionId)
        onlySetup(electionId)
    {
        if (!_registered[electionId][voter]) revert NotRegistered();

        _registered[electionId][voter] = false;
        _elections[electionId].registeredVoterCount -= 1;

        emit VoterRemoved(electionId, voter);
    }

    /**
     * @notice Reschedules an election during Setup. The same rules as {createElection} apply.
     * @param electionId Target election.
     * @param startTime New start time, must be in the future.
     * @param endTime New end time.
     * @param revealEndTime New reveal end time (Sealed) or 0 (Open).
     */
    function updateElectionTimes(uint256 electionId, uint256 startTime, uint256 endTime, uint256 revealEndTime)
        external
        validElection(electionId)
        onlyCreatorOrAdmin(electionId)
        onlySetup(electionId)
    {
        Election storage e = _elections[electionId];
        _validateTimes(startTime, endTime, revealEndTime, e.ballotMode);

        e.startTime = startTime;
        e.endTime = endTime;
        e.revealEndTime = revealEndTime;

        emit ElectionUpdated(electionId, startTime, endTime, revealEndTime);
    }

    /**
     * @notice Cancels an election during Setup. Permanent: the phase becomes Cancelled and no
     *         ballot can ever be cast, committed or revealed, and results stay unavailable.
     * @param electionId Target election.
     */
    function cancelElection(uint256 electionId)
        external
        validElection(electionId)
        onlyCreatorOrAdmin(electionId)
        onlySetup(electionId)
    {
        _elections[electionId].cancelled = true;

        emit ElectionCancelled(electionId);
    }

    // ---------------------------------------------------------------------
    // Voting: Open mode
    // ---------------------------------------------------------------------

    /**
     * @notice Casts a direct, publicly visible vote. Open mode only.
     * @dev The tally is updated immediately, so Open-mode results are readable on-chain
     *      while voting is still in progress. Use Sealed mode when that is unacceptable.
     * @param electionId Target election.
     * @param candidateId Candidate id, 1..candidateCount.
     */
    function vote(uint256 electionId, uint256 candidateId) external validElection(electionId) {
        Election storage e = _elections[electionId];

        if (e.ballotMode != BallotMode.Open) revert WrongBallotMode();
        if (getPhase(electionId) != Phase.Voting) revert WrongPhase();
        if (e.candidateCount < MIN_CANDIDATES_TO_VOTE) revert ElectionNotReady();
        if (!_registered[electionId][msg.sender]) revert NotRegistered();
        if (_hasVoted[electionId][msg.sender]) revert AlreadyVoted();
        if (candidateId == 0 || candidateId > e.candidateCount) revert InvalidCandidate();

        _hasVoted[electionId][msg.sender] = true;
        _candidates[electionId][candidateId - 1].voteCount += 1;
        e.totalVotes += 1;

        emit VoteCast(electionId, msg.sender, candidateId);
    }

    // ---------------------------------------------------------------------
    // Voting: Sealed mode (commit-reveal)
    // ---------------------------------------------------------------------

    /**
     * @notice Submits a hidden ballot. Sealed mode only.
     * @dev commitment = keccak256(abi.encode(electionId, candidateId, salt, msg.sender)).
     *      Binding the voter address into the hash stops a commitment being replayed by
     *      another account, and binding electionId stops cross-election replay.
     * @param electionId Target election.
     * @param commitment Non-zero commitment hash.
     */
    function commitVote(uint256 electionId, bytes32 commitment) external validElection(electionId) {
        Election storage e = _elections[electionId];

        if (e.ballotMode != BallotMode.Sealed) revert WrongBallotMode();
        if (getPhase(electionId) != Phase.Voting) revert WrongPhase();
        if (e.candidateCount < MIN_CANDIDATES_TO_VOTE) revert ElectionNotReady();
        if (!_registered[electionId][msg.sender]) revert NotRegistered();
        if (_hasVoted[electionId][msg.sender]) revert AlreadyVoted();
        if (commitment == bytes32(0)) revert InvalidCommitment();

        _hasVoted[electionId][msg.sender] = true;
        _commitments[electionId][msg.sender] = commitment;
        e.totalCommits += 1;

        emit VoteCommitted(electionId, msg.sender, commitment);
    }

    /**
     * @notice Opens a previously committed ballot during the reveal window and counts it.
     * @dev Ballots that are never revealed are never counted: totalCommits can exceed
     *      totalVotes. The salt must be the exact bytes32 used at commit time.
     * @param electionId Target election.
     * @param candidateId Candidate id chosen at commit time.
     * @param salt Random bytes32 used at commit time.
     */
    function revealVote(uint256 electionId, uint256 candidateId, bytes32 salt) external validElection(electionId) {
        Election storage e = _elections[electionId];

        if (e.ballotMode != BallotMode.Sealed) revert WrongBallotMode();
        if (getPhase(electionId) != Phase.Reveal) revert WrongPhase();
        if (!_hasVoted[electionId][msg.sender]) revert NotCommitted();
        if (_hasRevealed[electionId][msg.sender]) revert AlreadyRevealed();
        if (candidateId == 0 || candidateId > e.candidateCount) revert InvalidCandidate();

        bytes32 expected = keccak256(abi.encode(electionId, candidateId, salt, msg.sender));
        if (expected != _commitments[electionId][msg.sender]) revert InvalidCommitment();

        _hasRevealed[electionId][msg.sender] = true;
        _candidates[electionId][candidateId - 1].voteCount += 1;
        e.totalVotes += 1;

        emit VoteRevealed(electionId, msg.sender, candidateId);
    }

    // ---------------------------------------------------------------------
    // Views
    // ---------------------------------------------------------------------

    /// @notice Number of elections created so far. Valid ids are 1..electionCount().
    function electionCount() external view returns (uint256) {
        return _electionCount;
    }

    /**
     * @notice Returns the full record of one election.
     * @param electionId Target election.
     */
    function getElection(uint256 electionId) external view validElection(electionId) returns (Election memory) {
        return _elections[electionId];
    }

    /**
     * @notice Returns every candidate of an election, ordered by id.
     * @dev For Open elections voteCount is live during voting. For Sealed elections it stays
     *      zero until ballots are revealed.
     * @param electionId Target election.
     */
    function getCandidates(uint256 electionId) external view validElection(electionId) returns (Candidate[] memory) {
        return _candidates[electionId];
    }

    /**
     * @notice Current phase, derived from block.timestamp.
     * @dev Cancelled wins over everything. Open elections never enter Reveal.
     * @param electionId Target election.
     */
    function getPhase(uint256 electionId) public view validElection(electionId) returns (Phase) {
        Election storage e = _elections[electionId];

        if (e.cancelled) return Phase.Cancelled;
        if (block.timestamp < e.startTime) return Phase.Setup;
        if (block.timestamp < e.endTime) return Phase.Voting;
        if (e.ballotMode == BallotMode.Sealed && block.timestamp < e.revealEndTime) return Phase.Reveal;
        return Phase.Ended;
    }

    /**
     * @notice Whether an address is on the roll of an election.
     * @param electionId Target election.
     * @param voter Address to check.
     */
    function isVoterRegistered(uint256 electionId, address voter)
        external
        view
        validElection(electionId)
        returns (bool)
    {
        return _registered[electionId][voter];
    }

    /**
     * @notice Ballot status of one address.
     * @param electionId Target election.
     * @param voter Address to check.
     * @return registered True when the address is on the roll.
     * @return voted True when the address voted (Open) or committed (Sealed).
     * @return revealed True when a Sealed ballot has been revealed and counted.
     */
    function getVoterStatus(uint256 electionId, address voter)
        external
        view
        validElection(electionId)
        returns (bool registered, bool voted, bool revealed)
    {
        registered = _registered[electionId][voter];
        voted = _hasVoted[electionId][voter];
        revealed = _hasRevealed[electionId][voter];
    }

    /**
     * @notice Final results. Available only once the phase is Ended.
     * @dev Reverts {ResultsNotAvailable} in Setup, Voting, Reveal and Cancelled.
     * @param electionId Target election.
     * @return candidateIds Candidate ids, ascending.
     * @return voteCounts Counted votes per candidate, same order.
     * @return winnerIds Every candidate tied at the highest count. Empty when no vote was cast.
     */
    function getResults(uint256 electionId)
        external
        view
        validElection(electionId)
        returns (uint256[] memory candidateIds, uint256[] memory voteCounts, uint256[] memory winnerIds)
    {
        if (getPhase(electionId) != Phase.Ended) revert ResultsNotAvailable();

        Candidate[] storage list = _candidates[electionId];
        uint256 count = list.length;

        candidateIds = new uint256[](count);
        voteCounts = new uint256[](count);

        uint256 maxVotes;
        uint256 winnerCount;

        for (uint256 i = 0; i < count; ++i) {
            uint256 votes = list[i].voteCount;
            candidateIds[i] = list[i].id;
            voteCounts[i] = votes;

            if (votes > maxVotes) {
                maxVotes = votes;
                winnerCount = 1;
            } else if (votes == maxVotes && votes > 0) {
                ++winnerCount;
            }
        }

        if (maxVotes == 0) {
            return (candidateIds, voteCounts, new uint256[](0));
        }

        winnerIds = new uint256[](winnerCount);
        uint256 w;
        for (uint256 i = 0; i < count; ++i) {
            if (voteCounts[i] == maxVotes) {
                winnerIds[w] = candidateIds[i];
                ++w;
            }
        }
    }

    // ---------------------------------------------------------------------
    // Internal helpers
    // ---------------------------------------------------------------------

    /**
     * @dev Shared schedule validation for {createElection} and {updateElectionTimes}.
     *      Open elections must pass revealEndTime = 0 so the frontend never shows a reveal
     *      step for a mode that has none.
     */
    function _validateTimes(uint256 startTime, uint256 endTime, uint256 revealEndTime, BallotMode ballotMode)
        private
        view
    {
        if (startTime <= block.timestamp) revert InvalidTimes();
        if (endTime < startTime || endTime - startTime < MIN_VOTING_WINDOW) revert InvalidTimes();

        if (ballotMode == BallotMode.Sealed) {
            if (revealEndTime < endTime || revealEndTime - endTime < MIN_REVEAL_WINDOW) revert InvalidTimes();
        } else if (revealEndTime != 0) {
            revert InvalidTimes();
        }
    }
}
