require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { ethers } = require("ethers");

async function main() {

  // ✅ ethers v5 style
  const provider = new ethers.providers.JsonRpcProvider(process.env.RPC_URL);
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
    fs.readFileSync(
      path.join(
        __dirname,
        "../artifacts/contracts/VotingZK.sol/VotingZK.json"
      )
    )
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

  // ✅ ethers v5 style
  await contract.deployed();

  console.log("VotingZK deployed at:", contract.address);
}

main().catch(console.error);
