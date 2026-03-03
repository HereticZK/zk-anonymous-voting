const fs = require("fs");
const path = require("path");

function main() {
  const secrets = JSON.parse(
    fs.readFileSync(path.join(__dirname, "../secrets.json"))
  );

  const proof = JSON.parse(
    fs.readFileSync(path.join(__dirname, "../proofInput.json"))
  );

  const input = {
    secret: secrets.secret.toString(),
    choice: "1",   // atau 0 sesuai vote kamu
    pathElements: proof.pathElements.map(x => x.toString()),
    pathIndices: proof.pathIndices.map(x => x.toString())
  };

  fs.writeFileSync(
    path.join(__dirname, "../build/input.json"),
    JSON.stringify(input, null, 2)
  );

  console.log("📁 build/input.json created");
}

main();
