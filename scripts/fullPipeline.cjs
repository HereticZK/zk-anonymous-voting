const { execSync } = require("child_process");

function run(cmd) {
  execSync(cmd, { stdio: "inherit" });
}

async function main() {
  console.log("🚀 Starting full ZK voting pipeline...\n");

  run("node scripts/generateSecrets.cjs");
run("node scripts/buildTree.cjs");
run("node scripts/autoVote.cjs");

  console.log("\n✅ Full pipeline completed.");
}

main();
