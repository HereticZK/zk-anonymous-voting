require("dotenv").config();

const fs = require("fs");
const { ethers } = require("ethers");

async function main() {

const provider = new ethers.providers.JsonRpcProvider(process.env.RPC_URL);

const wallet = new ethers.Wallet(
process.env.PRIVATE_KEY,
provider
);

const proof = JSON.parse(fs.readFileSync("build/proof.json"));
const publicSignals = JSON.parse(fs.readFileSync("build/public.json"));

const contract = new ethers.Contract(
process.env.VOTING_ADDRESS,
require("./artifacts/contracts/VotingZK.sol/VotingZK.json").abi,
wallet
);

const a = proof.pi_a.slice(0,2);
const b = [
proof.pi_b[0].slice(0,2),
proof.pi_b[1].slice(0,2)
];
const c = proof.pi_c.slice(0,2);

const input = publicSignals;

const tx = await contract.vote(
1,
a,
b,
c,
input
);

console.log("Vote tx:", tx.hash);

await tx.wait();

console.log("Vote confirmed");

}

main();

