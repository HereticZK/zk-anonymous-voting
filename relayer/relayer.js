require("dotenv").config();

const express = require("express");
const cors = require("cors");
const rateLimit = require("express-rate-limit");
const { ethers } = require("ethers");
const fs = require("fs");
const path = require("path");

const app = express();

/* ==============================
   BASIC HARDENING & CONFIG
============================== */
app.set("trust proxy", false);
app.use((req, res, next) => {
  res.setHeader("X-Powered-By", "hidden");
  next();
});
app.use(express.json({ limit: "50kb" }));
app.use(cors());

const limiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use("/relay", limiter);
app.use("/api", limiter);

const CHAIN_ID = 84532;
const NETWORK = { name: "base-sepolia", chainId: CHAIN_ID };
const PORT = Number(process.env.PORT || 3001);

const PUBLIC_LOG_RPC = "https://base-sepolia-rpc.publicnode.com";
const RPC_PRIMARY = process.env.RPC_PRIMARY || PUBLIC_LOG_RPC;

const VOTING_ADDRESS = process.env.VOTING_ADDRESS;
const BATCH_VOTE_ADDRESS = process.env.BATCH_VOTE_ADDRESS;
const SEMAPHORE_ADDRESS = process.env.SEMAPHORE_ADDRESS;
const SBT_ADDRESS = process.env.SBT_ADDRESS;
const SEMAPHORE_SUBGRAPH_URL = process.env.SEMAPHORE_SUBGRAPH_URL;

const SEMAPHORE_START_BLOCK = BigInt(process.env.SEMAPHORE_START_BLOCK || "47500000");
const GROUP_CACHE_TTL_MS = 20_000;
const GROUP_SYNC_INTERVAL_MS = 25_000;
const LOG_CHUNK_SIZE = 2500n;
const BATCH_SIZE = 5;

/* ==============================
   PROVIDERS & CONTRACTS
============================== */
const txProvider = new ethers.JsonRpcProvider(RPC_PRIMARY, NETWORK, { staticNetwork: true });
const logProvider = new ethers.JsonRpcProvider(PUBLIC_LOG_RPC, NETWORK, { staticNetwork: true });

const votingABI = [
  "function vote(uint256 proposalId, uint256 merkleTreeRoot, uint256 nullifierHash, uint256 voteChoice, uint256[8] proof)",
  "function groupId() view returns (uint256)",
  "function semaphore() view returns (address)",
  "function sbt() view returns (address)",
];

const batchABI = [
  "function executeBatch(address target, (uint256 proposalId, uint256 merkleRoot, uint256 nullifierHash, uint256 vote, uint256[8] proof)[])"
];

const semaphoreReadABI = [
  "function getMerkleTreeRoot(uint256 groupId) view returns (uint256)",
  "function getMerkleTreeDepth(uint256 groupId) view returns (uint256)"
];

const semaphoreEventABI = [
  "event MemberAdded(uint256 indexed groupId, uint256 index, uint256 identityCommitment, uint256 merkleTreeRoot)",
  "event MemberAdded(uint256 indexed groupId, uint256 index, uint256 identityCommitment)",
  "event MembersAdded(uint256 indexed groupId, uint256 startIndex, uint256[] identityCommitments, uint256 merkleTreeRoot)"
];

const sbtABI = [
  "function balanceOf(address) view returns (uint256)",
  "function nonces(address) view returns (uint256)"
];

let relayerWallet;
let issuerWallet;

let voting;
let votingRead;
let batchContract;
let semaphoreRead;
let semaphoreEventsContract;
let sbtRead;

let cachedGroupId = 1n;
let cachedDepth = 11n;

let groupSnapshotCache = {
  groupId: "1",
  depth: 11,
  members: [],
  root: "0",
  updatedAt: 0,
  latestBlock: "0",
};

let voteQueue = [];
const usedNullifiers = new Set();
let isProcessing = false;
let isSyncingGroup = false;

/* ==============================
   WHITELISTED ADDRESSES (SBT)
============================== */
const WHITELIST_PATH = path.join(__dirname, "whitelist.json");

