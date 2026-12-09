const { ethers } = require("hardhat");
const { Identity } = require("@semaphore-protocol/identity");
const { Group } = require("@semaphore-protocol/group");
const { generateProof } = require("@semaphore-protocol/proof");
const axios = require("axios");
require("dotenv").config();

/**
 * =========================================
 * CONFIG
 * =========================================
 */
const rpcUrls = [
    process.env.RPC_URL,
    process.env.RPC_URL_1,
    process.env.RPC_URL_2,
    process.env.RPC_URL_3
].filter(Boolean);

if (rpcUrls.length === 0) {
    throw new Error("No RPC URLs found in .env");
}

const RELAYER_URL = process.env.RELAYER_URL || "http://localhost:3001/relay/vote";

const TOTAL_VOTERS = Number(process.env.TOTAL_VOTERS || 20);
const CREATE_CONCURRENCY = Number(process.env.CREATE_CONCURRENCY || 1);
const PARALLEL_BATCH = Number(process.env.PARALLEL_BATCH || 2);

const FUND_AMOUNT = process.env.FUND_AMOUNT || "0.001";
const CREATE_VOTER_DELAY_MS = Number(process.env.CREATE_VOTER_DELAY_MS || 100);
const POST_CLAIM_DELAY_MS = Number(process.env.POST_CLAIM_DELAY_MS || 300);
const POST_JOIN_SETTLE_MS = Number(process.env.POST_JOIN_SETTLE_MS || 2000);
const VOTE_DELAY_MS = Number(process.env.VOTE_DELAY_MS || 300);

const RPC_RETRIES = Number(process.env.RPC_RETRIES || 4);
const RPC_RETRY_BASE_DELAY_MS = Number(process.env.RPC_RETRY_BASE_DELAY_MS || 1500);
const RELAYER_TIMEOUT_MS = Number(process.env.RELAYER_TIMEOUT_MS || 30000);

// FAST MODE ONLY
const ASSUME_FRESH_GROUP = String(process.env.ASSUME_FRESH_GROUP || "true").toLowerCase() === "true";
const VERIFY_ROOT_MATCH = String(process.env.VERIFY_ROOT_MATCH || "true").toLowerCase() === "true";

let currentRpcIndex = 0;
let currentProvider = null;
let funderNonce = null;

// Urutan join yang benar-benar mined.
// Ini dipakai untuk membangun local group secara deterministik.
const joinedCommitmentsInOrder = [];

/**
 * =========================================
 * HELPERS
 * =========================================
 */
function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function logDivider(title) {
    console.log(`\n========== ${title} ==========\n`);
}

