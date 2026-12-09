const hre = require("hardhat")

async function main() {

  const PoseidonT3 = await hre.ethers.getContractFactory("PoseidonT3")

  const poseidon = await PoseidonT3.deploy()

  await poseidon.deployed()

  console.log("PoseidonT3 deployed:", poseidon.address)

}

main().catch(console.error)
