const hre = require("hardhat");

async function main() {

  const verifierAddress = "0x7365a6F80DDCB4a5Cff30647dF8DAC50C8323722";
  const sbtAddress = "0x77C54CfE2F33a07d9A37a6Df4dC106833872dDeC";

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
