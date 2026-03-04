require("dotenv").config();
const { ethers } = require("ethers");

async function main() {

  const provider = new ethers.providers.JsonRpcProvider(process.env.RPC_URL);
  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);

  console.log("Deploying with:", wallet.address);

  // ambil root dari tree.json
  const fs = require("fs");
  const tree = JSON.parse(fs.readFileSync("tree.json"));

  const rootDecimal = BigInt(tree.root);
  const rootHex = "0x" + rootDecimal.toString(16).padStart(64, "0");

  console.log("Initial Merkle Root:", rootHex);

  const artifact = require("../artifacts/contracts/ZKRegistry.sol/ZKRegistry.json");

  const factory = new ethers.ContractFactory(
    artifact.abi,
    artifact.bytecode,
    wallet
  );

  const contract = await factory.deploy(rootHex);

  await contract.deployed();

  console.log("ZKRegistry deployed to:", contract.address);
}

main().catch(console.error);
