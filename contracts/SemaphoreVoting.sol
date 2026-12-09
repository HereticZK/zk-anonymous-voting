// SPDX-License-Identifier: MIT
pragma solidity ^0.8.23;

import "@semaphore-protocol/contracts/interfaces/ISemaphore.sol";

interface ISBT {

    function balanceOf(address user)
        external
        view
        returns (uint256);

    function isEligible(address user)
        external
        view
        returns (bool);
}

contract SemaphoreVoting {

    ISemaphore public semaphore;
    ISBT public sbt;

    uint256 public groupId;

    struct Proposal {
        address creator;
        uint256 yes;
        uint256 no;
        uint256 start;
        uint256 end;
        bool active;
    }

    uint256 public proposalCount;

    mapping(uint256 => Proposal) public proposals;
    mapping(uint256 => bool) public nullifiers;
    mapping(address => bool) public hasJoined;
    mapping(address => uint256) public lastProposalTime;

    event ProposalCreated(uint256 proposalId, address creator);
    event VoteCast(uint256 proposalId, uint256 vote);

    constructor(
        address semaphoreAddress,
        address sbtAddress
    ) {
        semaphore = ISemaphore(semaphoreAddress);
        sbt = ISBT(sbtAddress);

        groupId = semaphore.createGroup();
    }

    function joinGroup(uint256 identityCommitment) external {
        require(sbt.balanceOf(msg.sender) > 0, "SBT required");
        require(!hasJoined[msg.sender], "Already joined");

        semaphore.addMember(groupId, identityCommitment);

        hasJoined[msg.sender] = true;
    }

    function createProposal(uint256 duration) external {

    require(
        sbt.isEligible(msg.sender),
        "Not eligible"
    );

    require(
        block.timestamp >= lastProposalTime[msg.sender] + 1 days,
        "Proposal cooldown"
    );

    lastProposalTime[msg.sender] = block.timestamp;

    proposalCount++;

    proposals[proposalCount] = Proposal({
        creator: msg.sender,
        yes: 0,
        no: 0,
        start: block.timestamp,
        end: block.timestamp + duration,
        active: true
    });

    emit ProposalCreated(
        proposalCount,
        msg.sender
    );
}

    function vote(
        uint256 proposalId,
        uint256 merkleRoot,
        uint256 nullifierHash,
        uint256 voteChoice,
        uint256[8] calldata proof
    ) external {
        Proposal storage p = proposals[proposalId];

        require(p.active, "Inactive proposal");
        require(block.timestamp <= p.end, "Voting ended");
        require(!nullifiers[nullifierHash], "Already voted");

        ISemaphore.SemaphoreProof memory semaphoreProof =
            ISemaphore.SemaphoreProof({
                merkleTreeDepth: 20,
                merkleTreeRoot: merkleRoot,
                nullifier: nullifierHash,
                message: voteChoice,
                scope: proposalId,
                points: proof
            });

        semaphore.verifyProof(groupId, semaphoreProof);

        nullifiers[nullifierHash] = true;

        if (voteChoice == 1) {
            p.yes++;
        } else {
            p.no++;
        }

        emit VoteCast(proposalId, voteChoice);
    }

    function getProposal(uint256 proposalId)
        external
        view
        returns (
            address creator,
            uint256 yes,
            uint256 no,
            uint256 start,
            uint256 end,
            bool active
        )
    {
        Proposal memory p = proposals[proposalId];

        return (
            p.creator,
            p.yes,
            p.no,
            p.start,
            p.end,
            p.active
        );
    }
}
