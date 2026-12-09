const { ethers } = require("hardhat");
require("dotenv").config();

async function main() {
    const votingAddress = process.env.VOTING_ADDRESS;
    const voting = await ethers.getContractAt("SemaphoreVoting", votingAddress);

    console.log("--------------------------------------------------");
    console.log("INITIALIZING NEW PROPOSAL...");
    console.log("Target Contract:", votingAddress);

    // Kontrak kamu hanya minta satu argumen: uint256 duration
    // Kita buat durasi 1 minggu (604800 detik)
    const duration = 7 * 24 * 3600; 

    try {
        // HANYA KIRIM DURATION
        const tx = await voting.createProposal(duration);
        
        console.log("Transaction sent! Hash:", tx.hash);
        console.log("Waiting for confirmation...");
        
        const receipt = await tx.wait();
        const count = await voting.proposalCount();
        
        console.log("--------------------------------------------------");
        console.log("✅ PROPOSAL CREATED SUCCESSFULLY!");
        console.log("New Proposal ID :", count.toString());
        console.log("Duration         :", duration, "seconds (1 Week)");
        console.log("Block Number     :", receipt.blockNumber);
        console.log("--------------------------------------------------");
    } catch (error) {
        // Cek jika terkena cooldown (1 hari)
        if (error.message.includes("Proposal cooldown")) {
            console.error("❌ Gagal: Kamu baru saja membuat proposal. Tunggu 1 hari (Cooldown).");
        } else {
            console.error("❌ Failed:", error.message);
        }
    }
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });
