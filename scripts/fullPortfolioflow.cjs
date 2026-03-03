const { execSync } = require("child_process");

function run(cmd) {
  execSync(cmd, { stdio: "inherit" });
}

console.log("🔐 Generating Secrets...");
run("node scripts/generateSecrets.cjs");

console.log("🌳 Building Merkle Tree...");
run("node scripts/buildTree.cjs");

console.log("🧠 Generating Witness...");
run("node scripts/generateWitness.js");

console.log("🔑 Generating Proof...");
run("node scripts/generateProof.cjs");

console.log("🗳️ Submitting Vote...");
run("node scripts/autoVote.cjs");

console.log("✅ Full Portfolio Flow Completed.");
