const fs = require("fs");
const path = require("path");
const { MerkleTree } = require("fixed-merkle-tree");
const { buildPoseidon } = require("circomlibjs");

async function main() {
  const poseidon = await buildPoseidon();

  const secrets = JSON.parse(
    fs.readFileSync(path.join(__dirname, "../secrets.json"))
  );

  const commitment = BigInt(secrets.commitment);

  const tree = new MerkleTree(20, [], {
    hashFunction: (left, right) => {
      const hash = poseidon([BigInt(left), BigInt(right)]);
      return poseidon.F.toString(hash);
    },
  });

  tree.insert(commitment);

  const proof = tree.path(0);

  const pathElements = proof.pathElements.map(e =>
    BigInt(e).toString()
  );

  const pathIndices = proof.pathIndices.map(i =>
    BigInt(i).toString()
  );

  const rootBigInt = BigInt(tree.root);
  const rootHex = "0x" + rootBigInt.toString(16).padStart(64, "0");

  fs.writeFileSync(
    path.join(__dirname, "../proofInput.json"),
    JSON.stringify({
      root: rootHex,
      pathElements,
      pathIndices
    }, null, 2)
  );

  console.log("🌳 Merkle root (bytes32):", rootHex);
}

main();
