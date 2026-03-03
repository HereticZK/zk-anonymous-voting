const { execSync } = require("child_process");

function run(cmd) {
  execSync(cmd, { stdio: "inherit" });
}

async function main() {
  console.log("🚀 Starting full ZK voting pipeline...\n");

  run("node scripts/generateSecrets.js");
  run("node scripts/buildTree.js");
  run("node scripts/autoVote.js");

  console.log("\n✅ Full pipeline completed.");
}

main();
