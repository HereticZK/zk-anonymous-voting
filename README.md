# HereticZK — Anonymous Voting Protocol

Sybil-resistant anonymous voting prototype powered by **Semaphore** zero-knowledge proofs, **ERC-5192** Soulbound Tokens (`HereticZKSBT`), a gasless relayer, and a **Goldsky** subgraph on **Base Sepolia**.

## Architecture Overview

- **Smart Contracts (`contracts/`):**
  - `SemaphoreVoting.sol` & `SemaphoreVerifier.sol`: Anonymous vote submission and zero-knowledge proof verification.
  - `HereticZKSBT.sol`: Non-transferable / Soulbound eligibility tokens (ERC-5192) with EIP-712 claim & revocation support.
  - `BatchVote.sol`: Batch voting execution helper.
- **Gasless Relayer (`relayer/`):** Submits user voting transactions so voters do not need to pay gas directly.
- **Indexing (`subgraph/`):** Indexes on-chain proposals, identities, and vote events via Goldsky.
- **Deployment & Testing (`scripts/`, `ignition/`, `test/`):** Hardhat deployment modules, scripts, and test suites targeting Base Sepolia (`chainId: 84532`).

## Local Setup

1. Install root dependencies:
   ```bash
   npm install
