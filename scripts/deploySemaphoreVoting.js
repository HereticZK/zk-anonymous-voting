const hre = require("hardhat")

async function main() {

    const semaphoreAddress = process.env.SEMAPHORE_ADDRESS
    const sbtAddress = process.env.SBT_ADDRESS

    const groupId = 1

    const Voting = await hre.ethers.getContractFactory(
        "SemaphoreVoting"
    )

    const voting = await Voting.deploy(
        semaphoreAddress,
        sbtAddress,
        groupId
    )

    await voting.deployed()

    console.log("SemaphoreVoting deployed to:", voting.address)
}

main().catch((error) => {
    console.error(error)
    process.exitCode = 1
})
