require("@nomiclabs/hardhat-ethers");
require("dotenv").config();

module.exports = {
  solidity: "0.8.20",
  networks: {
    baseSepolia: {
      url: process.env.RPC_URL_1,
      accounts: [process.env.PRIVATE_KEY]
    }
  }
};
