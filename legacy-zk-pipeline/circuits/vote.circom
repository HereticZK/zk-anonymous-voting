pragma circom 2.0.0;

include "../node_modules/circomlib/circuits/poseidon.circom";

template MerkleProof(levels) {

    signal input leaf;
    signal input pathElements[levels];
    signal input pathIndices[levels];

    signal output root;

    component hashes[levels];

    signal cur[levels + 1];
    signal left[levels];
    signal right[levels];

    cur[0] <== leaf;

    for (var i = 0; i < levels; i++) {

        // enforce boolean index
        pathIndices[i] * (pathIndices[i] - 1) === 0;

        hashes[i] = Poseidon(2);

        left[i]  <== cur[i] + pathIndices[i] * (pathElements[i] - cur[i]);
        right[i] <== pathElements[i] + pathIndices[i] * (cur[i] - pathElements[i]);

        hashes[i].inputs[0] <== left[i];
        hashes[i].inputs[1] <== right[i];

        cur[i + 1] <== hashes[i].out;
    }

    root <== cur[levels];
}

template Vote(levels) {

    // private inputs
signal input secret;
signal input vote;
signal input proposalId;

signal input pathElements[levels];
signal input pathIndices[levels];

    // public outputs
    signal output nullifier;
    signal output voteChoice;
    signal output merkleRoot;

    // ======================
    // commitment
    // ======================

    component commitment = Poseidon(2);
    commitment.inputs[0] <== secret;
    commitment.inputs[1] <== 0;

    // ======================
    // nullifier
    // ======================

    component nullHash = Poseidon(2);
nullHash.inputs[0] <== secret;
nullHash.inputs[1] <== proposalId;

nullifier <== nullHash.out;

    // ======================
    // merkle proof
    // ======================

    component tree = MerkleProof(levels);

    tree.leaf <== commitment.out;

    for (var i = 0; i < levels; i++) {
        tree.pathElements[i] <== pathElements[i];
        tree.pathIndices[i] <== pathIndices[i];
    }

    merkleRoot <== tree.root;

    // ======================
    // vote validation
    // ======================

    vote * (vote - 1) === 0;

    voteChoice <== vote;
}

component main = Vote(20);
