// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";

contract HereticZKSBT is ERC721, Ownable, EIP712, ReentrancyGuard {

    using ECDSA for bytes32;

    // =============================================================
    // METADATA (PASTE CID METADATA DI SINI)
    // =============================================================

    string private constant TOKEN_URI =
        "ipfs://bafkreiaupj26lhx5udfn246g53xyxqvrzebzccla5ckeaxicvkzcbrhopq";

    // =============================================================
    // STATE
    // =============================================================

    uint256 public tokenIdCounter;
    address public signer;

    mapping(address => bool) public hasMinted;
    mapping(address => bool) public isRevoked;
    mapping(address => uint256) public nonces;
    mapping(address => uint256) public ownedTokenId;

    bytes32 private constant CLAIM_TYPEHASH =
        keccak256("Claim(address user,uint256 nonce,uint256 deadline)");

    // =============================================================
    // EVENTS
    // =============================================================

    event Claimed(address indexed user, uint256 tokenId);
    event Revoked(address indexed user, uint256 tokenId);
    event SignerUpdated(address indexed oldSigner, address indexed newSigner);

    // =============================================================
    // CONSTRUCTOR
    // =============================================================

    constructor(address _signer)
        ERC721("HereticZK Soulbound", "HZK-SBT")
        EIP712("HereticZKSBT", "1")
    {
        require(_signer != address(0), "Invalid signer");
        signer = _signer;
    }

    // =============================================================
    // TOKEN URI
    // =============================================================

    function tokenURI(uint256) public pure override returns (string memory) {
        return TOKEN_URI;
    }

    // =============================================================
    // ADMIN
    // =============================================================

    function setSigner(address _newSigner) external onlyOwner {
        require(_newSigner != address(0), "Invalid signer");
        address old = signer;
        signer = _newSigner;
        emit SignerUpdated(old, _newSigner);
    }

    function revoke(address user) external onlyOwner {
        require(!isRevoked[user], "Already revoked");
        require(hasMinted[user], "Never minted");
        require(balanceOf(user) > 0, "No active token");

        uint256 tokenId = ownedTokenId[user];

        isRevoked[user] = true;
        _burn(tokenId);

        emit Revoked(user, tokenId);
    }

    // =============================================================
    // CLAIM
    // =============================================================

    function claim(
        uint256 deadline,
        bytes calldata signature
    ) external nonReentrant {

        require(!hasMinted[msg.sender], "Already claimed");
        require(!isRevoked[msg.sender], "Revoked");
        require(block.timestamp <= deadline, "Signature expired");

        uint256 nonce = nonces[msg.sender];

        bytes32 structHash = keccak256(
            abi.encode(
                CLAIM_TYPEHASH,
                msg.sender,
                nonce,
                deadline
            )
        );

        bytes32 digest = _hashTypedDataV4(structHash);

        address recovered = ECDSA.recover(digest, signature);
        require(recovered == signer, "Invalid signature");

        nonces[msg.sender]++;
        hasMinted[msg.sender] = true;

        tokenIdCounter++;
        ownedTokenId[msg.sender] = tokenIdCounter;

        _safeMint(msg.sender, tokenIdCounter);

        emit Claimed(msg.sender, tokenIdCounter);
    }

    // =============================================================
    // SOULBOUND (OZ v4 WAY)
    // =============================================================

    function _beforeTokenTransfer(
        address from,
        address to,
        uint256 tokenId,
        uint256 batchSize
    ) internal override {
        super._beforeTokenTransfer(from, to, tokenId, batchSize);

        // block transfers (allow mint and burn only)
        if (from != address(0) && to != address(0)) {
            revert("HereticZK: soulbound");
        }
    }
}