function loadWhitelist() {
  try {
    if (!fs.existsSync(WHITELIST_PATH)) {
      fs.writeFileSync(WHITELIST_PATH, JSON.stringify([], null, 2));
    }
    const raw = fs.readFileSync(WHITELIST_PATH, "utf8");
    return new Set(JSON.parse(raw).map((addr) => addr.toLowerCase()));
  } catch {
    return new Set();
  }
}

function saveWhitelist(set) {
  try {
    fs.writeFileSync(WHITELIST_PATH, JSON.stringify(Array.from(set), null, 2));
  } catch (err) {
    console.error("Gagal menyimpan whitelist.json:", err);
  }
}

let WHITELISTED_USERS = loadWhitelist();

function requireEnv(name, value) {
  if (!value) throw new Error(`Missing required env: ${name}`);
}

function chunkToRanges(start, end, size) {
  const ranges = [];
  for (let from = start; from <= end; from += size) {
    const to = from + size - 1n > end ? end : from + size - 1n;
    ranges.push([from, to]);
  }
  return ranges;
}

async function loadContracts() {
  requireEnv("RELAYER_PRIVATE_KEY", process.env.RELAYER_PRIVATE_KEY);
  requireEnv("ISSUER_PRIVATE_KEY", process.env.ISSUER_PRIVATE_KEY);
  requireEnv("VOTING_ADDRESS", VOTING_ADDRESS);
  requireEnv("BATCH_VOTE_ADDRESS", BATCH_VOTE_ADDRESS);
  requireEnv("SEMAPHORE_ADDRESS", SEMAPHORE_ADDRESS);
  requireEnv("SBT_ADDRESS", SBT_ADDRESS);

  relayerWallet = new ethers.Wallet(process.env.RELAYER_PRIVATE_KEY, txProvider);
  issuerWallet = new ethers.Wallet(process.env.ISSUER_PRIVATE_KEY, txProvider);

  voting = new ethers.Contract(VOTING_ADDRESS, votingABI, relayerWallet);
  votingRead = new ethers.Contract(VOTING_ADDRESS, votingABI, txProvider);
  batchContract = new ethers.Contract(BATCH_VOTE_ADDRESS, batchABI, relayerWallet);
  semaphoreRead = new ethers.Contract(SEMAPHORE_ADDRESS, semaphoreReadABI, logProvider);
  semaphoreEventsContract = new ethers.Contract(SEMAPHORE_ADDRESS, semaphoreEventABI, logProvider);
  sbtRead = new ethers.Contract(SBT_ADDRESS, sbtABI, txProvider);

  if (SEMAPHORE_SUBGRAPH_URL) {
    console.log("Connected to Semaphore Subgraph:", SEMAPHORE_SUBGRAPH_URL);
  }

  cachedGroupId = await votingRead.groupId();
  try {
    cachedDepth = await semaphoreRead.getMerkleTreeDepth(cachedGroupId);
  } catch {
    cachedDepth = 11n;
  }

  console.log("Contracts loaded");
  console.log("Relayer Address :", relayerWallet.address);
  console.log("Group ID Target :", cachedGroupId.toString());
  console.log("Tree Depth      :", cachedDepth.toString());
}

