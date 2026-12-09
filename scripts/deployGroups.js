const hre = require("hardhat")
require("dotenv").config()

async function main() {

 const { ethers } = hre

 const verifierAddress = process.env.SEMAPHORE_VERIFIER

 const Groups = await ethers.getContractFactory("SemaphoreGroups")

 const groups = await Groups.deploy(verifierAddress)

 await groups.deployed()

 console.log("SemaphoreGroups deployed:", groups.address)

}

main().catch(console.error)
