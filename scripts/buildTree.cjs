const fs = require("fs");
const { poseidon } = require("circomlibjs");
const { MerkleTree } = require("merkletreejs");

function poseidonHash(a, b) {
return BigInt(poseidon([a, b]).toString());
}

function commitment(secret) {
return poseidonHash(secret, 0);
}

const secrets = JSON.parse(fs.readFileSync("secrets.json"));

const leaves = secrets.map(s => commitment(BigInt(s.secret)));

const tree = new MerkleTree(
leaves.map(x => Buffer.from(x.toString(16).padStart(64, "0"), "hex")),
(data) => Buffer.from(poseidon([BigInt("0x" + data.toString("hex")), 0]).toString(16).padStart(64, "0"), "hex"),
{ sortPairs: true }
);

const root = tree.getRoot().toString("hex");

fs.writeFileSync(
"tree.json",
JSON.stringify({
root: root,
leaves: leaves.map(x => x.toString())
}, null, 2)
);

console.log("Merkle Root:", root);

