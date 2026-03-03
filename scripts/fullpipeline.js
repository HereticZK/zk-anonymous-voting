const { execSync } = require("child_process");

function run(cmd) {
  execSync(cmd, { stdio: "inherit" });
}

async function main() {
  console.log("🚀 Running full pipeline...\n");

  run("node scripts/generateSecrets.js");
  run("node scripts/buildTree.js");
  run("node scripts/autoVote.js");

  console.log("\n✅ Done.");
}

main();
