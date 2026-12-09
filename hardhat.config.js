require("@nomiclabs/hardhat-ethers")
require("@nomiclabs/hardhat-etherscan")
require("dotenv").config()

// pilih RPC pertama yang ada (tanpa async test)
const RPC_URL =
  process.env.RPC_URL ||
  process.env.RPC_URL_1 ||
  process.env.RPC_URL_2 ||
  process.env.RPC_URL_3

if (!RPC_URL) {
  throw new Error("No RPC URL found in .env")
}

console.log("Using RPC:", RPC_URL)

module.exports = {
  solidity: {
    compilers: [
      { version: "0.8.20" },
      { version: "0.8.23" }
    ]
  },
networks: {
    baseSepolia: {
      url: RPC_URL,
      accounts: [process.env.PRIVATE_KEY]
    }
  },
  etherscan: {
    apiKey: {
      baseSepolia: process.env.BASESCAN_API_KEY || "ANY_KEY_VALUE"
    },
    customChains: [
      {
        network: "baseSepolia",
        chainId: 84532,
        urls: {
          apiURL: "https://api-sepolia.basescan.org/api",
          browserURL: "https://sepolia.basescan.org"
        }
      }
    ]
  }
}
