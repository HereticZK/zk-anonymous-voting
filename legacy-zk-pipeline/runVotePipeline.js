require("dotenv").config();
const { execSync } = require("child_process");
const { ethers } = require("ethers");

const NETWORK = {
  name: "base-sepolia",
  chainId: 84532
};

function runStep(title, command) {
  console.log(`\n${title}`);
  execSync(command, { stdio: "inherit" });
}

function createProvider() {

  const RPCS = [
    process.env.RPC_URL_1,
    process.env.RPC_URL_2,
    process.env.RPC_URL_3
  ];

  for (const url of RPCS) {

    if (!url) continue;

    console.log("🔗 Using RPC:", url);

    const provider = new ethers.providers.JsonRpcProvider(
      url,
      NETWORK
    );

    return provider;
  }

  throw new Error("No RPC configured");
}

async function sendVoteWithRetry(voting, proof, pub, retries = 3) {

  for (let i = 0; i < retries; i++) {

    try {

      console.log("🗳 Sending vote...");

      const tx = await voting.vote(
        1,
        proof.pi_a.slice(0, 2),
        [
          [proof.pi_b[0][1], proof.pi_b[0][0]],
          [proof.pi_b[1][1], proof.pi_b[1][0]],
        ],
        proof.pi_c.slice(0, 2),
        pub,
        { gasLimit: 800000 }
      );

      console.log("⛓ Transaction sent:", tx.hash);

      const receipt = await tx.wait();

      console.log("✅ Vote confirmed in block:", receipt.blockNumber);

      return;

    } catch (err) {

      console.log(`⚠️ Vote failed (attempt ${i + 1})`);

      if (i === retries - 1) throw err;

      await new Promise(r => setTimeout(r, 4000));
    }
  }
}

async function main() {

  runStep("🔐 Step 1: Generate voter secret",
    "node scripts/generateSecrets.cjs");

  runStep("🌳 Step 2: Build Merkle Tree",
    "node scripts/buildTree.cjs");

  runStep("🧮 Step 3: Generate Witness Input",
    "node scripts/generateWitness.js");

  runStep("⚙️ Step 4: Generate Witness",
    "node build/vote_js/generate_witness.js build/vote_js/vote.wasm build/input.json build/witness.wtns");

  runStep("🧾 Step 5: Generate ZK Proof",
    "node scripts/generateProof.cjs");

  console.log("\n📡 Step 6: Send Vote Transaction");

  const provider = createProvider();

  const wallet = new ethers.Wallet(
    process.env.PRIVATE_KEY,
    provider
  );

  console.log("👛 Wallet:", wallet.address);

  const voting = new ethers.Contract(
    process.env.VOTING_ADDRESS,
    require("./artifacts/contracts/VotingZK.sol/VotingZK.json").abi,
    wallet
  );

  const proof = require("./build/proof.json");
  const pub = require("./build/public.json");

  await sendVoteWithRetry(voting, proof, pub);

  console.log("\n🎉 ZK Vote Pipeline Completed Successfully");
}

main().catch((err) => {
  console.error("\n❌ Pipeline failed:");
  console.error(err);
});
