const hre = require("hardhat");

async function main() {

  const verifierAddress = "0x8F719d08ec2F7D59996331720191c2F70CeEbB09";
  const sbtAddress = "0x180Cf7e67Fe857DcfcfC7716CC1Ac62C6f58b596";

  const VotingZK = await hre.ethers.getContractFactory("VotingZK");

  const voting = await VotingZK.deploy(
    verifierAddress,
    sbtAddress
  );

  await voting.deployed();

  console.log("VotingZK deployed to:", voting.address);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