async function fetchAllGroupMembersFromChain() {
  // Jalur 1: Query GraphQL langsung ke Subgraph Goldsky
  if (SEMAPHORE_SUBGRAPH_URL) {
    try {
      const query = `
        query GetMembers($groupId: String!) {
          members(
            where: { group: $groupId }
            orderBy: index
            orderDirection: asc
            first: 1000
          ) {
            index
            identityCommitment
          }
        }
      `;

      const response = await fetch(SEMAPHORE_SUBGRAPH_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query,
          variables: { groupId: cachedGroupId.toString() },
        }),
      });

      const result = await response.json();

      if (result.errors) {
        throw new Error(JSON.stringify(result.errors));
      }

      const memberEntities = result?.data?.members || [];
      const members = memberEntities.map((m) => m.identityCommitment);
      const block = await logProvider.getBlockNumber();

      return {
        members,
        latestBlock: block.toString(),
      };
    } catch (subgraphErr) {
      console.warn("Subgraph fetch warning, falling back to RPC logs:", subgraphErr.message);
    }
  }

  // Jalur 2: Fallback query event langsung ke RPC
  const latestBlock = BigInt(await logProvider.getBlockNumber());
  const ranges = chunkToRanges(SEMAPHORE_START_BLOCK, latestBlock, LOG_CHUNK_SIZE);
  const memberByIndex = new Map();

  for (const [fromBlock, toBlock] of ranges) {
    try {
      const logs = await semaphoreEventsContract.queryFilter("*", fromBlock, toBlock);

      for (const log of logs) {
        if (!log.args) continue;
        const gid = log.args.groupId ?? log.args[0];
        if (BigInt(gid.toString()) !== cachedGroupId) continue;

        if (log.fragment.name === "MemberAdded") {
          const leafIndex = Number(log.args.index ?? log.args[1]);
          const identityCommitment = (log.args.identityCommitment ?? log.args[2]).toString();
          memberByIndex.set(leafIndex, identityCommitment);
        } else if (log.fragment.name === "MembersAdded") {
          const startIndex = Number(log.args.startIndex ?? log.args[1]);
          const commitments = log.args.identityCommitments ?? log.args[2];
          commitments.forEach((c, offset) => {
            memberByIndex.set(startIndex + offset, c.toString());
          });
        }
      }
    } catch (err) {
      console.warn(`[Relayer] Log chunk warn (${fromBlock}-${toBlock}):`, err?.message || err);
    }
  }

  const maxIndex = memberByIndex.size > 0 ? Math.max(...memberByIndex.keys()) : -1;
  const orderedMembers = [];
  for (let i = 0; i <= maxIndex; i++) {
    if (memberByIndex.has(i)) {
      orderedMembers.push(memberByIndex.get(i));
    }
  }

  return {
    members: orderedMembers,
    latestBlock: latestBlock.toString(),
  };
}

async function syncGroupFromChain(force = false) {
  if (isSyncingGroup) return groupSnapshotCache;
  if (!force && groupSnapshotCache.members.length > 0 && Date.now() - groupSnapshotCache.updatedAt < GROUP_CACHE_TTL_MS) {
    return groupSnapshotCache;
  }

  isSyncingGroup = true;
  try {
    const { members, latestBlock } = await fetchAllGroupMembersFromChain();
    const onChainRoot = await semaphoreRead.getMerkleTreeRoot(cachedGroupId);

    groupSnapshotCache = {
      groupId: cachedGroupId.toString(),
      depth: Number(cachedDepth),
      members,
      root: onChainRoot.toString(),
      updatedAt: Date.now(),
      latestBlock,
    };

    console.log(`[Relayer] Group Synced! Members: ${members.length} | On-Chain Root: ${onChainRoot.toString()}`);
    return groupSnapshotCache;
  } catch (err) {
    console.error("Group sync failed:", err);
    throw err;
  } finally {
    isSyncingGroup = false;
  }
}

function normalizeVotePayload(body) {
  const proposalId = BigInt(body.proposalId);
  const merkleRoot = BigInt(body.merkleRoot);
  const nullifierHash = BigInt(body.nullifierHash || body.nullifier);
  const vote = BigInt(body.vote !== undefined ? body.vote : body.voteChoice);

  let rawProof = body.proof;
  if (rawProof && !Array.isArray(rawProof) && typeof rawProof === "object") {
    rawProof = Object.values(rawProof);
  }

  if (!Array.isArray(rawProof) || rawProof.length !== 8) {
    throw new Error("Proof harus berupa uint256[8]");
  }

  const proof = rawProof.map((p) => BigInt(p.toString()));

  return {
    proposalId,
    merkleRoot,
    nullifierHash,
    vote,
    proof,
  };
}

/* ==============================
   API ENDPOINTS
============================== */
app.get("/health", async (_req, res) => {
  try {
    const block = await txProvider.getBlockNumber();
    return res.json({
      ok: true,
      chainId: CHAIN_ID,
      blockNumber: block.toString(),
      relayer: relayerWallet.address,
      groupId: cachedGroupId.toString(),
      depth: cachedDepth.toString(),
      root: groupSnapshotCache.root,
      membersCount: groupSnapshotCache.members.length,
      queueSize: voteQueue.length,
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message });
  }
});