function shortAddr(addr) {
    if (!addr) return "";
    return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

function parseReason(err) {
    if (!err) return "Unknown error";

    return (
        err.reason ||
        err.error?.reason ||
        err.error?.message ||
        err.data?.message ||
        err.message ||
        String(err)
    );
}

function isRetryableRpcError(err) {
    const code = err?.code || "";
    const msg = String(err?.message || err).toLowerCase();

    return (
        code === "ETIMEDOUT" ||
        code === "ECONNRESET" ||
        code === "ECONNREFUSED" ||
        code === "ENETUNREACH" ||
        code === "SERVER_ERROR" ||
        code === "TIMEOUT" ||
        code === "NONCE_EXPIRED" ||
        msg.includes("timeout") ||
        msg.includes("timed out") ||
        msg.includes("econnreset") ||
        msg.includes("econnrefused") ||
        msg.includes("enetunreach") ||
        msg.includes("missing response") ||
        msg.includes("socket hang up") ||
        msg.includes("network error") ||
        msg.includes("nonce too low") ||
        msg.includes("already been used") ||
        msg.includes("replacement fee too low") ||
        msg.includes("503") ||
        msg.includes("502") ||
        msg.includes("429")
    );
}

async function buildProvider(url) {
    const provider = new ethers.providers.JsonRpcProvider(url);
    await provider.getBlockNumber();
    return provider;
}

async function getWorkingProvider() {
    for (let i = 0; i < rpcUrls.length; i++) {
        const url = rpcUrls[i];

        try {
            const provider = await buildProvider(url);
            currentRpcIndex = i;
            currentProvider = provider;
            console.log("✅ Using RPC:", url);
            return provider;
        } catch (err) {
            console.log("❌ RPC failed:", url, "-", err.code || err.message);
        }
    }

    throw new Error("All RPCs failed");
}

async function switchToNextRpc() {
    const startIndex = currentRpcIndex;

    for (let step = 1; step <= rpcUrls.length; step++) {
        const nextIndex = (startIndex + step) % rpcUrls.length;
        const nextUrl = rpcUrls[nextIndex];

        try {
            const provider = await buildProvider(nextUrl);
            currentRpcIndex = nextIndex;
            currentProvider = provider;
            console.log(`🔁 Switched RPC to: ${nextUrl}`);
            return provider;
        } catch (err) {
            console.log(`❌ RPC failed: ${nextUrl} - ${err.code || err.message}`);
        }
    }

    throw new Error("All RPCs failed during runtime failover");
}

async function refreshFunderNonce(address) {
    funderNonce = await currentProvider.getTransactionCount(address, "pending");
    console.log("🔢 Refreshed funder nonce:", funderNonce);
}

async function withRpcRetry(taskName, fn, retries = RPC_RETRIES, baseDelayMs = RPC_RETRY_BASE_DELAY_MS) {
    let lastErr;

    for (let attempt = 1; attempt <= retries; attempt++) {
        try {
            return await fn();
        } catch (err) {
            lastErr = err;

            console.log(`⚠️ ${taskName} failed (attempt ${attempt}/${retries}):`, parseReason(err));

            const retryable = isRetryableRpcError(err);
            if (!retryable || attempt === retries) {
                break;
            }

            try {
                await switchToNextRpc();
            } catch (switchErr) {
                console.log("⚠️ Runtime failover failed:", switchErr.message);
            }

            await sleep(baseDelayMs * attempt);
        }
    }

    throw lastErr;
}

function getSignerWithCurrentProvider() {
    return new ethers.Wallet(process.env.PRIVATE_KEY, currentProvider);
}

async function getContractsWithProviderOrSigner(provider, signer) {
    const sbtBase = await ethers.getContractAt("HereticZKSBT", process.env.SBT_ADDRESS);
    const votingBase = await ethers.getContractAt("SemaphoreVoting", process.env.VOTING_ADDRESS);
    const semaphoreBase = await ethers.getContractAt("Semaphore", process.env.SEMAPHORE_ADDRESS);

    return {
        sbt: sbtBase.connect(signer || provider),
        voting: votingBase.connect(signer || provider),
        semaphore: semaphoreBase.connect(provider)
    };
}

function connectWalletContracts(baseContracts, wallet) {
    return {
        sbt: baseContracts.sbt.connect(wallet),
        voting: baseContracts.voting.connect(wallet),
        semaphore: baseContracts.semaphore
    };
}

/**
 * =========================================
 * METRICS
 * =========================================
 */
const metrics = {
    fundMs: [],
    claimMs: [],
    joinMs: [],
    voteMs: [],
    created: 0,
    voteSuccess: 0,
    voteFail: 0
};

function pushMetric(arr, startedAt) {
    arr.push(Date.now() - startedAt);
}

function avg(arr) {
    if (!arr.length) return 0;
    return Math.round(arr.reduce((a, b) => a + b, 0) / arr.length);
}

/**
 * =========================================
 * CORE ACTIONS
 * =========================================
 */
async function fundWallet(walletAddress, index) {
    const funder = getSignerWithCurrentProvider();
    const startedAt = Date.now();

    return await withRpcRetry("fund wallet", async () => {
        if (funderNonce === null) {
            await refreshFunderNonce(funder.address);
        }

        const nonce = funderNonce;
        funderNonce += 1;

        console.log(`💸 [${index}] funding ${shortAddr(walletAddress)} nonce=${nonce}`);

        try {
            const tx = await funder.sendTransaction({
                to: walletAddress,
                value: ethers.utils.parseEther(FUND_AMOUNT),
                nonce
            });

            console.log(`💸 [${index}] funding hash=${tx.hash}`);
            const rc = await tx.wait();
            console.log(`💸 [${index}] funding mined block=${rc.blockNumber}`);

            pushMetric(metrics.fundMs, startedAt);
            return rc;
        } catch (err) {
            if (isRetryableRpcError(err)) {
                await refreshFunderNonce(funder.address);
            }
            throw err;
        }
    });
}

async function debugJoinPrecheck(walletContracts, walletAddress, commitment, index) {
    console.log(`🔍 [${index}] precheck join...`);

    try {
        const balance = await walletContracts.sbt.balanceOf(walletAddress);
        console.log(`🔍 [${index}] SBT balance=${balance.toString()}`);
    } catch (err) {
        console.log(`⚠️ [${index}] SBT balance check failed: ${parseReason(err)}`);
    }

    try {
        const gid = await walletContracts.voting.groupId();
        console.log(`🔍 [${index}] groupId=${gid.toString()}`);
    } catch (err) {
        console.log(`⚠️ [${index}] groupId check failed: ${parseReason(err)}`);
    }

    console.log(`🔍 [${index}] commitment=${commitment}`);
}

async function debugCallStaticJoin(walletContracts, commitment, walletNonce, index) {
    try {
        await walletContracts.voting.callStatic.joinGroup(commitment, {
            nonce: walletNonce + 1
        });
        console.log(`✅ [${index}] callStatic.joinGroup passed`);
    } catch (err) {
        console.error(`🔥 [${index}] callStatic.joinGroup revert reason: ${parseReason(err)}`);
        throw err;
    }
}

async function createVoter(baseContracts, index) {
    const identity = new Identity();
    const commitment = identity.commitment.toString();

    const wallet = ethers.Wallet.createRandom().connect(currentProvider);
    const walletContracts = connectWalletContracts(baseContracts, wallet);
    const issuer = new ethers.Wallet(process.env.ISSUER_PRIVATE_KEY, currentProvider);

    console.log(`👤 [${index}] wallet=${wallet.address}`);
    console.log(`🧩 [${index}] commitment=${commitment}`);

    // 1) Funding
    await fundWallet(wallet.address, index);

    // 2) Typed-data signature
    const deadline = Math.floor(Date.now() / 1000) + 3600;

    const domain = {
        name: "HereticZKSBT",
        version: "1",
        chainId: 84532,
        verifyingContract: baseContracts.sbt.address
    };

    const types = {
        Claim: [
            { name: "user", type: "address" },
            { name: "nonce", type: "uint256" },
            { name: "deadline", type: "uint256" }
        ]
    };

    const signature = await issuer._signTypedData(domain, types, {
        user: wallet.address,
        nonce: 0,
        deadline
    });

    const walletNonce = await withRpcRetry("get voter nonce", async () => {
        return await currentProvider.getTransactionCount(wallet.address, "pending");
    });

    // 3) Claim SBT
    const claimStartedAt = Date.now();
    await withRpcRetry("claim sbt", async () => {
        console.log(`🪪 [${index}] claim start nonce=${walletNonce}`);

        const tx = await walletContracts.sbt.claim(deadline, signature, {
            nonce: walletNonce
        });

        console.log(`🪪 [${index}] claim hash=${tx.hash}`);
        const rc = await tx.wait();
        console.log(`🪪 [${index}] claim mined block=${rc.blockNumber}`);
        return rc;
    });
    pushMetric(metrics.claimMs, claimStartedAt);

    if (POST_CLAIM_DELAY_MS > 0) {
        console.log(`⏳ [${index}] waiting ${POST_CLAIM_DELAY_MS}ms after claim...`);
        await sleep(POST_CLAIM_DELAY_MS);
    }

    // 4) Precheck join
    await debugJoinPrecheck(walletContracts, wallet.address, commitment, index);

    // 5) Static simulation to catch revert reason early
    await debugCallStaticJoin(walletContracts, commitment, walletNonce, index);

    // 6) Actual join
    const joinStartedAt = Date.now();
    await withRpcRetry("join group", async () => {
        console.log(`👥 [${index}] join start nonce=${walletNonce + 1}`);

        const tx = await walletContracts.voting.joinGroup(commitment, {
            nonce: walletNonce + 1
        });

        console.log(`👥 [${index}] join hash=${tx.hash}`);
        const rc = await tx.wait();
        console.log(`👥 [${index}] join mined block=${rc.blockNumber}`);

        // Ini penting: simpan komitmen sesuai urutan join yang benar-benar mined
        joinedCommitmentsInOrder.push(commitment);

        return rc;
    });
    pushMetric(metrics.joinMs, joinStartedAt);

    metrics.created += 1;

    return {
        identity,
        commitment,
        wallet: wallet.address
    };
}

async function createVoters(baseContracts) {
    const voters = new Array(TOTAL_VOTERS);
    let cursor = 0;

    async function worker(workerId) {
        while (true) {
            const i = cursor++;
            if (i >= TOTAL_VOTERS) break;

            console.log(`\n[WORKER ${workerId}] Creating voter ${i + 1}/${TOTAL_VOTERS}`);

            try {
                const voter = await createVoter(baseContracts, i + 1);
                voters[i] = voter;
                console.log(`✅ [WORKER ${workerId}] Done voter ${i + 1}/${TOTAL_VOTERS}`);
            } catch (err) {
                console.error(`❌ [WORKER ${workerId}] Failed voter ${i + 1}/${TOTAL_VOTERS}:`, parseReason(err));
                throw err;
            }

            await sleep(CREATE_VOTER_DELAY_MS);
        }
    }

    await Promise.all(
        Array.from({ length: CREATE_CONCURRENCY }, (_, i) => worker(i + 1))
    );

    return voters;
}

/**
 * =========================================
 * GROUP BUILDING (FAST MODE)
 * =========================================
 */
function buildLocalGroupFromJoinOrder() {
    console.log("⚡ Building local group from join-mined order...");

    const group = new Group();
    group.depth = 20;

    if (joinedCommitmentsInOrder.length > 0) {
        group.addMembers(joinedCommitmentsInOrder);
    }

    console.log(`👥 Local members loaded: ${joinedCommitmentsInOrder.length}`);
    return group;
}

/**
 * =========================================
 * VOTING
 * =========================================
 */
async function vote(identity, group, proposalId, onChainRoot, index) {
    const voteChoice = 1;
    const startedAt = Date.now();

    console.log(`🗳️ [${index}] generate proof start`);

    const fullProof = await generateProof(
        identity,
        group,
        voteChoice,
        proposalId
    );

    console.log(`🗳️ [${index}] proof ready`);
    console.log(`🗳️ [${index}] nullifier=${fullProof.nullifier.toString()}`);

    const payload = {
        proposalId: proposalId.toString(),
        merkleRoot: onChainRoot.toString(),
        nullifierHash: fullProof.nullifier.toString(),
        vote: voteChoice,
        proof: fullProof.points
    };

    await sleep(VOTE_DELAY_MS);

    console.log(`📡 [${index}] sending vote to relayer...`);

    const response = await axios.post(RELAYER_URL, payload, {
        timeout: RELAYER_TIMEOUT_MS,
        headers: {
            "Content-Type": "application/json"
        }
    });

    pushMetric(metrics.voteMs, startedAt);

    console.log(`✅ [${index}] relayer response status=${response.status}`);
    return response;
}

/**
 * =========================================
 * MAIN
 * =========================================
 */
async function main() {
    logDivider("BOOTSTRAP");

    if (!ASSUME_FRESH_GROUP) {
        throw new Error(
            "This FAST version assumes a fresh/empty on-chain group. " +
            "Set ASSUME_FRESH_GROUP=true or use an audit/debug script."
        );
    }

    await getWorkingProvider();

    const signer = getSignerWithCurrentProvider();
    await refreshFunderNonce(signer.address);

    const contracts = await getContractsWithProviderOrSigner(currentProvider, signer);

    console.log(`🚀 Starting FAST stress test with ${TOTAL_VOTERS} voters...`);
    console.log(`⚙️ CREATE_CONCURRENCY=${CREATE_CONCURRENCY}`);
    console.log(`⚙️ PARALLEL_BATCH=${PARALLEL_BATCH}`);
    console.log(`⚙️ ASSUME_FRESH_GROUP=${ASSUME_FRESH_GROUP}`);
    console.log(`⚙️ VERIFY_ROOT_MATCH=${VERIFY_ROOT_MATCH}`);

    logDivider("CREATE VOTERS");

    const voters = await createVoters(contracts);

    console.log(`\n✅ All voters created: ${voters.length}/${TOTAL_VOTERS}`);
    console.log(`✅ Joined commitments recorded: ${joinedCommitmentsInOrder.length}`);

    if (POST_JOIN_SETTLE_MS > 0) {
        console.log(`⏳ Waiting ${POST_JOIN_SETTLE_MS}ms before reading group root...`);
        await sleep(POST_JOIN_SETTLE_MS);
    }

    logDivider("BUILD GROUP");

    const groupId = await withRpcRetry("get groupId", async () => {
        return await contracts.voting.groupId();
    });

    console.log("🆔 Group ID:", groupId.toString());

    const group = buildLocalGroupFromJoinOrder();

    const onChainRoot = await withRpcRetry("get merkle root", async () => {
        return await contracts.semaphore.getMerkleTreeRoot(groupId);
    });

    const proposalCount = await withRpcRetry("get proposal count", async () => {
        return await contracts.voting.proposalCount();
    });

    const proposalId = BigInt(proposalCount.toString());

    console.log("🌳 Local Root   :", group.root.toString());
    console.log("⛓️ On-chain Root:", onChainRoot.toString());

    if (VERIFY_ROOT_MATCH && group.root.toString() !== onChainRoot.toString()) {
        throw new Error(
            "Merkle root mismatch. This FAST script assumes a fresh group. " +
            "If the group contains historical members, deploy a fresh group/contract " +
            "or use a separate audit/debug script."
        );
    }

    logDivider("SEND VOTES");

    for (let i = 0; i < voters.length; i += PARALLEL_BATCH) {
        const batch = voters.slice(i, i + PARALLEL_BATCH);

        console.log(`⚡ Sending batch ${i + 1} -> ${i + batch.length}`);

        const results = await Promise.allSettled(
            batch.map((v, idx) =>
                vote(v.identity, group, proposalId, onChainRoot, i + idx + 1)
            )
        );

        for (const result of results) {
            if (result.status === "fulfilled") {
                metrics.voteSuccess++;
                console.log("✅ Vote sent");
            } else {
                metrics.voteFail++;
                console.error("❌ Vote failed:", parseReason(result.reason));
            }
        }
    }

    logDivider("SUMMARY");

    console.log(`👤 Voters created   : ${metrics.created}/${TOTAL_VOTERS}`);
    console.log(`✅ Success votes    : ${metrics.voteSuccess}`);
    console.log(`❌ Failed votes     : ${metrics.voteFail}`);
    console.log(`📦 Total voters     : ${TOTAL_VOTERS}`);

    console.log("\n⏱️ Average timings:");
    console.log(`- Fund  : ${avg(metrics.fundMs)} ms`);
    console.log(`- Claim : ${avg(metrics.claimMs)} ms`);
    console.log(`- Join  : ${avg(metrics.joinMs)} ms`);
    console.log(`- Vote  : ${avg(metrics.voteMs)} ms`);

    console.log("\n🔥 FAST stress test completed!");
}

main().catch(err => {
    console.error("\n💥 Stress test crashed:");
    console.error(parseReason(err));
    console.error(err);
    process.exit(1);
});
