// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IVerifier {
    function verifyProof(
        uint256[2] memory _a,
        uint256[2][2] memory _b,
        uint256[2] memory _c,
        uint256[3] memory _input
    ) external view returns (bool);
}

interface IZKRegistry {
    function currentRoot() external view returns (bytes32);
}

contract VotingZK {

    IVerifier public verifier;
    IZKRegistry public registry;

    uint256 public yesVotes;
    uint256 public noVotes;

    mapping(bytes32 => bool) public nullifierUsed;

    constructor(address _verifier, address _registry) {
        verifier = IVerifier(_verifier);
        registry = IZKRegistry(_registry);
    }

    function vote(
        uint256[2] memory _a,
        uint256[2][2] memory _b,
        uint256[2] memory _c,
        uint256[3] memory _input
    ) external {

        require(
            verifier.verifyProof(_a,_b,_c,_input),
            "Invalid proof"
        );

        bytes32 nullifier = bytes32(_input[0]);
        uint256 voteChoice = _input[1];
        bytes32 root = bytes32(_input[2]);

        require(root == registry.currentRoot(), "Invalid Merkle root");
        require(!nullifierUsed[nullifier], "Already voted");
        require(voteChoice == 0 || voteChoice == 1, "Invalid vote");

        nullifierUsed[nullifier] = true;

        if (voteChoice == 1) {
            yesVotes++;
        } else {
            noVotes++;
        }
    }
}

