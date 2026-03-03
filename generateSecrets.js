// scripts/generateSecrets.js

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

function generateRandomBigInt() {
  return BigInt("0x" + crypto.randomBytes(31).toString("hex")).toString();
}

function main() {
  const secret = generateRandomBigInt();
  const nullifier = generateRandomBigInt();

  const output = {
    secret,
    nullifier,
    createdAt: new Date().toISOString(),
  };

  const outputPath = path.join(__dirname, "../secrets.json");

  fs.writeFileSync(outputPath, JSON.stringify(output, null, 2));

  console.log("✅ Secrets generated successfully");
  console.log(output);
}

main();
