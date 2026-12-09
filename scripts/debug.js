const { ethers } = require("hardhat")
require("dotenv").config()

async function main() {

    const voting = await ethers.getContractAt(
        "SemaphoreVoting",
        process.env.VOTING_ADDRESS
    )

    const semaphore = await ethers.getContractAt(
        "Semaphore",
        process.env.SEMAPHORE_ADDRESS
    )

    const groupId = await voting.groupId()

    console.log("groupId:", groupId.toString())

    const root = await semaphore.getMerkleTreeRoot(groupId)

    console.log("merkle root:", root.toString())

    const latest = await ethers.provider.getBlockNumber()

    console.log("latest block:", latest)

    let members = []

    // scan blockchain bertahap agar tidak kena RPC limit
    const STEP = 5000
    const START_BLOCK = latest - 1000000   // Base Sepolia aman mulai sini

    for (let from = START_BLOCK; from < latest; from += STEP) {

        const to = from + STEP

        try {

            const logs = await semaphore.queryFilter(
                semaphore.filters.MemberAdded(),
                from,
                to
            )

            if (logs.length > 0) {

                const found = logs.map(
                    e => e.args.identityCommitment.toString()
                )

                members = members.concat(found)

            }

        } catch (err) {

            console.log("scan error block:", from, to)

        }

    }

    // remove duplicates
    members = [...new Set(members)]

    console.log("")
    console.log("members found:", members.length)
    console.log("members:", members)
    console.log("")

}

main().catch(console.error)