app.get("/api/semaphore/group", async (_req, res) => {
  try {
    if (Date.now() - groupSnapshotCache.updatedAt > GROUP_CACHE_TTL_MS && !isSyncingGroup) {
      syncGroupFromChain(false).catch(() => {});
    }
    return res.json({
      ...groupSnapshotCache,
      syncing: isSyncingGroup,
    });
  } catch (err) {
    return res.status(500).json({ error: err?.message || "Failed to fetch group" });
  }
});

app.post("/api/semaphore/group/refresh", async (_req, res) => {
  try {
    const snapshot = await syncGroupFromChain(true);
    return res.json(snapshot);
  } catch (err) {
    return res.status(500).json({ error: err?.message });
  }
});

app.post("/api/whitelist/add", (req, res) => {
  try {
    const { address, inviteCode } = req.body;
    const rawCodes = process.env.WHITELIST_INVITE_CODES || "HERETIC2026,ALPHA2026,COMMUNITY_DEV";
    const validCodes = rawCodes.split(",").map((c) => c.trim().toUpperCase());

    if (!inviteCode || !validCodes.includes(inviteCode.trim().toUpperCase())) {
      return res.status(403).json({ error: "Invite code salah atau tidak valid." });
    }
    if (!address || !ethers.isAddress(address)) {
      return res.status(400).json({ error: "Address Ethereum tidak valid." });
    }

    const clean = address.toLowerCase();
    WHITELISTED_USERS.add(clean);
    saveWhitelist(WHITELISTED_USERS);
    return res.json({ message: "Address berhasil didaftarkan ke whitelist!" });
  } catch (err) {
    return res.status(500).json({ error: err?.message });
  }
});

const faucetClaims = new Map();

app.post("/api/faucet", async (req, res) => {
  try {
    const { address } = req.body;

    if (!address || !ethers.isAddress(address)) {
      return res.status(400).json({ error: "Alamat dompet tidak valid." });
    }

    const normalized = address.toLowerCase();
    const now = Date.now();
    const lastClaim = faucetClaims.get(normalized);

    // Cooldown 12 jam
    if (lastClaim && now - lastClaim < 12 * 60 * 60 * 1000) {
      const waitMin = Math.ceil((12 * 60 * 60 * 1000 - (now - lastClaim)) / 60000);
      return res.status(429).json({
        error: `Dompet ini sudah klaim. Coba lagi dalam ${waitMin} menit.`,
      });
    }

    const amountToSend = ethers.parseEther("0.005");

    // Mengambil instance wallet / signer yang aktif di relayer
    const signerWallet = typeof relayerWallet !== "undefined" ? relayerWallet : (typeof wallet !== "undefined" ? wallet : signer);

    const balance = await signerWallet.provider.getBalance(signerWallet.address);
    if (balance < amountToSend) {
      return res.status(503).json({ error: "Saldo relayer tidak mencukupi untuk faucet." });
    }

    const tx = await signerWallet.sendTransaction({
      to: address,
      value: amountToSend,
    });

    faucetClaims.set(normalized, now);

    console.log(`[Faucet] Mengirim 0.005 ETH ke ${address} | Tx: ${tx.hash}`);

    return res.json({
      success: true,
      txHash: tx.hash,
      amount: "0.005 ETH",
    });
  } catch (err) {
    console.error("[Faucet Error]:", err);
    return res.status(500).json({ error: err.message || "Gagal memproses faucet." });
  }
});

app.post("/api/sbt-claim-signature", async (req, res) => {
  try {
    const { user } = req.body;
    if (!user) return res.status(400).json({ error: "Missing user" });

    const cleanUser = user.toLowerCase();
    if (!WHITELISTED_USERS.has(cleanUser)) {
      return res.status(403).json({ error: "Address tidak terdaftar dalam whitelist HereticZK SBT." });
    }

    const checksumAddress = ethers.getAddress(cleanUser);
    const nonce = await sbtRead.nonces(checksumAddress);
    const deadline = Math.floor(Date.now() / 1000) + 3600;

    const domain = {
      name: "HereticZKSBT",
      version: "1",
      chainId: CHAIN_ID,
      verifyingContract: SBT_ADDRESS,
    };
    const types = {
      Claim: [
        { name: "user", type: "address" },
        { name: "nonce", type: "uint256" },
        { name: "deadline", type: "uint256" },
      ],
    };
    const value = { user: checksumAddress, nonce, deadline };
    const signature = await issuerWallet.signTypedData(domain, types, value);

    return res.json({ deadline: deadline.toString(), signature });
  } catch (err) {
    return res.status(500).json({ error: err?.message });
  }
});

