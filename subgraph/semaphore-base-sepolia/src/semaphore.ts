import { BigInt } from "@graphprotocol/graph-ts";
import { MemberAdded, MembersAdded } from "../generated/Semaphore/Semaphore";
import { Group, Member, MerkleTree } from "../generated/schema";

export function handleMemberAdded(event: MemberAdded): void {
  let groupId = event.params.groupId.toString();
  let group = Group.load(groupId);

  if (group == null) {
    group = new Group(groupId);
    let merkleTree = new MerkleTree(groupId);
    merkleTree.depth = BigInt.fromI32(11);
    merkleTree.root = event.params.merkleTreeRoot;
    merkleTree.zeroValue = BigInt.fromI32(0);
    merkleTree.numberOfLeaves = BigInt.fromI32(0);
    merkleTree.save();

    group.merkleTree = merkleTree.id;
    group.save();
  }

  let memberId = groupId + "_" + event.params.index.toString();
  let member = new Member(memberId);
  member.group = groupId;
  member.index = event.params.index;
  member.identityCommitment = event.params.identityCommitment;
  member.save();

  let merkleTree = MerkleTree.load(groupId);
  if (merkleTree != null) {
    merkleTree.root = event.params.merkleTreeRoot;
    merkleTree.numberOfLeaves = merkleTree.numberOfLeaves.plus(BigInt.fromI32(1));
    merkleTree.save();
  }
}

export function handleMembersAdded(event: MembersAdded): void {
  let groupId = event.params.groupId.toString();
  let group = Group.load(groupId);

  if (group == null) {
    group = new Group(groupId);
    let merkleTree = new MerkleTree(groupId);
    merkleTree.depth = BigInt.fromI32(11);
    merkleTree.root = event.params.merkleTreeRoot;
    merkleTree.zeroValue = BigInt.fromI32(0);
    merkleTree.numberOfLeaves = BigInt.fromI32(0);
    merkleTree.save();

    group.merkleTree = merkleTree.id;
    group.save();
  }

  let commitments = event.params.identityCommitments;
  let startIndex = event.params.startIndex;

  for (let i = 0; i < commitments.length; i++) {
    let currentIndex = startIndex.plus(BigInt.fromI32(i));
    let memberId = groupId + "_" + currentIndex.toString();
    let member = new Member(memberId);
    member.group = groupId;
    member.index = currentIndex;
    member.identityCommitment = commitments[i];
    member.save();
  }

  let merkleTree = MerkleTree.load(groupId);
  if (merkleTree != null) {
    merkleTree.root = event.params.merkleTreeRoot;
    merkleTree.numberOfLeaves = merkleTree.numberOfLeaves.plus(BigInt.fromI32(commitments.length));
    merkleTree.save();
  }
}
