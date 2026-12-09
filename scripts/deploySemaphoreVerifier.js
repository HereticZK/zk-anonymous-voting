const hre = require("hardhat")

async function main() {

    const Verifier = await hre.ethers.getContractFactory(
        "SemaphoreVerifier"
    )

    const verifier = await Verifier.deploy()

    await verifier.deployed()

    console.log("SemaphoreVerifier deployed:", verifier.address)
}

main().catch((error) => {
    console.error(error)
    process.exitCode = 1
})
