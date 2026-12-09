# HereticZK — Anonymous Voting Protocol

Sybil-resistant anonymous voting prototype built with **Semaphore** zero-knowledge proofs, **ERC-5192** non-transferable Soulbound Tokens (`HereticZKSBT`), a gasless relayer, and a **Goldsky** subgraph targeting the **Base Sepolia** testnet (`chainId: 84532`).

## Key Features

- **Anonymous Voting with Semaphore:** Verifies zero-knowledge proofs on-chain while preventing double voting and keeping voter choices unlinkable to their identity.
- **Soulbound Eligibility (`HereticZKSBT.sol`):** Uses ERC-5192 Soulbound Tokens with EIP-712 claim and revocation mechanisms so voting eligibility stays bound and auditable.
- **Gasless Relayer (`relayer/`):** Submits voting transactions on behalf of users so participants do not need testnet ETH for gas during voting.
- **On-Chain Indexing (`subgraph/`):** Indexes proposals, group memberships, and vote activity via Goldsky for fast frontend queries.
- **Batch Vote Support (`BatchVote.sol`):** Supports grouped/batch voting workflows alongside standard vote execution.

## Repository Structure

```text
├── contracts/          # SemaphoreVoting, SemaphoreVerifier, HereticZKSBT, BatchVote, test mocks
├── relayer/            # Gasless relayer service, whitelist configuration, and scripts
├── subgraph/           # Goldsky subgraph schema, mappings, and manifest
├── scripts/            # Deployment, verification, and operational scripts
├── ignition/modules/   # Hardhat Ignition deployment modules
├── test/               # Contract and protocol test suites
└── hardhat.config.js   # Network and compiler configuration (Base Sepolia)

How It Works (High-Level Flow)
Eligibility & Identity: Eligible participants hold a non-transferable HereticZKSBT token and register a Semaphore identity commitment into the voting group.

Proof Generation: A voter generates a zero-knowledge proof client-side proving group membership and nullifier validity without revealing their identity or vote.

Gasless Submission: The proof and vote payload are forwarded through the relayer (or submitted directly) to SemaphoreVoting.sol on Base Sepolia.

Indexing & Results: Events are indexed by the Goldsky subgraph for querying proposals and tallies.

Local Setup
Prerequisites
Node.js (LTS recommended) and npm

A Base Sepolia RPC URL and a testnet deployer private key (never use mainnet keys with real funds)

Protocol Authorization
To participate in the HereticZK governance, your wallet must first be authorized to claim a Soulbound Token (SBT). This ensures a strict one-human, one-vote mechanism and prevents Sybil attacks.

01
Sybil Resistance
Access is strictly gated via invite codes to ensure only verified participants can generate a voting identity.

02
Soulbound Token
Once whitelisted, you can mint an ERC-5192 non-transferable token that acts as your permanent right to vote.

03
Privacy Preserved
Your wallet address is only used for the initial SBT claim. All subsequent votes are submitted anonymously via ZK proofs.

Demo & Security Notes
Testnet / Prototype Status: This repository is a prototype targeting the Base Sepolia testnet (chainId: 84532). Any mock verifier or test configuration included in the repo is intended for local testing/demonstration and has not undergone a formal third-party security audit for mainnet production.

<img width="1583" height="860" alt="image" src="https://github.com/user-attachments/assets/06893eee-49df-442f-96d7-44e455fea2f5" />




