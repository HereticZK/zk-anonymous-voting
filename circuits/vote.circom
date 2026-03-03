pragma circom 2.0.0;

include "../node_modules/circomlib/circuits/poseidon.circom";

template MerkleProof(levels) {

    signal input leaf;
    signal input pathElements[levels];
    signal input pathIndices[levels];
    signal output root;

    component hashes[levels];

    signal cur[levels+1];
    signal leftVal[levels];
    signal rightVal[levels];

    cur[0] <== leaf;

    for (var i = 0; i < levels; i++) {

        // enforce boolean
        pathIndices[i] * (pathIndices[i] - 1) === 0;

        hashes[i] = Poseidon(2);

        leftVal[i] <== cur[i] + pathIndices[i] * (pathElements[i] - cur[i]);
        rightVal[i] <== pathElements[i] + pathIndices[i] * (cur[i] - pathElements[i]);

        hashes[i].inputs[0] <== leftVal[i];
        hashes[i].inputs[1] <== rightVal[i];

        cur[i+1] <== hashes[i].out;
    }

    root <== cur[levels];
}

template VoteWithMerkle(levels) {

    signal input secret;
    signal input choice;

    signal input pathElements[levels];
    signal input pathIndices[levels];

    signal output nullifier;
    signal output voteChoice;
    signal output merkleRoot;

    component commitmentHash = Poseidon(1);
    commitmentHash.inputs[0] <== secret;

    component nullHash = Poseidon(1);
    nullHash.inputs[0] <== secret;
    nullifier <== nullHash.out;

    component tree = MerkleProof(levels);
    tree.leaf <== commitmentHash.out;

    for (var i = 0; i < levels; i++) {
        tree.pathElements[i] <== pathElements[i];
        tree.pathIndices[i] <== pathIndices[i];
    }

    merkleRoot <== tree.root;

    choice * (choice - 1) === 0;
    voteChoice <== choice;
}

component main = VoteWithMerkle(20);

