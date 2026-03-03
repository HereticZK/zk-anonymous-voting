const circomlib = require("circomlibjs");

async function main() {
    const poseidon = await circomlib.buildPoseidon();
    const F = poseidon.F;

    const secrets = [11n, 22n, 33n, 44n];

    const leaves = secrets.map(s => F.toObject(poseidon([s])));

    while (leaves.length < 8) {
        leaves.push(0n);
    }

    function hash(a, b) {
        return F.toObject(poseidon([a, b]));
    }

    // level 1
    const level1 = [];
    for (let i = 0; i < 8; i += 2) {
        level1.push(hash(leaves[i], leaves[i+1]));
    }

    // level 2
    const level2 = [];
    for (let i = 0; i < 4; i += 2) {
        level2.push(hash(level1[i], level1[i+1]));
    }

    // root
    const root = hash(level2[0], level2[1]);

    console.log("Leaves:", leaves);
    console.log("Root:", root);
}

main();

