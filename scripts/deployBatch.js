const hre = require("hardhat");

async function main() {
  console.log("Deploying BatchVote contract...");

  const BatchVote = await hre.ethers.getContractFactory("BatchVote");
  const batchVote = await BatchVote.deploy();

  await batchVote.deployed();

  console.log("------------------------------------------");
  console.log("BatchVote deployed to:", batchVote.address);
  console.log("------------------------------------------");
  console.log("PASTIKAN COPY ALAMAT INI KE .env RELAYER!");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
