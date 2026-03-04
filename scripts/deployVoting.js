require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { ethers } = require("ethers");

async function main() {

  const provider = new ethers.providers.JsonRpcProvider(process.env.RPC_URL);
  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);

  console.log("Deploying with wallet:", wallet.address);
  console.log("Verifier:", process.env.VERIFIER_ADDRESS);

  const tree = JSON.parse(
    fs.readFileSync(path.join(__dirname, "../tree.json"))
  );

  const rootDecimal = BigInt(tree.root);
  const rootHex = "0x" + rootDecimal.toString(16).padStart(64, "0");

  console.log("Merkle root:", rootHex);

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

  await contract.deployed();

  console.log("VotingZK deployed at:", contract.address);
}

main().catch(console.error);
