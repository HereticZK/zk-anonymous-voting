// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract MockVerifier {

    function verifyProof(
        uint[2] memory,
        uint[2][2] memory,
        uint[2] memory,
        uint[] memory
    ) external pure returns (bool) {
        return true;
    }

}
