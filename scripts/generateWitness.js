const fs = require("fs");

const secrets = JSON.parse(fs.readFileSync("secrets.json"));
const tree = JSON.parse(fs.readFileSync("tree.json"));

const voter = secrets[0];

const input = {
secret: voter.secret,
vote: 1,
proposalId: 1,
pathElements: voter.pathElements,
pathIndices: voter.pathIndices
};

fs.writeFileSync(
"build/input.json",
JSON.stringify(input, null, 2)
);

console.log("Witness input generated");

