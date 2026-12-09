const { ethers } = require("hardhat");
require("dotenv").config();

async function main() {
    const voting = await ethers.getContractAt("SemaphoreVoting", process.env.VOTING_ADDRESS);
    const count = await voting.proposalCount();

    console.log(`\n--- System Status: Found ${count} Proposals ---\n`);

    for (let i = 1; i <= count; i++) {
        const p = await voting.getProposal(i);
        const now = Math.floor(Date.now() / 1000);
        const timeLeft = Number(p.end) - now;

        console.log(`ID: ${i}`);
        console.log(`Creator: ${p.creator}`);
        console.log(`Status: ${p.active ? "✅ Active" : "❌ Inactive"}`);
        console.log(`Votes: Yes (${p.yes}) | No (${p.no})`);

        if (timeLeft > 0) {
            const hours = Math.floor(timeLeft / 3600);
            const minutes = Math.floor((timeLeft % 3600) / 60);
            console.log(`Time Left: ${hours}h ${minutes}m`);
        } else {
            console.log(`Time Left: 🏁 Ended`);
        }
        console.log("------------------------------------------");
    }
}

main().catch(console.error);
