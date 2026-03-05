const fs = require("fs");
const { buildPoseidon } = require("circomlibjs");

async function main() {

const poseidon = await buildPoseidon();
const F = poseidon.F;

function poseidonHash(a, b) {
const res = poseidon([a, b]);
return BigInt(F.toString(res));
}

function commitment(secret) {
return poseidonHash(secret, 0n);
}

const secrets = JSON.parse(fs.readFileSync("secrets.json"));

const leaf = commitment(BigInt(secrets.secret));

const tree = {
root: leaf
};

fs.writeFileSync(
"tree.json",
JSON.stringify(
{
root: "0x" + tree.root.toString(16).padStart(64, "0"),
leaf: leaf.toString()
},
null,
2
)
);

console.log(
"Merkle Root:",
"0x" + tree.root.toString(16).padStart(64, "0")
);
}

main();

