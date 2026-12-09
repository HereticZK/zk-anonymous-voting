const hre = require("hardhat")
require("dotenv").config()

async function main() {

    const verifierAddress = process.env.SEMAPHORE_VERIFIER
    const poseidonAddress = process.env.POSEIDON_T3

    const Semaphore = await hre.ethers.getContractFactory(
        "Semaphore",
        {
            libraries: {
                PoseidonT3: poseidonAddress
            }
        }
    )

    const semaphore = await Semaphore.deploy(
        verifierAddress
    )

    await semaphore.deployed()

    console.log("Semaphore deployed:", semaphore.address)
}

main().catch(console.error)
