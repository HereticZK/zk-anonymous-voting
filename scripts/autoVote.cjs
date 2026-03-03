require("dotenv").config();
const { ethers } = require("ethers");
const { execSync } = require("child_process");
const fs = require("fs");

async function main() {

const proposalId = 13
	    
console.log("Generating witness...");
execSync(
  "node build/vote_js/generate_witness.js build/vote_js/vote.wasm build/input.json build/witness.wtns",
  { stdio: "inherit" }
);

    console.log("Generating proof...");
execSync(
  "snarkjs groth16 prove build/vote_final.zkey build/witness.wtns build/proof.json build/public.json",
  { stdio: "inherit" }
);

    const proof = JSON.parse(fs.readFileSync("build/proof.json"));
    const publicSignals = JSON.parse(fs.readFileSync("build/public.json"));

    // 🔥 reshape proof sesuai Solidity (swap pi_b)
    const a = [
        BigInt(proof.pi_a[0]),
        BigInt(proof.pi_a[1])
    ];

    const b = [
        [
            BigInt(proof.pi_b[0][1]),
            BigInt(proof.pi_b[0][0])
        ],
        [
            BigInt(proof.pi_b[1][1]),
            BigInt(proof.pi_b[1][0])
        ]
    ];

    const c = [
        BigInt(proof.pi_c[0]),
        BigInt(proof.pi_c[1])
    ];

    const input = publicSignals.map(x => BigInt(x));

    // 🔥 setup provider & wallet
    const provider = new ethers.providers.JsonRpcProvider(process.env.RPC_URL);
    const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);

    const votingAbi = [
  "function vote(uint256,uint256[2],uint256[2][2],uint256[2],uint256[3]) external",
  "function proposals(uint256) view returns (bytes32,uint256,uint256,uint256,uint256,bool)"
];

    const contract = new ethers.Contract(
    process.env.VOTING_ADDRESS,
    votingAbi,
    wallet
);

// 🔥 DEBUG ROOT

const proposal = await contract.proposals(proposalId)
const rootOnChain = proposal[0]   // index 0 = merkleRoot

console.log("Voting on proposal:", proposalId)

console.log("Tree root:", JSON.parse(fs.readFileSync("tree.json")).root)

console.log("Public signals array:", publicSignals)
console.log("Index 2:", publicSignals[2])

console.log("On-chain root:", rootOnChain.toString())
console.log("Proof root:", publicSignals[2].toString())

console.log("Sending transaction...")
console.log("Using contract:", process.env.VOTING_ADDRESS)

const tx = await contract.vote(
  proposalId,   // 🔥 WAJIB kirim proposalId dulu
  a,
  b,
  c,
  input
)

await tx.wait()

    console.log("Vote success!");
}

main().catch(console.error);

