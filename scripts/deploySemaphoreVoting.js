const hre = require("hardhat")
require("dotenv").config()

async function main() {
    const { ethers } = hre

    const semaphoreAddress = process.env.SEMAPHORE_ADDRESS
    const sbtAddress = process.env.SBT_ADDRESS

    const Voting = await ethers.getContractFactory("SemaphoreVoting")

    const voting = await Voting.deploy(
        semaphoreAddress,
        sbtAddress
    )

    await voting.deployed()

    console.log("SemaphoreVoting deployed:", voting.address)
}

main().catch((error) => {
    console.error(error)
    process.exitCode = 1
})
