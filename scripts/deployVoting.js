require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { ethers } = require("ethers");

async function main() {

  const provider = new ethers.JsonRpcProvider(process.env.RPC_URL);
  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);

  // 📌 Ambil root dari tree.json
  const tree = JSON.parse(
    fs.readFileSync(path.join(__dirname, "../tree.json"))
  );

  const rootDecimal = BigInt(tree.root);
  const rootHex = "0x" + rootDecimal.toString(16).padStart(64, "0");

  console.log("Deploying with root:", rootHex);

  // 📌 ABI & bytecode VotingZK
  const artifact = JSON.parse(
    fs.readFileSync(path.join(__dirname, "../artifacts/contracts/VotingZK.sol/VotingZK.json"))
  );

  const factory = new ethers.ContractFactory(
    artifact.abi,
    artifact.bytecode,
    wallet
  );

  const contract = await factory.deploy(
    process.env.VERIFIER_ADDRESS,
    rootHex
  );

  await contract.waitForDeployment();

  console.log("VotingZK deployed at:", await contract.getAddress());
}

main().catch(console.error);
