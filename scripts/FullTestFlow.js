const { ethers } = require("hardhat")
const { Identity } = require("@semaphore-protocol/identity")
const { Group } = require("@semaphore-protocol/group")
const { generateProof } = require("@semaphore-protocol/proof")
const axios = require("axios") // Pastikan sudah install: npm install axios

require("dotenv").config()

async function main() {
    const provider = ethers.provider
    const RELAYER_URL = "http://localhost:3001/relay/vote" // Sesuaikan port relayer-mu

    /* -------------------------
       1. GENERATE IDENTITY (ZK)
       ------------------------- */
    const identity = new Identity()
    const commitment = identity.commitment.toString()
    console.log("\nNEW ZK IDENTITY GENERATED")
    console.log("Commitment:", commitment)

    /* -------------------------
       2. EPHEMERAL WALLET (Setup Only)
       ------------------------- */
    // Wallet ini hanya untuk JoinGroup, tidak digunakan untuk Vote.
    const voterWallet = ethers.Wallet.createRandom().connect(provider)
    const [funder] = await ethers.getSigners()
    
    // Kirim gas dikit buat JoinGroup
    await (await funder.sendTransaction({
        to: voterWallet.address,
        value: ethers.utils.parseEther("0.004")
    })).wait()

    console.log("Temporary wallet funded:", voterWallet.address)

    /* -------------------------
       3. CLAIM SBT & JOIN GROUP
       ------------------------- */
    const sbt = await ethers.getContractAt("HereticZKSBT", process.env.SBT_ADDRESS)
    const voting = await ethers.getContractAt("SemaphoreVoting", process.env.VOTING_ADDRESS)
    const semaphore = await ethers.getContractAt("Semaphore", process.env.SEMAPHORE_ADDRESS)

    // Simulasi Claim SBT (Sesuai logic EIP-712 kamu)
    const issuer = new ethers.Wallet(process.env.ISSUER_PRIVATE_KEY, provider)
    const deadline = Math.floor(Date.now() / 1000) + 3600
    const domain = { name: "HereticZKSBT", version: "1", chainId: 84532, verifyingContract: sbt.address }
    const types = { Claim: [{ name: "user", type: "address" }, { name: "nonce", type: "uint256" }, { name: "deadline", type: "uint256" }] }
    const signature = await issuer._signTypedData(domain, types, { user: voterWallet.address, nonce: 0, deadline })

    await (await sbt.connect(voterWallet).claim(deadline, signature)).wait()
    console.log("SBT Claimed by Voter")

    await (await voting.connect(voterWallet).joinGroup(commitment)).wait()
    console.log("Joined Semaphore Group")

    const currentGroupId = await voting.groupId();

    const onChainRoot = await semaphore.getMerkleTreeRoot(currentGroupId);
    console.log("On-chain Root:", onChainRoot.toString());

/* -------------------------
       4. FETCH MEMBERS & BUILD TREE
    ------------------------- */
    console.log("Fetching group members from blockchain...");
    const latestBlock = await provider.getBlockNumber();
    
    // Ambil logs
    const memberFilter = semaphore.filters.MemberAdded(currentGroupId);
    const fetchedLogs = await semaphore.queryFilter(memberFilter, latestBlock - 9, latestBlock);

    // Pastikan hasil map adalah ARRAY MURNI
    const cleanMembers = fetchedLogs.map(e => e.args.identityCommitment.toString());
    console.log(`Found ${cleanMembers.length} members in logs.`);

    // PERBAIKAN KRUSIAL: Jangan masukkan angka di dalam constructor Group jika masih error
    // Kita buat grup kosong, lalu set ID dan Depth manual jika perlu, 
    // atau biarkan default (id: 1, depth: 20)
    const group = new Group();

    group.depth = 20;

    // Tambahkan semua member dari blockchain
    if (cleanMembers.length > 0) {
        group.addMembers(cleanMembers);
    }

    // Pastikan voter saat ini (commitment baru) masuk ke tree agar proof bisa di-generate
    if (!cleanMembers.includes(commitment)) {
        group.addMember(commitment);
        console.log("Merkle Tree is ready with Depth", group.depth);
    }

    console.log("Merkle Tree is ready.");
    console.log("Local Root:", group.root.toString());
    

/* -------------------------
       5. GENERATE ZK PROOF (Local)
       ------------------------- */
    // Ambil count, lalu pastikan diconvert ke BigInt murni
    const rawProposalId = await voting.proposalCount();
    const proposalId = BigInt(rawProposalId.toString()); 
    const voteChoice = 1; // 1 = Yes

    console.log("\nGenerating ZK Proof locally (Zero Knowledge)...")
    
    // Parameter generateProof: (identity, group, message, scope)
    // Dalam kasus SemaphoreVoting kita: message = proposalId, scope = proposalId
    const fullProof = await generateProof(
        identity, 
        group, 
        voteChoice, // message harus bigint/string
        proposalId
    );
    
    console.log("Proof generated successfully.");
    console.log("Proof root:", fullProof.merkleTreeRoot.toString());
    console.log("On-chain root:", onChainRoot.toString());

    /* -------------------------
       6. SEND TO RELAYER (The Zero Trust Payload)
       ------------------------- */
    const payload = {
        proposalId: proposalId.toString(),
        merkleRoot: onChainRoot.toString(),
        nullifierHash: fullProof.nullifier.toString(),
        vote: voteChoice,
        proof: fullProof.points
    }

    console.log("\nSending Payload to Relayer...")
    try {
        const response = await axios.post(RELAYER_URL, payload)
        console.log("RELAYER RESPONSE:", response.data)
        console.log("\n[SUCCESS] Vote has been relayed anonymously!")
    } catch (error) {
        console.error("Relayer Error:", error.response ? error.response.data : error.message)
    }
}

main().catch(console.error)
