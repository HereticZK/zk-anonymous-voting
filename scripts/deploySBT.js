const hre = require("hardhat");

async function main() {
  const [deployer] = await hre.ethers.getSigners();

  console.log("Deploying with:", deployer.address);

  const SBT = await hre.ethers.getContractFactory("HereticZKSBT");

  const sbt = await SBT.deploy(deployer.address);

  await sbt.deployed();

  console.log("HereticZKSBT deployed to:", sbt.address);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
