// SPDX-License-Identifier: MIT
pragma solidity ^0.8.23;

interface ISemaphoreVoting {
    function vote(
        uint256 proposalId,
        uint256 merkleRoot,
        uint256 nullifierHash,
        uint256 voteChoice,
        uint256[8] calldata proof
    ) external;
}

contract BatchVote {
    address public owner;

    constructor() {
        owner = msg.sender;
    }

    struct VotePayload {
        uint256 proposalId;
        uint256 merkleRoot;
        uint256 nullifierHash;
        uint256 voteChoice;
        uint256[8] proof;
    }

    /**
     * @dev Mengirim banyak suara dalam satu transaksi.
     * @param votingAddress Alamat kontrak SemaphoreVoting kamu.
     * @param votes Array dari struct VotePayload.
     */
    function executeBatch(
        address votingAddress, 
        VotePayload[] calldata votes
    ) external {
        // Dalam prinsip Zero Trust, siapa pun bisa memanggil ini 
        // selama Proof di dalamnya valid menurut kontrak utama.
        ISemaphoreVoting voting = ISemaphoreVoting(votingAddress);

        for (uint256 i = 0; i < votes.length; i++) {
            // Jika satu vote gagal, seluruh batch akan revert (Atomic)
            // Ini memastikan saldo Relayer aman dari data yang korup.
            voting.vote(
                votes[i].proposalId,
                votes[i].merkleRoot,
                votes[i].nullifierHash,
                votes[i].voteChoice,
                votes[i].proof
            );
        }
    }
}
