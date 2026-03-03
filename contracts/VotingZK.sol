// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

// =========================================
// INTERFACES
// =========================================

interface IVerifier {
    function verifyProof(
        uint256[2] memory _a,
        uint256[2][2] memory _b,
        uint256[2] memory _c,
        uint256[3] memory _input
    ) external view returns (bool);
}

interface IHereticZKSBT {
    function balanceOf(address owner) external view returns (uint256);
}

// =========================================
// CONTRACT
// =========================================

contract VotingZK {

    // =========================================
    // STATE
    // =========================================

    IVerifier public verifier;
    IHereticZKSBT public sbt;

    uint256 public proposalCount;
    uint256 public quorum = 10;

    address public owner;

    struct Proposal {
        address creator;
        bytes32 merkleRoot;
        uint256 yesVotes;
        uint256 noVotes;
        uint256 startTime;
        uint256 endTime;
        bool active;
    }

    mapping(uint256 => Proposal) public proposals;

    // proposalId => nullifierHash => used
    mapping(uint256 => mapping(bytes32 => bool)) public nullifierUsed;

    // address => currently active proposalId
    mapping(address => uint256) public activeProposal;

    // =========================================
    // EVENTS
    // =========================================

    event ProposalCreated(
        uint256 indexed proposalId,
        address indexed creator,
        bytes32 merkleRoot,
        uint256 startTime,
        uint256 endTime
    );

    event VoteCast(
        uint256 indexed proposalId,
        uint8 choice
    );

    event ProposalStopped(uint256 indexed proposalId);

    // =========================================
    // MODIFIERS
    // =========================================

    modifier onlyOwner() {
        require(msg.sender == owner, "Not owner");
        _;
    }

    modifier onlySBT() {
        require(
            sbt.balanceOf(msg.sender) > 0,
            "Not SBT holder"
        );
        _;
    }

    // =========================================
    // CONSTRUCTOR
    // =========================================

    constructor(address _verifier, address _sbt) {
        require(_verifier != address(0), "Invalid verifier");
        require(_sbt != address(0), "Invalid SBT");

        verifier = IVerifier(_verifier);
        sbt = IHereticZKSBT(_sbt);
        owner = msg.sender;
    }

    // =========================================
    // CREATE PROPOSAL (SBT GATED + 1 ACTIVE LIMIT)
    // =========================================

    function createProposal(
        bytes32 _merkleRoot,
        uint256 _duration
    ) external onlySBT {

        require(_duration > 0, "Invalid duration");
        require(_merkleRoot != bytes32(0), "Invalid root");
        require(
            activeProposal[msg.sender] == 0,
            "Active proposal exists"
        );

        proposalCount++;

        proposals[proposalCount] = Proposal({
            creator: msg.sender,
            merkleRoot: _merkleRoot,
            yesVotes: 0,
            noVotes: 0,
            startTime: block.timestamp,
            endTime: block.timestamp + _duration,
            active: true
        });

        activeProposal[msg.sender] = proposalCount;

        emit ProposalCreated(
            proposalCount,
            msg.sender,
            _merkleRoot,
            block.timestamp,
            block.timestamp + _duration
        );
    }

    // =========================================
    // VOTE (SBT GATED + ZK VERIFIED)
    // =========================================

    function vote(
        uint256 proposalId,
        uint256[2] memory _a,
        uint256[2][2] memory _b,
        uint256[2] memory _c,
        uint256[3] memory _input
    ) external onlySBT {

        Proposal storage proposal = proposals[proposalId];

        require(proposal.active, "Proposal inactive");
        require(block.timestamp >= proposal.startTime, "Not started");
        require(block.timestamp <= proposal.endTime, "Voting ended");

        // _input layout:
        // [0] = nullifierHash
        // [1] = voteChoice (1 yes, 0 no)
        // [2] = merkleRoot

        require(
            _input[2] == uint256(proposal.merkleRoot),
            "Invalid root"
        );

        bytes32 nullifierHash = bytes32(_input[0]);

        require(
            !nullifierUsed[proposalId][nullifierHash],
            "Already voted"
        );

        require(
            verifier.verifyProof(_a, _b, _c, _input),
            "Invalid proof"
        );

        nullifierUsed[proposalId][nullifierHash] = true;

        if (_input[1] == 1) {
            proposal.yesVotes++;
            emit VoteCast(proposalId, 1);
        } else {
            proposal.noVotes++;
            emit VoteCast(proposalId, 0);
        }
    }

    // =========================================
    // EMERGENCY STOP
    // =========================================

    function stopProposal(uint256 proposalId) external onlyOwner {

        Proposal storage proposal = proposals[proposalId];
        require(proposal.active, "Already stopped");

        proposal.active = false;

        // reset creator activeProposal
        activeProposal[proposal.creator] = 0;

        emit ProposalStopped(proposalId);
    }

    // =========================================
    // AUTO CLOSE (after endTime)
    // =========================================

    function closeProposal(uint256 proposalId) external {

        Proposal storage proposal = proposals[proposalId];

        require(block.timestamp > proposal.endTime, "Still active");
        require(proposal.active, "Already closed");

        proposal.active = false;

        // reset creator activeProposal
        activeProposal[proposal.creator] = 0;
    }

    // =========================================
    // VIEW HELPERS
    // =========================================

    function getProposal(uint256 id)
        external
        view
        returns (
            address creator,
            bytes32 root,
            uint256 yes,
            uint256 no,
            uint256 start,
            uint256 end,
            bool active
        )
    {
        Proposal memory p = proposals[id];
        return (
            p.creator,
            p.merkleRoot,
            p.yesVotes,
            p.noVotes,
            p.startTime,
            p.endTime,
            p.active
        );
    }

    function isPassed(uint256 id)
        external
        view
        returns (bool)
    {
        Proposal memory p = proposals[id];
        uint256 total = p.yesVotes + p.noVotes;

        return total >= quorum && p.yesVotes > p.noVotes;
    }

    function getTotalVotes(uint256 id)
        external
        view
        returns (uint256)
    {
        Proposal memory p = proposals[id];
        return p.yesVotes + p.noVotes;
    }
}
