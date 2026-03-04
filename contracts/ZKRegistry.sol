```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract ZKRegistry {

    address public owner;

    bytes32 public currentRoot;

    mapping(bytes32 => bool) public validRoots;

    event RootUpdated(bytes32 newRoot);

    constructor(bytes32 _initialRoot) {
        owner = msg.sender;
        currentRoot = _initialRoot;
        validRoots[_initialRoot] = true;
    }

    function updateRoot(bytes32 _newRoot) external {
        require(msg.sender == owner, "Not owner");

        currentRoot = _newRoot;
        validRoots[_newRoot] = true;

        emit RootUpdated(_newRoot);
    }

    function isValidRoot(bytes32 root) external view returns (bool) {
        return validRoots[root];
    }
}
```

