require("dotenv").config();
const { ethers } = require("ethers");
const { execSync } = require("child_process");
const fs = require("fs");

async function main() {

  console.log("Generating witness...");
  execSync(`
  node build/vote_js/generate_witness.js \
  build/vote_js/vote.wasm \
  build/input.json \
  build/witness.wtns
  `);

  console.log("Generating proof...");
  execSync(`
  snarkjs groth16 prove \
  build/vote_final.zkey \
  build/witness.wtns \
  build/proof.json \
  build/public.json
  `);

  console.log("Verifying locally...");
  execSync(`
  snarkjs groth16 verify \
  build/verification_key.json \
  build/public.json \
  build/proof.json
  `);

  const proof = JSON.parse(fs.readFileSync("build/proof.json"));
  const publicSignals = JSON.parse(fs.readFileSync("build/public.json"));

  // reshape proof
  const a = [
    proof.pi_a[0],
    proof.pi_a[1]
  ];

  const b = [
    [proof.pi_b[0][1], proof.pi_b[0][0]],
    [proof.pi_b[1][1], proof.pi_b[1][0]]
  ];

  const c = [
    proof.pi_c[0],
    proof.pi_c[1]
  ];

  const input = publicSignals;

  const provider = new ethers.JsonRpcProvider(process.env.RPC_URL);
  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);

  const abi = [
    "function vote(uint256[2],uint256[2][2],uint256[2],uint256[3]) external"
  ];

  const contract = new ethers.Contract(
    process.env.VOTING_ADDRESS,
    abi,
    wallet
  );

  console.log("Sending transaction...");
  const tx = await contract.vote(a, b, c, input);
  await tx.wait();

  console.log("Vote success ✅");
}

main().catch(console.error);

