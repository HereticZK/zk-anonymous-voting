const fs = require("fs");
const crypto = require("crypto");
const { buildPoseidon } = require("circomlibjs");

async function main() {
  const poseidon = await buildPoseidon();

  const secret = BigInt("0x" + crypto.randomBytes(31).toString("hex"));
  const nullifier = BigInt("0x" + crypto.randomBytes(31).toString("hex"));

  const commitment = poseidon.F.toString(
    poseidon([secret, nullifier])
  );

  const nullifierHash = poseidon.F.toString(
    poseidon([nullifier])
  );

  const data = {
    secret: secret.toString(),
    nullifier: nullifier.toString(),
    commitment,
    nullifierHash,
    createdAt: new Date().toISOString()
  };

  fs.writeFileSync(
    "secrets.json",
    JSON.stringify(data, null, 2)
  );

  console.log("✅ ZK secrets generated successfully");
  console.log(data);
}

main();
