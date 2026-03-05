const { execSync } = require("child_process");

execSync(
  "npx snarkjs groth16 prove build/vote_final.zkey build/witness.wtns build/proof.json build/public.json",
  { stdio: "inherit" }
);

console.log("✅ Proof generated");
