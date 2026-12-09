const { Identity } = require("@semaphore-protocol/identity")

async function main() {

    const identity = new Identity()

    const secret = identity.export()

    console.log("\nIdentity secret:")
    console.log(secret)

    console.log("\nIdentity commitment:")
    console.log(identity.commitment.toString())

}

main()
