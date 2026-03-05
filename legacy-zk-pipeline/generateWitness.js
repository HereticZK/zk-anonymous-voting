const fs = require("fs")

const secrets = JSON.parse(fs.readFileSync("secrets.json"))

const levels = 20

const input = {
secret: secrets.secret,
vote: 1,
proposalId: 1,
pathElements: Array(levels).fill(0),
pathIndices: Array(levels).fill(0)
}

fs.writeFileSync(
"build/input.json",
JSON.stringify(input, null, 2)
)

console.log("Witness input generated")

