// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@semaphore-protocol/contracts/interfaces/ISemaphore.sol";
import "@semaphore-protocol/contracts/base/SemaphoreGroups.sol";
import "@semaphore-protocol/contracts/Semaphore.sol";

interface ISBT {
    function balanceOf(address user) external view returns (uint256);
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
	
    mapping(uint256 => bool) public nullifierHashes;
mapping(address => bool) public hasJoined;

    event ProposalCreated(
        uint256 indexed proposalId,
        address creator,
        uint256 start,
        uint256 end
    );

    event VoteCast(
        uint256 indexed proposalId,
        uint256 vote,
        uint256 nullifierHash
    );

    constructor(
        address semaphoreAddress,
        address sbtAddress,
        uint256 _groupId
    ) {
        semaphore = ISemaphore(semaphoreAddress);
        sbt = ISBT(sbtAddress);
        groupId = _groupId;
    }

    // join semaphore group if user owns SBT
    function joinGroup(uint256 identityCommitment) external {

    require(
        sbt.balanceOf(msg.sender) > 0,
        "SBT required"
    );

    require(
        !hasJoined[msg.sender],
        "Already joined"
    );

    semaphore.addMember(
        groupId,
        identityCommitment
    );

    hasJoined[msg.sender] = true;
}

    function createProposal(uint256 duration) external {

        require(
            sbt.balanceOf(msg.sender) > 0,
            "SBT required"
        );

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
            msg.sender,
            block.timestamp,
            block.timestamp + duration
        );
    }

    function vote(
    uint256 proposalId,
    ISemaphore.SemaphoreProof calldata proof,
    uint256 voteChoice
) external {

    Proposal storage p = proposals[proposalId];

    require(p.active, "Proposal inactive");
    require(block.timestamp >= p.start, "Voting not started");
    require(block.timestamp <= p.end, "Voting ended");

    require(
        !nullifierHashes[proof.nullifier],
        "Already voted"
    );

    semaphore.verifyProof(groupId, proof);

    nullifierHashes[proof.nullifier] = true;

    if (voteChoice == 1) {
        p.yes++;
    } else {
        p.no++;
    }

    emit VoteCast(
        proposalId,
        voteChoice,
        proof.nullifier
    );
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