/* ==============================
   RELAY VOTE
============================== */
app.post("/relay/vote", async (req, res) => {
  try {
    let normalized;
    try {
      normalized = normalizeVotePayload(req.body);
    } catch (parseErr) {
      return res.status(400).json({ error: parseErr.message });
    }

    const nullifierKey = normalized.nullifierHash.toString();
    if (usedNullifiers.has(nullifierKey)) {
      return res.status(400).json({ error: "Duplicate vote / nullifier already used" });
    }

    console.log(`[Relayer] Simulating vote proposal=${normalized.proposalId}, nullifier=${nullifierKey.slice(0, 10)}...`);

    try {
      await voting.vote.staticCall(
        normalized.proposalId,
        normalized.merkleRoot,
        normalized.nullifierHash,
        normalized.vote,
        normalized.proof
      );
      console.log("[Relayer] Simulation staticCall success!");
    } catch (simError) {
      console.error("[Relayer] Simulation failed:", simError?.reason || simError?.message);
      if (simError?.data) console.error("Revert data:", simError.data);
      return res.status(400).json({
        error: simError?.reason || simError?.shortMessage || "ZK proof verification failed on-chain",
        data: simError?.data || null,
      });
    }

    usedNullifiers.add(nullifierKey);
    voteQueue.push(normalized);

    console.log(`[Relayer] Vote queued (${voteQueue.length}/${BATCH_SIZE})`);
    if (voteQueue.length >= BATCH_SIZE) {
      void processBatch();
    }

    return res.json({
      success: true,
      message: "Vote accepted in relayer queue",
      queued: voteQueue.length,
    });
  } catch (err) {
    console.error("Relay error:", err);
    return res.status(500).json({ error: err?.message || "Internal server error" });
  }
});

/* ==============================
   BATCH PROCESSOR
============================== */
async function processBatch() {
  if (isProcessing || voteQueue.length === 0) return;
  isProcessing = true;
  let currentBatch = [];

  try {
    const batchSize = Math.min(voteQueue.length, BATCH_SIZE);
    currentBatch = voteQueue.splice(0, batchSize);

    console.log(`[Relayer] Memproses batch ${currentBatch.length} votes...`);

    const formattedVotes = currentBatch.map((v) => [
      v.proposalId,
      v.merkleRoot,
      v.nullifierHash,
      v.vote,
      v.proof,
    ]);

    const tx = await batchContract.executeBatch(VOTING_ADDRESS, formattedVotes, {
      gasLimit: 2000000n,
    });

    console.log("Tx hash:", tx.hash);
    await tx.wait(1);
    console.log("[Relayer] Batch confirmed on Base Sepolia!");
  } catch (err) {
    console.error("[Relayer] Batch execution error:", err?.message || err);
    if (currentBatch.length > 0) {
      voteQueue.unshift(...currentBatch);
    }
  } finally {
    isProcessing = false;
  }
}

function startBatchLoop() {
  setTimeout(async () => {
    await processBatch();
    startBatchLoop();
  }, 7000);
}

function startGroupSyncLoop() {
  setInterval(async () => {
    try {
      await syncGroupFromChain(false);
    } catch (err) {
      console.error("Background sync error:", err?.message || err);
    }
  }, GROUP_SYNC_INTERVAL_MS);
}

async function bootstrap() {
  await loadContracts();
  app.listen(PORT, () => {
    console.log(`\n[Relayer] Running on port ${PORT}`);
  });
  syncGroupFromChain(true).catch((err) => {
    console.error("Initial group sync error:", err?.message || err);
  });
  startBatchLoop();
  startGroupSyncLoop();
}

bootstrap().catch((err) => {
  console.error("Fatal relayer bootstrap error:", err);
  process.exit(1);
});
