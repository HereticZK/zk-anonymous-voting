const hre = require("hardhat");

async function main() {

  const verifierAddress = "0x7d41fff4e22597591bdF751C324E12dC1c6B0e9e";

  const VotingZK = await hre.ethers.getContractFactory("VotingZK");
  const voting = await VotingZK.deploy(verifierAddress);

  await voting.deployed();

  console.log("VotingZK deployed:", voting.address);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
