// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract ZKRegistry {

    address public owner;
    bytes32 public currentRoot;

    event RootUpdated(bytes32 newRoot);

    constructor(bytes32 _initialRoot) {
        owner = msg.sender;
        currentRoot = _initialRoot;
    }

    function updateRoot(bytes32 _newRoot) external {
        require(msg.sender == owner, "Not owner");
        currentRoot = _newRoot;
        emit RootUpdated(_newRoot);
    }
}

