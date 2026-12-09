const { Identity } = require("@semaphore-protocol/identity")
const { Group } = require("@semaphore-protocol/group")
const { generateProof } = require("@semaphore-protocol/proof")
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

    const contractRoot = await semaphore.getMerkleTreeRoot(groupId)

    console.log("contract root:", contractRoot.toString())

    // IMPORTANT
    // gunakan identity secret yang sama dengan yang joinGroup
    const identity = new Identity(process.env.IDENTITY_SECRET)

    const commitment = identity.commitment.toString()

    console.log("identity commitment:", commitment)

    const latest = await ethers.provider.getBlockNumber()

    const STEP = 5000
    const START_BLOCK = latest - 1000000

    let members = []

    for (let from = START_BLOCK; from < latest; from += STEP) {

        const to = from + STEP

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

    }

    members = [...new Set(members)]

    console.log("members found:", members.length)
    console.log("members:", members)

    // cek apakah identity ada di group
    if (!members.includes(commitment)) {

        console.log("")
        console.log("ERROR: identity belum join group")
        console.log("commitment:", commitment)
        console.log("")
        return
    }

    const group = new Group()

    members.forEach(m => group.addMember(m))

    const proposalId = 2
    const vote = 1

    console.log("")
    console.log("generating zk proof...")
    console.log("")

    const fullProof = await generateProof(
        identity,
        group,
        proposalId,
        vote
    )

    console.log("=== Proof Generated ===")
    console.log("merkleRoot:", fullProof.merkleTreeRoot.toString())
    console.log("nullifier:", fullProof.nullifier.toString())

    console.log("")
    console.log("proof points:")
    console.log("")

    fullProof.points.forEach(p => {
        console.log(p.toString())
    })

}

main().catch(console.error)
